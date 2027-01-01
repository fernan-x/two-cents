import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { apiBlob } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Text } from '@/components/text';
import { saveFile } from '@/lib/save-file';

/** US8: download all personal data, a ZIP of JSON and CSV (spec 001 FR-040). */
export default function ExportData() {
  const { t } = useTranslation();
  const download = useMutation({
    mutationFn: () => apiBlob('/v1/me/export'),
    onSuccess: (file) => {
      saveFile(file, `two-cents-export-${new Date().toISOString().slice(0, 10)}.zip`);
      toast(t('web.downloaded'));
    },
  });
  return (
    <FormScreen title={t('export.title')} back="/settings">
      <Text as="p">{t('export.body')}</Text>
      <ErrorBanner message={download.error ? errorMessage(t, download.error) : null} />
      <Button label={t('export.action')} loading={download.isPending} onClick={() => download.mutate()} />
      <Text as="p" type="small" color="muted">
        {t('export.limit')}
      </Text>
    </FormScreen>
  );
}
