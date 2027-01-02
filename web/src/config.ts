/** Public settings, from VITE_* variables (inlined at build time). Empty = that sign-in is hidden. */
export const config = {
  googleClientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '',
  appleServicesId: (import.meta.env.VITE_APPLE_SERVICES_ID as string | undefined) ?? '',
};
