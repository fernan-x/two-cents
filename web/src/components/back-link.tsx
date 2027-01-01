import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Icon } from '@/components/icon';

/** To the parent page, also when this page was opened directly. */
export function BackLink({ to }: { to: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="-ml-2 inline-flex min-h-11 items-center gap-2 self-start rounded-sm px-2 text-sm/5 font-semibold text-primary-text hover:underline">
      <Icon name="arrowL" size={18} />
      {t('common.back')}
    </Link>
  );
}
