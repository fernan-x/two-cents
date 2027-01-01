/* global __dirname */
/**
 * Turns the drawings in assets/mascot/ into src/features/mascot/art.ts: `node scripts/build-mascot.js`.
 * Run it again after replacing a drawing. Each pose is cut into slices so that the tail and the eyes
 * can move on their own; a group with 5 fluff levels becomes a list of 5. Wearables are left out
 * until they can be earned (spec 006 release 3).
 */
const fs = require('node:fs');
const path = require('node:path');

const POSES = { calm: 'calm', smile: 'smile', puppy_eyes: 'puppy-eyes', asleep: 'asleep', zoomies: 'zoomies' };
const NOT_YET = ['winter-coat', 'bandana', 'hat'];
/** Groups that move, per pose. */
const MOVING = { calm: ['tail', 'eyes'], smile: ['tail', 'eyes'], puppy_eyes: ['tail'], asleep: [], zoomies: ['tail'] };

/** The elements directly inside `xml`, in drawing order. */
function children(xml) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (const tag of xml.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (tag[1]) depth--;
    else {
      if (depth === 0) start = tag.index;
      if (!tag[3]) depth++;
    }
    if (depth === 0) out.push(xml.slice(start, tag.index + tag[0].length));
  }
  if (depth !== 0) throw new Error('unbalanced drawing');
  return out;
}
const idOf = (xml) => /^<g id="([^"]+)"/.exec(xml)?.[1];
const open = (xml) => /^<[^>]+>/.exec(xml)[0];
const inner = (xml) => xml.slice(open(xml).length, xml.lastIndexOf('</'));
/** Group names have done their work here; clip paths keep theirs. */
const clean = (xml) => xml.replace(/<g id="[^"]*"/g, '<g').replace(/ display="none"/g, '');

function layer(xml, pose) {
  const id = idOf(xml);
  const levels = children(inner(xml)).filter((c) => /^[a-z-]+-[1-5]$/.test(idOf(c) ?? ''));
  if (levels.length === 0) return [clean(xml)];
  if (levels.length !== 5) throw new Error(`${pose} ${id}: ${levels.length} levels`);
  // The drawn motion lines would double the real movement.
  const still = (l) => (pose === 'smile' && id === 'tail' ? l.replace(/<path [^>]*>(?=<\/g><\/g>$)/, '') : l);
  return [clean(open(xml)), levels.map((l) => clean(still(l))), '</g>'];
}

const art = {};
for (const [pose, file] of Object.entries(POSES)) {
  const svg = fs.readFileSync(path.join(__dirname, `../assets/mascot/samoyed-${file}.svg`), 'utf8');
  const slices = [];
  for (const child of children(inner(svg.slice(svg.indexOf('<svg'))).replace(/\n\s*/g, ''))) {
    const id = idOf(child);
    if (child.startsWith('<title') || NOT_YET.includes(id)) continue;
    const part = MOVING[pose].includes(id) ? id : 'still';
    const last = slices.at(-1);
    if (last?.part === part) last.xml.push(...layer(child, pose));
    else slices.push({ part, xml: layer(child, pose) });
  }
  art[pose] = slices;
}

fs.writeFileSync(
  path.join(__dirname, '../src/features/mascot/art.ts'),
  `// Generated from assets/mascot/ by scripts/build-mascot.js. Do not edit.
import type { MascotMood } from '@two-cents/shared/domain';

export interface Slice {
  part: 'still' | 'tail' | 'eyes';
  /** Drawing in order; a list holds one drawing per fluff level. */
  xml: (string | string[])[];
}

export const ART: Record<MascotMood, Slice[]> = ${JSON.stringify(art, null, 1)};
`,
);
