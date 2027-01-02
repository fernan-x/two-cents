import type { ElementType, HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

/** The phone's text styles (mobile/src/components/themed-text.tsx), in rem so browser zoom and text size apply. */
const TYPES = {
  default: 'text-base/6 font-medium',
  title: 'text-5xl/[1.08] font-semibold',
  subtitle: 'text-[2rem]/[1.375] font-semibold',
  section: 'text-lg/6 font-bold',
  row: 'text-[0.9375rem]/5 font-semibold',
  small: 'text-sm/5 font-medium',
  smallBold: 'text-sm/5 font-bold',
  detail: 'text-[0.8125rem]/[1.125rem]',
} as const;
export type TextType = keyof typeof TYPES;

const COLORS = {
  text: 'text-text',
  muted: 'text-muted-text',
  primary: 'text-primary-text',
  danger: 'text-danger-text',
  success: 'text-success-text',
  warning: 'text-warning-text',
  info: 'text-info-text',
  onHero: 'text-on-hero',
  inherit: '',
} as const;
export type TextColor = keyof typeof COLORS;

export interface TextProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  type?: TextType;
  color?: TextColor;
}

export function Text({ as: Tag = 'span', type = 'default', color = 'text', className, ...rest }: TextProps) {
  return <Tag className={cn(TYPES[type], COLORS[color], className)} {...rest} />;
}
