import { Me } from '@two-cents/shared/contracts';
import { parseAmount } from '@two-cents/shared/domain';
import { expect, it } from 'vitest';

it('resolves the shared contracts and calculations from source', () => {
  expect(Me.safeParse({}).success).toBe(false);
  expect(typeof parseAmount).toBe('function');
});
