import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/icon';
import { Spinner } from '@/components/form';
import { Text } from '@/components/text';
import { cn } from '@/lib/cn';

/** Chooses one file, or takes the one dropped. What it holds is checked by the caller: a drop ignores `accept`. */
export function FileDrop({ label, accept, busy, disabled, onFile }: { label: string; accept: string; busy?: boolean; disabled?: boolean; onFile: (file: File) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const [over, setOver] = useState(false);
  const off = busy || disabled;
  const take = (files: FileList | null) => {
    const file = files?.[0];
    if (file && !off) onFile(file);
  };
  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={cn(
        'relative flex min-h-13 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-muted-text bg-background-element px-4 py-3 text-center hover:bg-background-selected has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-primary-text desktop:min-h-40',
        over && 'border-primary bg-background-selected',
        off && 'cursor-default opacity-60',
      )}>
      <span className="flex items-center gap-2 font-bold text-primary-text">
        {busy ? <Spinner /> : <Icon name="doc" />}
        {label}
      </span>
      <Text type="small" color="muted" aria-hidden className="hidden desktop:inline">
        {t('web.dropFile')}
      </Text>
      <input
        id={id}
        type="file"
        aria-label={label}
        accept={accept}
        disabled={off}
        className="sr-only"
        onChange={(e) => {
          take(e.target.files);
          // The same file can be chosen again.
          e.target.value = '';
        }}
      />
    </label>
  );
}
