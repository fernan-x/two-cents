import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { cn } from '@/lib/cn';

import { readReceipt } from './receipts';

function Preview({ jpeg, number, onRemove }: { jpeg: ArrayBuffer; number: number; onRemove: () => void }) {
  const { t } = useTranslation();
  const url = useMemo(() => URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' })), [jpeg]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <li className="relative">
      <img src={url} alt={t('web.photoNumber', { number })} className="size-20 rounded-md border object-cover" />
      <button type="button" aria-label={t('web.removePhoto', { number })} onClick={onRemove} className="absolute -top-3 -right-3 flex size-11 items-center justify-center">
        <span className="flex size-7 items-center justify-center rounded-full bg-hero text-on-hero">
          <Icon name="x" size={16} />
        </span>
      </button>
    </li>
  );
}

/** Receipt photos: the phone offers its camera or library, a computer a file or a drop. */
export function PhotoField({ photos, max, onChange }: { photos: readonly ArrayBuffer[]; max: number; onChange: (photos: ArrayBuffer[]) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const [over, setOver] = useState(false);
  const [failed, setFailed] = useState(false);

  const add = async (files: Iterable<File>) => {
    setFailed(false);
    const read = await Promise.allSettled([...files].slice(0, max - photos.length).map(readReceipt));
    setFailed(read.some((r) => r.status === 'rejected'));
    const added = read.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    if (added.length) onChange([...photos, ...added]);
  };

  return (
    <div className="flex flex-col gap-2">
      <Text type="smallBold" color="muted">
        {t('tracking.quickAdd.photo')}
      </Text>
      {photos.length ? (
        <ul className="flex flex-wrap gap-4 pt-1">
          {photos.map((jpeg, i) => (
            <Preview key={i} jpeg={jpeg} number={i + 1} onRemove={() => onChange(photos.filter((_, n) => n !== i))} />
          ))}
        </ul>
      ) : null}
      {photos.length < max ? (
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
            void add(e.dataTransfer.files);
          }}
          className={cn(
            'relative flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-muted-text px-4 py-2 hover:bg-background-selected has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-primary-text desktop:min-h-20',
            over && 'bg-background-selected',
          )}>
          <Icon name="plus" size={18} />
          <span className="desktop:hidden">{t('web.addPhoto')}</span>
          <span className="hidden desktop:inline">{t('web.dropPhoto')}</span>
          <input
            id={id}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              void add([...(e.target.files ?? [])]);
              // The same file can be chosen again.
              e.target.value = '';
            }}
          />
        </label>
      ) : null}
      <Text as="p" role="alert" type="small" color="danger" className="empty:hidden">
        {failed ? t('web.unreadablePhoto') : null}
      </Text>
    </div>
  );
}
