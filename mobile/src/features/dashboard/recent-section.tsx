import { useTranslation } from 'react-i18next';

import { Card, SectionHeader } from '@/components/ui';

import { useDash } from './context';
import { EmptySection } from './empty-section';
import { TxnRow } from './txn-row';

/** The five latest transactions, of the household or of the member shown (FR-023). */
export function RecentSection() {
  const { t } = useTranslation();
  const { d, who, openMonth, canWrite } = useDash();
  const recent = who === null ? d.recent : (d.members.find((m) => m.membershipId === who)?.recent ?? []);
  const canAdd = canWrite && d.status !== 'closed';
  return (
    <>
      <SectionHeader title={t('dashboard.recent.title')} action={t('dashboard.recent.seeAll')} onAction={() => openMonth('/transactions')} />
      {recent.length ? (
        <Card>
          {recent.map((x) => (
            <TxnRow key={x.id} txn={x} />
          ))}
        </Card>
      ) : (
        <EmptySection text={t(canAdd ? 'dashboard.empty.transactions' : 'dashboard.empty.transactionsReadOnly')} />
      )}
    </>
  );
}
