import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MemberView, Role } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { toast } from 'sonner';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { budgetsApi } from '@/features/budgets/api';
import { MemberRow, RoleChoices } from '@/features/budgets/components';
import { formatDate } from '@/features/budgets/format';
import { budgetKeys } from '@/features/budgets/query-keys';
import { useCan } from '@/features/budgets/use-can';
import { useClose } from '@/features/dashboard/panel';
import { ResponsivePanel } from '@/layout/responsive-panel';

type GivenRole = Exclude<Role, 'owner'>;

/** US5: change a role, remove someone, or (owner only) transfer ownership (spec 002 FR-027 to FR-029). */
export default function MemberDetail() {
  const { t } = useTranslation();
  const { budgetId, membershipId } = useParams() as { budgetId: string; membershipId: string };
  const close = useClose(`/budgets/${budgetId}/members`);
  const members = useQuery({ queryKey: budgetKeys.members(budgetId), queryFn: () => budgetsApi.members(budgetId) });
  const member = members.data?.members.find((m) => m.membershipId === membershipId);
  return (
    <ResponsivePanel open onClose={close} title={member?.displayName ?? t('budgets.members.title')} desktop="beside">
      {member ? (
        <Member key={membershipId} budgetId={budgetId} member={member} close={close} />
      ) : members.isPending ? (
        <Loading />
      ) : (
        <ErrorBanner message={members.error ? errorMessage(t, members.error) : t('errors.NOT_FOUND')} />
      )}
    </ResponsivePanel>
  );
}

function Member({ budgetId, member, close }: { budgetId: string; member: MemberView; close: () => void }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const dialogs = useDialogs();
  const canManage = useCan(budgetId, 'members.manage');
  const [chosen, setChosen] = useState<GivenRole | null>(null);
  const canTransfer = useCan(budgetId, 'ownership.transfer');
  const { membershipId, displayName: name } = member;
  const refresh = () => client.invalidateQueries({ queryKey: ['budgets', budgetId] });
  // Someone else changed it meanwhile: show the current state.
  const onError = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'STALE_STATE') void refresh();
  };
  const changeRole = useMutation({
    mutationFn: (role: GivenRole) => budgetsApi.changeRole(budgetId, membershipId, role),
    onSuccess: async () => {
      await refresh();
      toast(t('web.saved'));
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: () => budgetsApi.removeMember(budgetId, membershipId),
    onSuccess: () => {
      close();
      void refresh();
    },
    onError,
  });
  const transfer = useMutation({
    mutationFn: () => budgetsApi.transferOwnership(budgetId, membershipId),
    onSuccess: (detail) => {
      client.setQueryData(budgetKeys.detail(budgetId), detail);
      close();
      void refresh();
    },
    onError,
  });
  const busy = changeRole.isPending || remove.isPending || transfer.isPending;
  const chooseRole = (next: GivenRole) => {
    if (busy) return;
    setChosen(next);
    changeRole.mutate(next, { onSettled: () => setChosen(null) });
  };
  const ask = async (kind: 'remove' | 'transfer') => {
    const yes = await dialogs.confirm({ title: t(`budgets.member.${kind}Confirm`, { name }), confirm: t(`budgets.member.${kind}`), destructive: kind === 'remove' });
    if (yes) (kind === 'remove' ? remove : transfer).mutate();
  };

  const error = changeRole.error ?? remove.error ?? transfer.error;
  const manageable = canManage && member.role !== 'owner' && !member.isMe;
  // What was just chosen, while it is being saved.
  const role = (chosen ?? member.role) as GivenRole;
  return (
    <>
      <MemberRow member={member} />
      <Text type="small" color="muted">
        {t('budgets.member.joined', { date: formatDate(member.joinedAt, i18n.language) })}
      </Text>
      {manageable ? (
        <>
          <Text type="smallBold">{t('budgets.member.role')}</Text>
          <RoleChoices label={t('budgets.member.role')} value={role} onChange={chooseRole} />
        </>
      ) : null}
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
      {canTransfer && !member.isMe ? <Button label={t('budgets.member.transfer')} variant="secondary" loading={transfer.isPending} disabled={busy} onClick={() => void ask('transfer')} /> : null}
      {manageable ? <Button label={t('budgets.member.remove')} variant="danger" loading={remove.isPending} disabled={busy} onClick={() => void ask('remove')} /> : null}
    </>
  );
}
