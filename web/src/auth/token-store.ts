/** The access token lives in this page's memory only (research R6); a reload asks for a new one. */
let accessToken: string | null = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token;
  },
};
