import { Injectable } from '@nestjs/common';
import type { PushMessage, PushSender } from '../../application/ports';
import type { PushTarget } from '../../domain/push-target';
import { ExpoPushSender } from './expo-push-sender';
import { WebPushSender } from './web-push-sender';

const only = (
  messages: PushMessage[],
  keep: (target: PushTarget) => boolean,
): PushMessage[] =>
  messages
    .map((m) => ({ ...m, to: m.to.filter(keep) }))
    .filter((m) => m.to.length > 0);

/** Phones are served by Expo, browsers by web push (spec 007 research R12). */
@Injectable()
export class PushSenderByDevice implements PushSender {
  constructor(
    private readonly phones: ExpoPushSender,
    private readonly browsers: WebPushSender,
  ) {}

  async send(messages: PushMessage[]): Promise<void> {
    const results = await Promise.allSettled([
      this.phones.send(only(messages, (t) => typeof t === 'string')),
      this.browsers.send(only(messages, (t) => typeof t !== 'string')),
    ]);
    for (const r of results) if (r.status === 'rejected') throw r.reason;
  }
}
