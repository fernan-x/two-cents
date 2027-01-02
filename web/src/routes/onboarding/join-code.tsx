import { formatInviteCode, normalizeInviteCode } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { useRequireConfirmedEmail } from '@/auth/require-confirmed-email';
import { Button, ButtonLink, FormScreen, TextField } from '@/components/form';
import { UnconfirmedEmailBanner } from '@/components/unconfirmed-email-banner';

/**
 * Type the 6-character code. Shown right after sign-up as "Vous avez un code d'invitation ?"
 * (Passer → create or join), and from "Rejoindre avec un code" anytime.
 */
export default function JoinCode() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const afterSignUp = useSearchParams()[0].has('afterSignUp');
  const { allowed } = useRequireConfirmedEmail();
  const [input, setInput] = useState('');
  const code = normalizeInviteCode(input);

  return (
    <FormScreen
      title={afterSignUp ? t('budgets.join.titleAfterSignUp') : t('budgets.join.title')}
      subtitle={t('budgets.join.subtitle')}
      back={afterSignUp ? undefined : '/'}
      onSubmit={() => code && allowed && void navigate(`/i/${code}`)}>
      <TextField
        label={t('budgets.join.code')}
        value={input}
        onChangeText={(text) => setInput(text.toUpperCase())}
        placeholder="ABC-123"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="one-time-code"
        maxLength={9}
        className="text-2xl tracking-[0.25em]"
        hint={code ? formatInviteCode(code) : undefined}
      />
      <UnconfirmedEmailBanner />
      <Button type="submit" label={t('budgets.join.submit')} disabled={!code || !allowed} />
      {afterSignUp ? <ButtonLink label={t('budgets.join.skip')} variant="link" to="/onboarding/choose" replace /> : null}
    </FormScreen>
  );
}
