import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { useRequireConfirmedEmail } from '@/auth/require-confirmed-email';
import { Button, ErrorBanner, TextField } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { UnconfirmedEmailBanner } from '@/components/unconfirmed-email-banner';
import { budgetsApi } from '@/features/budgets/api';
import { Choices, RoleChoices } from '@/features/budgets/components';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { useClose } from '@/features/dashboard/panel';
import { ResponsivePanel } from '@/layout/responsive-panel';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { onSubmit } from '@/lib/on-submit';

type Kind = 'email' | 'code';

/** US2 owner side: invite by email, or create a code and a link to share (spec 002 FR-008 to FR-011). */
export default function Invite() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const budgetId = useParams().budgetId!;
  const parent = `/budgets/${budgetId}/members`;
  const close = useClose(parent);
  const budget = useBudget(budgetId).data;
  const canInvite = useCan(budgetId, 'invitations.manage');
  const confirmed = useRequireConfirmedEmail();
  const [kind, setKind] = useState<Kind>('code');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<Role, 'owner'>>('member');
  const create = useMutation({
    mutationFn: () => budgetsApi.createInvitation(budgetId, kind === 'email' ? { kind, email: email.trim(), role } : { kind, role }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['budgets', budgetId] }),
  });
  const created = create.data;
  useUnsavedGuard(!created && email.trim() !== '');
  if (!budget) return null;
  if (!canInvite) return <Navigate to={parent} replace />;

  if (created) {
    const message = t('budgets.invite.shareMessage', { budget: budget.name, link: created.link, code: created.code });
    const copy = () =>
      navigator.clipboard.writeText(created.link).then(
        () => toast(t('web.linkCopied')),
        () => toast(t('web.copyFailed')),
      );
    return (
      <ResponsivePanel open onClose={close} title={t('budgets.invite.title')}>
        <Text as="p" role="status" className="empty:hidden">
          {created.email ? t(created.resent ? 'budgets.invite.resentInstead' : 'budgets.invite.sent', { email: created.email }) : null}
        </Text>
        <Card>
          <Text type="smallBold">{t('budgets.invite.code')}</Text>
          <Text type="title" className="text-center tracking-[0.15em] tabular-nums select-all">
            <span aria-hidden>{created.code}</span>
            <span className="sr-only">{created.code.split('').join(' ')}</span>
          </Text>
          <Text type="small" color="muted" className="break-all select-all">
            {created.link}
          </Text>
          <Text type="small" color="muted">
            {t('budgets.invite.validity')}
          </Text>
        </Card>
        <Button label={t('web.copyLink')} onClick={() => void copy()} />
        {/* Closing the system's window without sharing is not a failure. */}
        {'share' in navigator ? <Button label={t('budgets.invite.share')} variant="secondary" onClick={() => void navigator.share({ text: message }).catch(() => undefined)} /> : null}
        <Button label={t('budgets.invite.done')} variant="link" onClick={close} />
      </ResponsivePanel>
    );
  }

  const ready = confirmed.allowed && (kind === 'code' || /^\S+@\S+\.\S+$/.test(email.trim()));
  return (
    <ResponsivePanel open onClose={close} title={t('budgets.invite.title')}>
      <form noValidate onSubmit={onSubmit(() => ready && !create.isPending && create.mutate())} className="flex flex-col gap-4">
        <Choices<Kind>
          label={t('budgets.invite.title')}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'code', label: t('budgets.invite.byCode') },
            { value: 'email', label: t('budgets.invite.byEmail') },
          ]}
        />
        {kind === 'email' ? <TextField label={t('budgets.invite.email')} type="email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="off" /> : null}
        <Text type="smallBold">{t('budgets.invite.role')}</Text>
        <RoleChoices label={t('budgets.invite.role')} value={role} onChange={setRole} />
        <UnconfirmedEmailBanner />
        <ErrorBanner message={create.error ? errorMessage(t, create.error) : null} />
        <Button type="submit" label={t(kind === 'email' ? 'budgets.invite.send' : 'budgets.invite.generate')} disabled={!ready} loading={create.isPending} />
      </form>
    </ResponsivePanel>
  );
}
