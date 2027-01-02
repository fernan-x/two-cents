import { Switch as Base } from 'radix-ui';
import { useId } from 'react';

import { Text } from '@/components/text';

/** A setting turned on or off at once. The whole row, 44 px high at least, is the target. */
export function SwitchRow({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <label htmlFor={id} className="flex min-w-0 flex-1 flex-col gap-0.5 py-2">
        <Text type="row">{label}</Text>
        {hint ? (
          <Text type="detail" color="muted" id={`${id}-hint`}>
            {hint}
          </Text>
        ) : null}
      </label>
      <Base.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="relative inline-flex h-8 w-13 shrink-0 items-center rounded-full border-2 border-muted-text bg-track transition-colors before:absolute before:-inset-2 disabled:opacity-60 data-[state=checked]:border-primary data-[state=checked]:bg-primary">
        <Base.Thumb className="block size-5 translate-x-1 rounded-full bg-muted-text transition-transform data-[state=checked]:translate-x-6 data-[state=checked]:bg-on-primary" />
      </Base.Root>
    </div>
  );
}
