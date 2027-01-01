import { Logger } from '@nestjs/common';
import webPush from 'web-push';
import type { PushTarget } from '../../domain/push-target';
import { type Env, envSchema } from '../config/env';
import type { Database } from '../db/database';
import { PushSenderByDevice } from './push-sender-by-device';
import { WebPushSender } from './web-push-sender';

const vapid = webPush.generateVAPIDKeys();
const env = {
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: 'mailto:admin@example.com',
} as Env;
const browser = (n: number): PushTarget => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/secret-${n}`,
  p256dh: 'key',
  auth: 'auth',
});
const message = {
  title: 'Novembre 2026 est clôturé',
  body: 'Voir le récap',
  data: { url: '/budgets/b1' },
};

describe('WebPushSender', () => {
  const forgotten = jest.fn().mockResolvedValue(undefined);
  const db = {
    delete: () => ({ where: forgotten }),
  } as unknown as Database;
  const send = jest.spyOn(webPush, 'sendNotification');
  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

  beforeEach(() => {
    jest.clearAllMocks();
    send.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
  });
  afterAll(() => jest.restoreAllMocks());

  it('sends the title, text and address to each browser', async () => {
    await new WebPushSender(env, db).send([
      { to: [browser(1), browser(2)], ...message },
    ]);
    expect(send).toHaveBeenCalledTimes(2);
    const [subscription, payload, options] = send.mock.calls[0];
    expect(subscription).toEqual({
      endpoint: 'https://fcm.googleapis.com/fcm/send/secret-1',
      keys: { p256dh: 'key', auth: 'auth' },
    });
    expect(JSON.parse(payload as string)).toEqual({
      title: message.title,
      body: message.body,
      url: '/budgets/b1',
    });
    expect(options).toMatchObject({
      vapidDetails: { subject: env.VAPID_SUBJECT, publicKey: vapid.publicKey },
    });
    expect(options!.timeout).toBeGreaterThan(0);
    expect(forgotten).not.toHaveBeenCalled();
  });

  it.each([404, 410])('forgets a browser that is gone (%i)', async (status) => {
    send.mockRejectedValueOnce(
      Object.assign(new Error('gone'), { statusCode: status }),
    );
    await new WebPushSender(env, db).send([
      { to: [browser(1), browser(2)], ...message },
    ]);
    expect(send).toHaveBeenCalledTimes(2);
    expect(forgotten).toHaveBeenCalledTimes(1);
  });

  it('keeps the browser after any other failure, and logs nothing private', async () => {
    send.mockRejectedValue(
      Object.assign(new Error('secret-1'), {
        statusCode: 500,
        endpoint: 'secret-1',
        body: 'secret-1',
      }),
    );
    await new WebPushSender(env, db).send([{ to: [browser(1)], ...message }]);
    expect(forgotten).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    const logged = JSON.stringify(warn.mock.calls);
    for (const s of ['secret', 'Novembre', 'récap'])
      expect(logged).not.toContain(s);
  });

  it('does nothing without keys', async () => {
    await new WebPushSender(
      { VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '', VAPID_SUBJECT: '' } as Env,
      db,
    ).send([{ to: [browser(1)], ...message }]);
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses to start with unusable or incomplete keys', () => {
    expect(
      () => new WebPushSender({ ...env, VAPID_PRIVATE_KEY: 'short' }, db),
    ).toThrow();
    const partly = envSchema.safeParse({ VAPID_PUBLIC_KEY: vapid.publicKey });
    expect(JSON.stringify(partly.error?.issues)).toContain('VAPID');
  });
});

describe('PushSenderByDevice', () => {
  const expo = { send: jest.fn().mockResolvedValue(undefined) };
  const web = { send: jest.fn().mockResolvedValue(undefined) };
  const sender = new PushSenderByDevice(expo as never, web as never);
  beforeEach(() => jest.clearAllMocks());

  it('serves phones by Expo and browsers by web push', async () => {
    await sender.send([
      { to: ['ExponentPushToken[a]', browser(1)], ...message },
      { to: ['ExponentPushToken[b]'], ...message },
    ]);
    expect(expo.send).toHaveBeenCalledWith([
      { to: ['ExponentPushToken[a]'], ...message },
      { to: ['ExponentPushToken[b]'], ...message },
    ]);
    expect(web.send).toHaveBeenCalledWith([{ to: [browser(1)], ...message }]);
  });

  it('still serves the others when one channel fails', async () => {
    expo.send.mockRejectedValueOnce(new Error('down'));
    await expect(
      sender.send([{ to: ['ExponentPushToken[a]', browser(1)], ...message }]),
    ).rejects.toThrow('down');
    expect(web.send).toHaveBeenCalled();
  });
});
