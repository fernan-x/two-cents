import { AlertDialog } from 'radix-ui';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/text';
import { useFocusReturn } from '@/lib/use-focus-return';

import { Button, type ButtonVariant } from './form/button';

interface Question {
  title: string;
  body?: string;
}
interface Option<T> {
  value: T;
  label: string;
  destructive?: boolean;
}

/** Replaces the phone's `Alert` and `ActionSheetIOS`. Escape answers "cancel"; focus returns to what opened it. */
export interface Dialogs {
  /** True when confirmed. */
  confirm(q: Question & { confirm?: string; cancel?: string; destructive?: boolean }): Promise<boolean>;
  /** The chosen value, or null when cancelled. */
  choose<T>(q: Question & { options: readonly Option<T>[]; cancel?: string }): Promise<T | null>;
  message(q: Question): Promise<void>;
}

interface Pending extends Question {
  actions: { label: string; variant: ButtonVariant; value: unknown }[];
  /** Label of the button that changes nothing; it has the first focus. */
  dismiss: string;
  resolve: (value: unknown) => void;
}

const DialogsContext = createContext<Dialogs | null>(null);

export function DialogsProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [queue, setQueue] = useState<readonly Pending[]>([]);
  const focus = useFocusReturn();
  const current = queue[0];

  const ask = useCallback(
    (q: Omit<Pending, 'resolve'>) =>
      new Promise<unknown>((resolve) => {
        setQueue((list) => [...list, { ...q, resolve }]);
      }),
    [],
  );
  const answer = (value: unknown) => {
    current?.resolve(value);
    setQueue((list) => list.slice(1));
  };

  const dialogs = useMemo<Dialogs>(
    () => ({
      confirm: async ({ confirm, cancel, destructive, ...q }) =>
        (await ask({
          ...q,
          actions: [{ label: confirm ?? t('web.confirm'), variant: destructive ? 'danger' : 'primary', value: true }],
          dismiss: cancel ?? t('common.cancel'),
        })) === true,
      choose: async ({ options, cancel, ...q }) => {
        const index = await ask({
          ...q,
          actions: options.map((o, value) => ({ label: o.label, variant: o.destructive ? 'danger' : 'secondary', value })),
          dismiss: cancel ?? t('common.cancel'),
        });
        return typeof index === 'number' ? options[index].value : null;
      },
      message: async (q) => void (await ask({ ...q, actions: [], dismiss: t('web.ok') })),
    }),
    [ask, t],
  );

  return (
    <DialogsContext.Provider value={dialogs}>
      {children}
      <AlertDialog.Root open={current !== undefined} onOpenChange={(open) => !open && answer(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-60 bg-scrim" />
          {current ? (
            <AlertDialog.Content
              {...(current.body ? {} : { 'aria-describedby': undefined })}
              onOpenAutoFocus={focus.remember}
              onCloseAutoFocus={focus.restore}
              className="fixed top-1/2 left-1/2 z-60 flex max-h-[85dvh] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl bg-background-element p-6 text-text shadow-float outline-none">
              <AlertDialog.Title asChild>
                <Text as="h2" type="section">
                  {current.title}
                </Text>
              </AlertDialog.Title>
              {current.body ? (
                <AlertDialog.Description asChild>
                  <Text as="p" color="muted" className="whitespace-pre-line">
                    {current.body}
                  </Text>
                </AlertDialog.Description>
              ) : null}
              <div className="flex flex-col gap-2">
                {current.actions.map((a) => (
                  <Button key={String(a.value)} label={a.label} variant={a.variant} onClick={() => answer(a.value)} />
                ))}
                <AlertDialog.Cancel asChild>
                  <Button label={current.dismiss} variant={current.actions.length ? 'link' : 'primary'} />
                </AlertDialog.Cancel>
              </div>
            </AlertDialog.Content>
          ) : null}
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </DialogsContext.Provider>
  );
}

export function useDialogs(): Dialogs {
  const value = useContext(DialogsContext);
  if (!value) throw new Error('useDialogs must be used inside <DialogsProvider>');
  return value;
}
