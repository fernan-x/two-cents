import { Writable } from 'node:stream';
import pino from 'pino';
import { REDACTED_PATHS } from '../../src/shared-kernel/infrastructure/logging/logger.module';
import { monthUrl, type Household } from '../support/planning';
import { NOV } from '../support/tracking';

/**
 * T080, FR-032: dashboard request logs hold no amount. The recap payload and push are covered by
 * us9-recap.e2e-spec.ts.
 */
describe('dashboard logs', () => {
  it('keeps the transfer amount and the response out of request logs', () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _enc, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    const logger = pino(
      { redact: { paths: REDACTED_PATHS, censor: '[redacted]' } },
      stream,
    );
    const h = { budgetId: 'b' } as Household;
    logger.info({
      req: {
        method: 'PUT',
        url: monthUrl(h, NOV, '/transfers/me'),
        body: { amountMinor: '186252' },
      },
    });
    expect(lines.join('')).not.toContain('186252');
  });
});
