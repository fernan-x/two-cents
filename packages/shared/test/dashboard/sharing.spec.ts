import fc from 'fast-check';
import { computeDashboard } from '../../src/domain/dashboard/dashboard';
import { forSharing } from '../../src/domain/dashboard/sharing';
import { hidePrivate } from '../../src/domain/dashboard/private';
import { buildMonth, monthArb } from './month-arb';

const text = (v: unknown) => JSON.stringify(v, (_k, x: unknown) => (typeof x === 'bigint' ? x.toString() : x));

describe('shared summary (FR-028, SC-009)', () => {
  it("holds nobody's private label or id, the sharer's included, and keeps every total", () => {
    fc.assert(
      fc.property(monthArb, (raw) => {
        const full = buildMonth(raw);
        const viewer = full.members[0].membershipId;
        const seen = hidePrivate(full, viewer);
        const before = computeDashboard(seen);
        const s = forSharing(seen);
        expect(s.figures).toEqual(before.figures);
        expect(s.groups).toEqual(before.groups);
        const secret = new Set(full.lines.filter((l) => l.isPrivate).map((l) => l.id));
        expect(s.envelopes.some((e) => secret.has(e.lineId))).toBe(false);
        for (const l of full.lines) if (secret.has(l.id)) expect(text(s)).not.toContain(`"${l.label}"`);
        for (const t of full.txns) expect(text(s)).not.toContain(`"${t.label}"`);
        const planned = full.lines.filter((l) => l.isPrivate).reduce((sum, l) => sum + l.planned, 0n);
        expect(s.private?.planned ?? 0n).toBe(planned);
        expect(s.private === null).toBe(secret.size === 0);
      }),
      { numRuns: 1000 },
    );
  });
});
