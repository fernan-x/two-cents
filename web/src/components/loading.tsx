import { useTranslation } from 'react-i18next';

import { Spinner } from '@/components/form';

export function Loading() {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex min-h-40 items-center justify-center text-primary-text">
      <Spinner className="size-7" />
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}
