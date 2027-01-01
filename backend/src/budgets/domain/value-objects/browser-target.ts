import type { BrowserTarget } from '../../../shared-kernel/domain/push-target';
import { DomainError } from '../../../shared-kernel/domain/domain-error';

/**
 * Push services of the browsers: Google (Chrome), Mozilla, Apple and Microsoft (Edge). The server
 * calls the address a browser gives it, so any other host is refused: it could be internal (R12).
 */
const HOSTS = new Set(['fcm.googleapis.com', 'jmt17.google.com']);
const DOMAINS = [
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
];

/** Sizes of an uncompressed P-256 point and of the shared secret (RFC 8291). */
const P256DH_BYTES = 65;
const AUTH_BYTES = 16;
const bytes = (key: string) => Buffer.from(key, 'base64url').length;

const isPushService = (url: URL): boolean =>
  url.protocol === 'https:' &&
  url.port === '' &&
  url.username === '' &&
  url.password === '' &&
  (HOSTS.has(url.hostname) || DOMAINS.some((d) => url.hostname.endsWith(d)));

export function browserTarget(input: BrowserTarget): BrowserTarget {
  const url = URL.canParse(input.endpoint) ? new URL(input.endpoint) : null;
  if (
    !url ||
    !isPushService(url) ||
    bytes(input.p256dh) !== P256DH_BYTES ||
    bytes(input.auth) < AUTH_BYTES
  )
    throw new DomainError('VALIDATION_FAILED');
  // As it was checked, not as it was written.
  return { endpoint: url.href, p256dh: input.p256dh, auth: input.auth };
}
