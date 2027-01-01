import { EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/icon';

import { TextField, type TextFieldProps } from './text-field';

/** Password input with a show/hide toggle. */
export function PasswordField(props: TextFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      {...props}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('common.hidePassword') : t('common.showPassword')}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-text">
          {visible ? <EyeOff aria-hidden size={20} /> : <Icon name="eye" />}
        </button>
      }
    />
  );
}
