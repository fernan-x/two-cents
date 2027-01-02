import { useEffect, useRef, useState } from 'react';

import { ApiError } from '@/auth/api-client';

/** Does what an email link is for, once. Only the server can say the link is no longer valid. */
export function useLinkAction(action: () => Promise<void>) {
  const [state, setState] = useState<'working' | 'done' | 'invalid' | 'failed'>('working');
  const started = useRef(false);

  const run = async () => {
    setState('working');
    try {
      await action();
      setState('done');
    } catch (e) {
      setState(e instanceof ApiError && e.code !== 'NETWORK' && e.code !== 'INTERNAL' ? 'invalid' : 'failed');
    }
  };
  useEffect(() => {
    // The token works once; effects may run twice.
    if (started.current) return;
    started.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { state, run };
}
