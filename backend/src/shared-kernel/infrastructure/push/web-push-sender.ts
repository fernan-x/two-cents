import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { inArray } from 'drizzle-orm';
import webPush from 'web-push';
import type { PushMessage, PushSender } from '../../application/ports';
import type { BrowserTarget } from '../../domain/push-target';
import { ENV, type Env } from '../config/env';
import type { Database } from '../db/database';
import { pushDevices } from '../db/schema';

/** Nobody needs yesterday's nudge: a browser closed for longer misses the message. */
const TTL_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;

/**
 * Sends notifications to browsers with our own VAPID keys (spec 007 research R12). Best effort:
 * errors are logged without addresses or content, and browsers reported as gone are forgotten.
 */
@Injectable()
export class WebPushSender implements PushSender {
  private readonly logger = new Logger(WebPushSender.name);
  private readonly vapidDetails: webPush.RequestOptions['vapidDetails'];

  constructor(
    @Inject(ENV) env: Env,
    @InjectDrizzle() private readonly db: Database,
  ) {
    if (!env.VAPID_PUBLIC_KEY) return;
    this.vapidDetails = {
      subject: env.VAPID_SUBJECT,
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    };
    // Checks the keys now rather than at the first message.
    webPush.setVapidDetails(
      env.VAPID_SUBJECT,
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_KEY,
    );
  }

  async send(messages: PushMessage[]): Promise<void> {
    if (!this.vapidDetails) return;
    const gone: string[] = [];
    await Promise.all(
      messages.flatMap(({ to, title, body, data }) => {
        const payload = JSON.stringify({ title, body, url: data?.url });
        return to
          .filter((t) => typeof t !== 'string')
          .map((browser) => this.deliver(browser, payload, gone));
      }),
    );
    if (gone.length > 0)
      await this.db
        .delete(pushDevices)
        .where(inArray(pushDevices.webEndpoint, gone));
  }

  private async deliver(
    { endpoint, p256dh, auth }: BrowserTarget,
    payload: string,
    gone: string[],
  ): Promise<void> {
    try {
      await webPush.sendNotification(
        { endpoint, keys: { p256dh, auth } },
        payload,
        {
          vapidDetails: this.vapidDetails,
          TTL: TTL_SECONDS,
          timeout: TIMEOUT_MS,
        },
      );
    } catch (error) {
      const { statusCode, code } = error as {
        statusCode?: number;
        code?: string;
      };
      if (statusCode === 404 || statusCode === 410) gone.push(endpoint);
      // Never the error itself: it holds the browser's address.
      else this.logger.warn({ statusCode, code }, 'web push refused');
    }
  }
}
