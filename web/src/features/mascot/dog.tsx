import type { Mascot } from '@two-cents/shared/contracts';
import type { MascotMood } from '@two-cents/shared/domain';
import { type CSSProperties, useEffect, useState } from 'react';

import { cn } from '@/lib/cn';

type Art = typeof import('./art');
type Slice = Art['ART'][MascotMood][number];
/** 90 kB of drawings, loaded after the figures. */
let art: Art | null = null;

const CANVAS = 720;
/** Where each tail is attached, on the canvas. */
const TAIL: Partial<Record<MascotMood, { x: number; y: number }>> = {
  calm: { x: 490, y: 520 },
  puppy_eyes: { x: 490, y: 520 },
  smile: { x: 520, y: 494 },
  zoomies: { x: 158, y: 440 },
};
const EYES_Y = 292;
const WAGS: Partial<Record<MascotMood, number>> = { calm: 2, puppy_eyes: 1, smile: 8, zoomies: 8 };
const WAG_MS = 560;
/** Written in full: Tailwind only keeps class names it can read. */
const COLLARS: Record<Mascot['collar'], string> = {
  red: 'text-collar-red',
  yellow: 'text-collar-yellow',
  green: 'text-collar-green',
  purple: 'text-collar-purple',
  blue: 'text-collar-blue',
};

/**
 * The drawn dog. Purely decorative: whoever shows it says its mood in words (spec 006 FR-024). It
 * moves for a few seconds when its mood changes or `play` does, never in a loop, and not at all with
 * reduced motion (see theme.css).
 */
export function Dog({
  mood,
  fluff = 1,
  collar = 'red',
  size,
  play,
}: {
  mood: MascotMood;
  fluff?: number;
  collar?: Mascot['collar'];
  size: number;
  /** Change it to make the dog move again; leave it out for a still picture. */
  play?: number;
}) {
  const [drawings, setDrawings] = useState(art);
  useEffect(() => {
    if (!drawings) void import('./art').then((loaded) => setDrawings((art = loaded)), () => undefined);
  }, [drawings]);
  const moving = play !== undefined;
  const wags = WAGS[mood] ?? 0;
  const pivot = TAIL[mood];
  const moves: Record<Slice['part'], CSSProperties | undefined> = {
    still: undefined,
    tail: pivot && { transformOrigin: `${(pivot.x / CANVAS) * 100}% ${(pivot.y / CANVAS) * 100}%`, animation: `dog-wag ${WAG_MS}ms ease-in-out ${wags}` },
    eyes: { transformOrigin: `50% ${(EYES_Y / CANVAS) * 100}%`, animation: `dog-blink 200ms ease-in-out ${wags * WAG_MS + 200}ms 1` },
  };
  return (
    <span aria-hidden data-testid={`dog-${mood}-${fluff}`} className={cn('relative block shrink-0 select-none', COLLARS[collar])} style={{ width: size, height: size }}>
      {/* A new key starts the movements again. */}
      <span key={`${mood}-${play}`} className={cn('absolute inset-0', moving && 'dog-moves')} style={moving && mood === 'zoomies' ? { animation: 'dog-hop 440ms ease-in-out 6' } : undefined}>
        {drawings?.ART[mood].map((slice, i) => (
          <svg
            key={i}
            viewBox={`0 0 ${CANVAS} ${CANVAS}`}
            className="absolute inset-0 size-full"
            style={moving ? moves[slice.part] : undefined}
            // Our own generated file, never anything typed.
            dangerouslySetInnerHTML={{ __html: slice.xml.map((x) => (typeof x === 'string' ? x : x[fluff - 1])).join('') }}
          />
        ))}
      </span>
    </span>
  );
}
