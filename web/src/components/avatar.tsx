import type { AvatarKey, ColorKey } from '@two-cents/shared/contracts';

import { cn } from '@/lib/cn';

const GLYPHS: Record<Exclude<AvatarKey, 'initials'>, string> = {
  leaf: '🌿',
  sun: '☀️',
  moon: '🌙',
  star: '⭐️',
  heart: '❤️',
  coffee: '☕️',
  house: '🏠',
};

// Written in full: Tailwind only keeps class names it can read.
const COLORS: Record<ColorKey, string> = {
  blue: 'bg-avatar-blue',
  green: 'bg-avatar-green',
  orange: 'bg-avatar-orange',
  purple: 'bg-avatar-purple',
  pink: 'bg-avatar-pink',
  teal: 'bg-avatar-teal',
  red: 'bg-avatar-red',
  yellow: 'bg-avatar-yellow',
};

/** A person's avatar: preset glyph or initial on their color (FR-039). Labelled with their name. */
export function Avatar({
  firstName,
  avatarKey,
  colorKey,
  size = 48,
}: {
  firstName: string;
  avatarKey: AvatarKey;
  colorKey: ColorKey;
  size?: number;
}) {
  const content = avatarKey === 'initials' ? (Array.from(firstName.trim())[0]?.toUpperCase() ?? '?') : GLYPHS[avatarKey];
  return (
    <span
      role="img"
      aria-label={firstName}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-on-avatar', COLORS[colorKey])}
      style={{ width: size, height: size, fontSize: size * 0.45 }}>
      {content}
    </span>
  );
}
