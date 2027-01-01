import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { useUnsentWarning } from '@/auth/unsent';
import { useDialogs } from '@/components/dialogs';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { budgetsApi } from '@/features/budgets/api';
import { Card, MemberRow, SectionTitle } from '@/features/budgets/components';
import { formatDate } from '@/features/budgets/format';
import { budgetKeys } from '@/features/budgets/query-keys';
import { roleLabel } from '@/features/budgets/role-label';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { useForgetBudget } from '@/features/budgets/use-forget-budget';
import { cn } from '@/lib/cn';

/** US4/US5: people in the budget, pending invitations, former members, leaving (spec 002 FR-020, FR-030, FR-032). */
export default function Members() {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const dialogs = useDialogs();
  const { budgetId, membershipId } = useParams() as { budgetId: string; membershipId?: string };
  const root = `/budgets/${budgetId}/members`;
  const budget = useBudget(budgetId).data;
  const canInvite = useCan(budgetId, 'invitations.manage');
  const canManage = useCan(budgetId, 'members.manage');
  const canLeave = useCan(budgetId, 'membership.leave');
  const members = useQuery({ queryKey: budgetKeys.members(budgetId), queryFn: () => budgetsApi.members(budgetId) });
  const invitations = useQuery({ queryKey: budgetKeys.invitations(budgetId), queryFn: () => budgetsApi.invitations(budgetId), enabled: canInvite });
  const [notice, setNotice] = useState<string | null>(null);
  const unsentWarning = useUnsentWarning();
  const forget = useForgetBudget(budgetId);

  const refresh = () => client.invalidateQueries({ queryKey: ['budgets', budgetId] });
  const resend = useMutation({
    mutationFn: (id: string) => budgetsApi.resendInvitation(budgetId, id),
    onSuccess: (inv) => {
      setNotice(t('budgets.members.resent', { code: inv.code }));
      void refresh();
    },
  });
  const revoke = useMutation({ mutationFn: (id: string) => budgetsApi.revokeInvitation(budgetId, id), onSuccess: () => void refresh() });
  const leave = useMutation({ mutationFn: () => budgetsApi.leave(budgetId), onSuccess: forget });

  const askRevoke = async (id: string) => {
    if (await dialogs.confirm({ title: t('budgets.members.revokeConfirm'), confirm: t('budgets.members.revoke'), destructive: true })) revoke.mutate(id);
  };
  const askLeave = async () => {
    const title = t('budgets.members.leaveConfirm', { budget: budget?.name ?? '' });
    if ((await dialogs.confirm({ title, confirm: t('budgets.members.leave'), destructive: true })) && (await unsentWarning(budgetId))) leave.mutate();
  };
  const error = members.error ?? invitations.error ?? resend.error ?? revoke.error ?? leave.error;
  const pending = (canInvite && invitations.data?.invitations) || [];
  const former = members.data?.formerMembers ?? [];

  return (
    <div className={cn(membershipId && 'desktop:pr-100')}>
      <FormScreen title={t('budgets.members.title')} back={`/budgets/${budgetId}`}>
        {members.isPending ? <Loading /> : null}
        {members.data ? (
          <Card>
            <ul>
              {members.data.members.map((m) => (
                <li key={m.membershipId}>
                  <MemberRow member={m} to={canManage && !m.isMe && m.role !== 'owner' ? `${root}/${m.membershipId}` : undefined} current={m.membershipId === membershipId} />
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {canInvite ? (
          <>
            <ButtonLink panel label={t('budgets.members.invite')} to={`${root}/invite`} />
            <Text as="p" type="small" color="muted">
              {t('budgets.members.full')}
            </Text>
          </>
        ) : null}

        {pending.length ? (
          <>
            <SectionTitle>{t('budgets.members.pending')}</SectionTitle>
            <ul className="flex flex-col gap-3">
              {pending.map((inv) => {
                const name = inv.email ? t('budgets.members.emailInvite', { email: inv.email }) : t('budgets.members.codeInvite');
                return (
                  <li key={inv.id}>
                    <Card>
                      <Text type="smallBold" className="break-words">
                        {name}
                      </Text>
                      <Text type="small" color="muted">
                        {[roleLabel(t, inv.role), t('budgets.members.sentOn', { date: formatDate(inv.lastSentAt, i18n.language) }), t('budgets.members.expiresOn', { date: formatDate(inv.expiresAt, i18n.language) })].join(' · ')}
                      </Text>
                      <div className="-mx-4 flex flex-wrap">
                        <Button label={t('budgets.members.resend')} aria-label={`${t('budgets.members.resend')}, ${name}`} variant="link" loading={resend.isPending && resend.variables === inv.id} onClick={() => resend.mutate(inv.id)} />
                        <Button label={t('budgets.members.revoke')} aria-label={`${t('budgets.members.revoke')}, ${name}`} variant="link" loading={revoke.isPending && revoke.variables === inv.id} onClick={() => void askRevoke(inv.id)} />
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
        <Text as="p" role="status" className="empty:hidden">
          {notice}
        </Text>

        {former.length ? (
          <>
            <SectionTitle>{t('budgets.members.former')}</SectionTitle>
            <Card>
              <ul className="flex flex-col gap-1">
                {former.map((f) => (
                  <Text as="li" key={f.membershipId} color="muted">
                    {f.displayName ? `${f.displayName} · ${t('budgets.formerMember')}` : t('budgets.anonymousFormerMember')}
                  </Text>
                ))}
              </ul>
            </Card>
          </>
        ) : null}

        {canManage ? <ButtonLink label={t('budgets.members.history')} variant="link" to={`${root}/history`} /> : null}
        <ErrorBanner message={error ? errorMessage(t, error) : null} />
        {canLeave ? (
          <Button label={t('budgets.members.leave')} variant="secondary" loading={leave.isPending} onClick={() => void askLeave()} />
        ) : budget ? (
          <Text as="p" type="small" color="muted">
            {t('budgets.members.ownerCannotLeave')}
          </Text>
        ) : null}
      </FormScreen>
      <Outlet />
    </div>
  );
}
