import '@/i18n';

import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';

import { AuthProvider, useAuth } from '@/auth/auth-store';
import { requestedAddress } from '@/auth/requested-address';
import { onTabMessage } from '@/auth/tabs';
import { useEraseQuestion } from '@/auth/sign-out';
import { DialogsProvider } from '@/components/dialogs';
import { Toaster } from '@/components/ui/toaster';
import { keepNotifications } from '@/features/notifications/browser';
import { addressToOpen } from '@/features/notifications/worker';
import { setupOnlineManager } from '@/features/planning/online';
import { startSync } from '@/features/tracking/sync';
import i18n from '@/i18n';
import { UpdatePrompt } from '@/layout/update-prompt';
import { queryClient } from '@/query-client';
import { routes } from '@/router';

setupOnlineManager();

/** The member's own language once signed in, and what other tabs tell about budgets. */
function Effects() {
  const { me } = useAuth();
  const locale = me?.locale;
  const id = me?.id;
  useEraseQuestion();
  useEffect(startSync, []);
  useEffect(() => {
    if (id) void keepNotifications();
  }, [id]);
  useEffect(() => {
    if (locale && locale !== i18n.language) void i18n.changeLanguage(locale);
  }, [locale]);
  useEffect(
    () =>
      onTabMessage((m) => {
        if (m.type === 'budget-lost') void queryClient.invalidateQueries({ queryKey: ['budgets', m.budgetId] });
      }),
    [],
  );
  return null;
}

export function App() {
  const [router] = useState(() => {
    const r = createBrowserRouter(routes);
    // The address asked for while signed out is used once.
    r.subscribe((state) => {
      if (state.navigation.state === 'idle' && state.location.pathname + state.location.search === requestedAddress.peek()) requestedAddress.clear();
    });
    return r;
  });
  useEffect(() => {
    // Absent outside https.
    const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    const open = (e: MessageEvent) => {
      const address = addressToOpen(e.data);
      if (address) void router.navigate(address);
    };
    workers?.addEventListener('message', open);
    return () => workers?.removeEventListener('message', open);
  }, [router]);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <DialogsProvider>
          <Effects />
          <RouterProvider router={router} />
          <UpdatePrompt />
          <Toaster />
        </DialogsProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
