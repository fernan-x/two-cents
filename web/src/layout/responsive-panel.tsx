import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CircleIconButton } from '@/components/ui';
import { Text } from '@/components/text';
import { cn } from '@/lib/cn';
import { useFocusReturn } from '@/lib/use-focus-return';

/**
 * What the phone shows as a sheet: slides up below 1024 px, then a centred dialog or a side panel.
 * Only styles change at 1024 px, so turning a tablet or resizing a window keeps what was typed.
 */
export function ResponsivePanel({
  open,
  onClose,
  title,
  hideTitle = false,
  desktop = 'dialog',
  children,
  footer,
  initialFocus,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hideTitle?: boolean;
  /** `beside`: the page behind stays in full light, to be read while filling the panel. */
  desktop?: 'dialog' | 'side' | 'beside';
  children: ReactNode;
  /** Stays visible under the scrolling content, unless it would leave too little of it. */
  footer?: ReactNode;
  /** Focuses something else than the first control. */
  initialFocus?: () => HTMLElement | null;
}) {
  const { t } = useTranslation();
  const focus = useFocusReturn();
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn('fixed inset-0 z-40 bg-scrim', desktop === 'beside' && 'desktop:bg-transparent')} />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            focus.remember();
            const target = initialFocus?.();
            if (target) {
              e.preventDefault();
              target.focus();
            }
          }}
          onCloseAutoFocus={focus.restore}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-xl bg-background text-text shadow-float outline-none short:overflow-y-auto',
            desktop === 'dialog'
              ? 'desktop:inset-auto desktop:top-1/2 desktop:left-1/2 desktop:max-h-[85dvh] desktop:w-140 desktop:-translate-x-1/2 desktop:-translate-y-1/2 desktop:rounded-xl'
              : 'desktop:inset-y-0 desktop:right-0 desktop:left-auto desktop:max-h-none desktop:w-120 desktop:rounded-none desktop:rounded-l-xl',
            desktop === 'beside' && 'desktop:w-100',
          )}>
          <div className="flex items-center justify-between gap-3 px-6 pt-4">
            <Dialog.Title asChild>
              <Text as="h2" type="section" className={cn(hideTitle && 'sr-only')}>
                {title}
              </Text>
            </Dialog.Title>
            <Dialog.Close asChild>
              <CircleIconButton icon="x" label={t('web.close')} className="ml-auto" />
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 short:flex-none short:overflow-visible pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
          {footer ? <div className="border-t px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
