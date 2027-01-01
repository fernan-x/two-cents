import { Checkbox as Base } from 'radix-ui';
import { type ReactNode, useId } from 'react';

import { Icon } from '@/components/icon';

/** A labelled checkbox; the whole row is the target. */
export function CheckboxRow({ label, checked, disabled, onChange }: { label: ReactNode; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Base.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange(v === true)}
        className="relative inline-flex size-6 shrink-0 items-center justify-center rounded-sm border-2 border-muted-text bg-background-element before:absolute before:-inset-2.5 disabled:opacity-60 data-[state=checked]:border-primary data-[state=checked]:bg-primary">
        <Base.Indicator>
          <Icon name="check" size={16} className="text-on-primary" />
        </Base.Indicator>
      </Base.Root>
      <label htmlFor={id} className="min-w-0 flex-1 py-2 font-medium">
        {label}
      </label>
    </div>
  );
}
