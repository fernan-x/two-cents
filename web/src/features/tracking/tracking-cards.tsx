import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import type { Tone } from '@/components/ui';
import { cn } from '@/lib/cn';

/** 825 → "82,5 %". Integer thousandths only, no money involved. */
export function formatPermille(permille: number, language: string): string {
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'fr-FR', { style: 'percent', maximumFractionDigits: 1 }).format(permille / 1000);
}

/** A state shown by icon and text, never color alone (Principle VIII). */
export function StateBadge({ icon, tone, label }: { icon: IconName; tone: Tone; label: string }) {
  const [background, foreground] =
    tone === 'danger' ? ['bg-danger-background', 'text-danger'] : tone === 'warning' ? ['bg-warning-background', 'text-warning'] : ['bg-tint', 'text-primary'];
  return (
    <span className={cn('inline-flex items-center gap-1 self-start rounded-full px-2 py-0.5', background)}>
      <Icon name={icon} size={14} className={foreground} />
      <Text type="smallBold" color={tone === 'warning' ? 'warning' : 'text'}>
        {label}
      </Text>
    </span>
  );
}
