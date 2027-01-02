import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/**
 * The single-use token of an email link. It leaves the address bar as soon as it is read, so it is
 * neither shared nor kept in the history (contracts/browser.md "Addresses").
 */
export function useLinkToken(): string {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(search).get('t') ?? '');
  useEffect(() => {
    if (search) void navigate(pathname, { replace: true });
  }, [search, pathname, navigate]);
  return token;
}
