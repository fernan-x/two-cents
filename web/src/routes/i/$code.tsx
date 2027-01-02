import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatInviteCode, normalizeInviteCode } from '@two-cents/shared/domain';
import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';

import { accountApi } from '@/auth/account-api';
import { ApiError } from '@/auth/api-client';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { UnconfirmedEmailBanner } from '@/components/unconfirmed-email-banner';
import { budgetsApi } from '@/features/budgets/api';
import { Card } from '@/features/budgets/components';
import { formatDate } from '@/features/budgets/format';
import { pendingInvite } from '@/features/budgets/pending-invite';
import { budgetKeys } from '@/features/budgets/query-keys';
import { roleLabel } from '@/features/budgets/role-label';

/**
 * The invitation of a link or of a typed code. Signed out, the code is kept and the person goes
 * through sign-up or sign-in first (spec 002 FR-015).
 */
export default function InvitationScreen() {
  const auth = useAuth();
  const code = normalizeInviteCode(useParams().code ?? '');
  const signedOut = auth.status === 'signedOut';
  const [saved, setSaved] = useState(!signedOut);

  useEffect(() => {
    // Signed out: hold the code until signed in. Signed in: it's being handled here, forget it.
    if (signedOut) void (code ? pendingInvite.save(code) : Promise.resolve()).then(() => setSaved(true));
    else void pendingInvite.clear();
  }, [code, signedOut]);

  if (signedOut) return saved ? <Navigate to="/welcome" replace /> : <Loading />;
  return <SignedInInvitation code={code} />;
}

function SignedInInvitation({ code }: { code: string | null }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const [declined, setDeclined] = useState(false);

  const preview = useQuery({
    // Refetched once the email gets confirmed (joining is refused until then).
    queryKey: ['invitation', code, auth.me?.emailConfirmed],
    queryFn: () => budgetsApi.previewInvitation(code!),
    enabled: code !== null,
    retry: false,
  });
  const accept = useMutation({
    mutationFn: () => budgetsApi.acceptInvitation(code!),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: budgetKeys.mine });
      auth.setMe(await accountApi.me());
      void navigate(result.askIncome ? `/budgets/${result.budgetId}/income` : `/budgets/${result.budgetId}`, { replace: true });
    },
  });
  const decline = useMutation({ mutationFn: () => budgetsApi.declineInvitation(code!), onSuccess: () => setDeclined(true) });

  const home = <ButtonLink label={t('budgets.invitation.home')} variant="link" to="/" replace />;
  if (!code) return <FormScreen title={t('budgets.invitation.notFound')}>{home}</FormScreen>;
  if (declined) return <FormScreen title={t('budgets.invitation.declined')}>{home}</FormScreen>;
  if (preview.isPending) return <Loading />;

  const failure = preview.error ?? accept.error ?? decline.error;
  const gone = goneMessage(t, failure);
  if (gone) {
    const budgetId = failure instanceof ApiError ? failure.details.budgetId : undefined;
    return (
      <FormScreen title={gone} subtitle={formatInviteCode(code)}>
        {budgetId ? <ButtonLink label={t('budgets.invitation.openBudget')} to={`/budgets/${budgetId}`} replace /> : null}
        {home}
      </FormScreen>
    );
  }

  const p = preview.data;
  return (
    <FormScreen>
      {p ? (
        <Card>
          <PageTitle name={t('budgets.invitation.title')}>{t('budgets.invitation.invitedBy', { name: p.inviterName })}</PageTitle>
          <Text type="smallBold">{t('budgets.invitation.toBudget', { budget: p.budgetName })}</Text>
          <Text>{t('budgets.invitation.role', { role: roleLabel(t, p.role) })}</Text>
          <Text type="small" color="muted">
            {t('budgets.invitation.people', { count: p.memberCount })}
          </Text>
          <Text type="small" color="muted">
            {t('budgets.invitation.expires', { date: formatDate(p.expiresAt, i18n.language) })}
          </Text>
        </Card>
      ) : null}
      <UnconfirmedEmailBanner />
      <ErrorBanner message={failure ? errorMessage(t, failure) : null} />
      {failure instanceof ApiError && failure.code === 'EMAIL_NOT_CONFIRMED' ? (
        <Button
          label={t('common.retry')}
          variant="secondary"
          onClick={() =>
            void accountApi.me().then((me) => {
              auth.setMe(me);
              return preview.refetch();
            })
          }
        />
      ) : null}
      <Button label={t('budgets.invitation.accept')} loading={accept.isPending} disabled={!p || decline.isPending} onClick={() => accept.mutate()} />
      <Button label={t('budgets.invitation.decline')} variant="secondary" loading={decline.isPending} disabled={!p || accept.isPending} onClick={() => decline.mutate()} />
    </FormScreen>
  );
}

/** FR-021: a specific explanation for every invitation that can't be used, never a generic error. */
function goneMessage(t: TFunction, error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const name = error.details.inviterName ?? '';
  switch (error.code) {
    case 'INVITATION_EXPIRED':
      return t('budgets.invitation.expired', { name });
    case 'INVITATION_REVOKED':
      return t('budgets.invitation.revoked');
    case 'INVITATION_USED':
      return t('budgets.invitation.used');
    case 'INVITATION_DECLINED':
      return t('budgets.invitation.declinedGone');
    case 'INVITATION_WRONG_EMAIL':
      return t('budgets.invitation.wrongEmail', { email: error.details.invitedEmailMasked ?? '' });
    case 'ALREADY_MEMBER':
      return t('budgets.invitation.alreadyMember');
    case 'INVITATION_NOT_FOUND':
      return t('budgets.invitation.notFound');
    default:
      return null;
  }
}
