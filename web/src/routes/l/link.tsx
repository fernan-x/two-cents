import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { authApi } from '@/auth/auth-api';
import { useAuth } from '@/auth/auth-store';
import { Loading } from '@/components/loading';
import { InvalidLinkScreen } from '@/components/screens';

import { useLinkToken } from './use-link-token';

/** Opened from the "link your account" email. */
export default function LinkFromEmail() {
  const token = useLinkToken();
  const auth = useAuth();
  const navigate = useNavigate();
  const [invalid, setInvalid] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        await auth.acceptAuthResult(await authApi.confirmLink(token));
        void navigate('/', { replace: true });
      } catch {
        setInvalid(true);
      }
    })();
  }, [auth, navigate, token]);

  return invalid ? <InvalidLinkScreen /> : <Loading />;
}
