import { z } from 'zod';

const isTimeZone = (zone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

const TimeZone = z.string().max(64).refine(isTimeZone, 'unknown time zone');

export const PutPushDeviceRequest = z.object({
  expoPushToken: z.string().trim().min(1).max(255),
  platform: z.enum(['ios', 'android']),
  /** Where the device is, so no nudge comes at night (spec 006 FR-026). Older apps do not send it. */
  timeZone: TimeZone.optional(),
});
export type PutPushDeviceRequest = z.infer<typeof PutPushDeviceRequest>;

/** A browser's push subscription (spec 007). The server also checks that the host is a known push service. */
export const PutWebPushRequest = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  keys: z.object({ p256dh: z.string().min(1).max(255), auth: z.string().min(1).max(255) }),
  timeZone: TimeZone.optional(),
});
export type PutWebPushRequest = z.infer<typeof PutWebPushRequest>;

export const WebPushKey = z.object({ publicKey: z.string() });
export type WebPushKey = z.infer<typeof WebPushKey>;
