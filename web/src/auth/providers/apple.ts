import { config } from '@/config';

import { loadScript } from './script';

interface AppleAuth {
  init(options: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }): void;
  signIn(): Promise<{ authorization: { id_token: string; code: string }; user?: { name?: { firstName?: string } } }>;
}

export interface AppleCredential {
  identityToken: string;
  authorizationCode?: string;
  /** Only sent by Apple on the very first sign-in. */
  firstName?: string;
}

export const appleAvailable = config.appleServicesId !== '';

const SCRIPT = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';

/** Loads Apple's script ahead: browsers refuse a pop-up opened long after the click. */
export const prepareApple = (): Promise<void> => loadScript(SCRIPT);

/** Opens Apple's window. Null when the person closes it. */
export async function signInWithApple(): Promise<AppleCredential | null> {
  await prepareApple();
  const { auth } = (window as unknown as { AppleID: { auth: AppleAuth } }).AppleID;
  auth.init({ clientId: config.appleServicesId, scope: 'name email', redirectURI: window.location.origin, usePopup: true });
  try {
    const { authorization, user } = await auth.signIn();
    return { identityToken: authorization.id_token, authorizationCode: authorization.code, firstName: user?.name?.firstName };
  } catch (error) {
    const code = (error as { error?: string }).error;
    if (code === 'popup_closed_by_user' || code === 'user_cancelled_authorize') return null;
    throw error;
  }
}
