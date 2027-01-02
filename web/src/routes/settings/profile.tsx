import { AVATAR_KEYS, type AvatarKey, COLOR_KEYS, type ColorKey, type Locale, Me } from '@two-cents/shared/contracts';
import { validateFirstName } from '@two-cents/shared/domain';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { apiRequest } from '@/auth/api-client';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Avatar } from '@/components/avatar';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Text } from '@/components/text';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { cn } from '@/lib/cn';

const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'CAD'];

/** US6: the profile shown to the household. */
export default function Profile() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const me = auth.me!;
  const [firstName, setFirstName] = useState(me.firstName);
  const [avatarKey, setAvatarKey] = useState<AvatarKey>(me.avatarKey);
  const [colorKey, setColorKey] = useState<ColorKey>(me.colorKey);
  const [locale, setLocale] = useState<Locale>(me.locale);
  const [currency, setCurrency] = useState(me.currency);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameOk = validateFirstName(firstName).ok;
  const shown = firstName.trim() || me.firstName;
  useUnsavedGuard(firstName.trim() !== me.firstName || avatarKey !== me.avatarKey || colorKey !== me.colorKey || locale !== me.locale || currency !== me.currency);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const updated = await apiRequest('PATCH', '/v1/me', { body: { firstName, avatarKey, colorKey, locale, currency }, schema: Me });
      auth.setMe(updated);
      setFirstName(updated.firstName);
      await i18n.changeLanguage(updated.locale);
      toast(i18n.t('web.saved'));
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormScreen title={t('profile.title')} back="/settings" onSubmit={() => nameOk && !saving && void save()}>
      <span aria-hidden className="self-center">
        <Avatar firstName={shown} avatarKey={avatarKey} colorKey={colorKey} size={72} />
      </span>
      <TextField label={t('auth.firstName')} hint={t('auth.firstNameHint')} value={firstName} onChangeText={setFirstName} maxLength={50} autoComplete="given-name" error={nameOk ? null : t('profile.nameRequired')} />
      <Options label={t('profile.avatar')} options={AVATAR_KEYS} value={avatarKey} onChange={setAvatarKey} name={(key) => t(`profile.avatars.${key}`)} picture={(key) => <Avatar firstName={shown} avatarKey={key} colorKey={colorKey} size={40} />} />
      <Options label={t('profile.color')} options={COLOR_KEYS} value={colorKey} onChange={setColorKey} name={(key) => t(`profile.colors.${key}`)} picture={(key) => <Avatar firstName={shown} avatarKey="initials" colorKey={key} size={40} />} />
      <Options label={t('profile.language')} options={['fr', 'en'] as const} value={locale} onChange={setLocale} name={(key) => t(`profile.languages.${key}`)} />
      <Options label={t('profile.currency')} hint={t('profile.currencyHint')} options={[...new Set([...CURRENCIES, me.currency])]} value={currency} onChange={setCurrency} name={(code) => code} />
      <ErrorBanner message={error} />
      <Button type="submit" label={t('profile.save')} loading={saving} disabled={!nameOk} />
    </FormScreen>
  );
}

/** One choice among small pictures or short words; real radio buttons, so arrow keys move between them. */
function Options<T extends string>({ label, hint, options, value, onChange, name, picture }: { label: string; hint?: string; options: readonly T[]; value: T; onChange: (value: T) => void; name: (value: T) => string; /** Shown instead of the name, which is then only read. */ picture?: (value: T) => ReactNode }) {
  const group = useId();
  return (
    <fieldset aria-describedby={hint ? `${group}-hint` : undefined}>
      <legend className="mb-2 text-sm/5 font-bold">{label}</legend>
      {hint ? (
        <Text as="p" id={`${group}-hint`} type="small" color="muted" className="-mt-1 mb-2">
          {hint}
        </Text>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o}
            className={cn(
              'flex min-h-13 min-w-13 cursor-pointer items-center justify-center rounded-full border font-bold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-text',
              picture ? 'p-0.5' : 'px-5',
              value !== o ? 'bg-background-element' : picture ? 'border-primary bg-background-element ring-2 ring-primary' : 'border-primary bg-primary text-on-primary',
            )}>
            <input type="radio" name={group} value={o} checked={value === o} onChange={() => onChange(o)} aria-label={name(o)} className="sr-only" />
            <span aria-hidden className="contents">
              {picture ? picture(o) : name(o)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
