/** A browser's push subscription (spec 007 R12): the address of its push service and its two keys. */
export interface BrowserTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}
/** A phone, by its Expo push token, or a browser. */
export type PushTarget = string | BrowserTarget;
