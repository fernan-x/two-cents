let requested: string | null = null;

/** Only an address of this app: a single `/` first, so never another site (contracts/browser.md "Addresses"). */
export const isInternalAddress = (address: string): boolean => /^\/(?![/\\])/.test(address);

/** The page asked for while signed out, opened after signing in. In memory only. */
export const requestedAddress = {
  keep(address: string): void {
    if (isInternalAddress(address) && address !== '/') requested = address;
  },
  /** Reading does not consume: React may render twice. */
  peek: (): string | null => requested,
  clear(): void {
    requested = null;
  },
};
