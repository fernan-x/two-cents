import { useTranslation } from 'react-i18next';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';

/** The server could not be reached: the link still works. */
export function LinkFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <FormScreen>
      <ErrorBanner message={errorMessage(t, new ApiError('NETWORK', 0))} />
      <Button label={t('common.retry')} onClick={onRetry} />
    </FormScreen>
  );
}
