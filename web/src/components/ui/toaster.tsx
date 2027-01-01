import { Toaster as Base } from 'sonner';
import { useTranslation } from 'react-i18next';

/** Short confirmations, in place of the phone's vibration. Use `toast` from `sonner` to show one. */
export function Toaster() {
  const { t } = useTranslation();
  return (
    <Base
      position="top-center"
      containerAriaLabel={t('web.notifications')}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: 'flex w-full items-center gap-3 rounded-md bg-hero p-4 text-on-hero shadow-float',
          title: 'text-sm/5 font-semibold',
          description: 'text-sm/5 text-on-hero/80',
          actionButton: 'ml-auto min-h-11 shrink-0 rounded-sm px-3 text-sm font-bold underline',
        },
      }}
    />
  );
}
