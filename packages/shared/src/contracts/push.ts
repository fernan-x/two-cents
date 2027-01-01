import { z } from 'zod';

const isTimeZone = (zone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const PutPushDeviceRequest = z.object({
  expoPushToken: z.string().trim().min(1).max(255),
  platform: z.enum(['ios', 'android']),
  /** Where the device is, so no nudge comes at night (spec 006 FR-026). Older apps do not send it. */
  timeZone: z.string().max(64).refine(isTimeZone, 'unknown time zone').optional(),
});
export type PutPushDeviceRequest = z.infer<typeof PutPushDeviceRequest>;
