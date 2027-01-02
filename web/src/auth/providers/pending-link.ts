/** An account that already exists: proof is asked before linking. Kept out of the address (FR-008). */
export interface PendingProviderLink {
  linkToken: string;
  emailHint: string;
  provider: 'apple' | 'google';
}

let pending: PendingProviderLink | null = null;

export const pendingProviderLink = {
  get: () => pending,
  set: (link: PendingProviderLink | null) => {
    pending = link;
  },
};
