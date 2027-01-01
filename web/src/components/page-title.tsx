import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Text, type TextType } from '@/components/text';
import { cn } from '@/lib/cn';

/**
 * The title of a page. It names the browser tab and receives focus after a change of address, so a
 * screen reader starts at the new page (contracts/browser.md "Keyboard").
 */
export function PageTitle({ children, name, type = 'subtitle', className }: { children: ReactNode; /** Tab title when `children` is not text. */ name?: string; type?: TextType; className?: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLHeadingElement>(null);
  const text = name ?? (typeof children === 'string' ? children : '');
  useEffect(() => {
    const app = t('common.appName');
    document.title = text && text !== app ? `${text} · ${app}` : app;
  }, [text, t]);
  useEffect(() => {
    // Not over a field that asked for the focus itself.
    if (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <Text as="h1" type={type} className={cn('outline-none', className)} {...{ ref, tabIndex: -1 }}>
      {children}
    </Text>
  );
}
