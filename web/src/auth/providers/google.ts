import { config } from '@/config';

import { loadScript } from './script';

interface GoogleId {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void; ux_mode: 'popup' }): void;
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
}

export const googleAvailable = config.googleClientId !== '';

/** Google only gives an ID token through its own button: it is drawn inside `parent`. */
export async function renderGoogleButton(parent: HTMLElement, options: { language: string; dark: boolean; onToken: (idToken: string) => void }): Promise<void> {
  await loadScript('https://accounts.google.com/gsi/client');
  const { id } = (window as unknown as { google: { accounts: { id: GoogleId } } }).google.accounts;
  id.initialize({ client_id: config.googleClientId, callback: (r) => options.onToken(r.credential), ux_mode: 'popup' });
  parent.replaceChildren();
  id.renderButton(parent, {
    type: 'standard',
    size: 'large',
    text: 'continue_with',
    shape: 'rectangular',
    theme: options.dark ? 'filled_black' : 'outline',
    locale: options.language,
    width: Math.min(400, Math.max(200, parent.clientWidth)),
  });
}
