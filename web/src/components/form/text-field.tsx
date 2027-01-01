import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from 'react';

import { Text } from '@/components/text';
import { cn } from '@/lib/cn';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string | null;
  hint?: string;
  trailing?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

/** Labelled input; the error is linked to the field and announced (constitution Principle VIII). */
export function TextField({ label, error, hint, trailing, className, onChangeText, id, ref, ...input }: TextFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  const note = error ?? hint;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="text-sm/5 font-bold">
        {label}
      </label>
      <div
        className={cn(
          'flex min-h-13 items-center rounded-md border border-text-secondary bg-background-element has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-primary-text',
          error && 'border-danger-text',
        )}>
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${fieldId}-note` : undefined}
          onChange={(e) => onChangeText(e.target.value)}
          className={cn('min-w-0 flex-1 rounded-md bg-transparent px-4 py-2 text-[1.0625rem] text-text outline-none placeholder:text-muted-text', className)}
          {...input}
        />
        {trailing}
      </div>
      <Text as="p" id={`${fieldId}-note`} type="small" color={error ? 'danger' : 'muted'} role={error ? 'alert' : undefined} className="empty:hidden">
        {note}
      </Text>
    </div>
  );
}
