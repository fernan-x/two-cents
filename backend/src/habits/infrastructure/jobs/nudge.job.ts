import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Cron } from '@nestjs/schedule';
import type { Database } from '../../../shared-kernel/infrastructure/db/database';
import {
  LOCK_KEYS,
  withAdvisoryLock,
} from '../../../shared-kernel/infrastructure/db/advisory-lock';
import { SendNudges } from '../../application/use-cases/send-nudges';

/** Spec 006 research R7: every hour, nudges the members whose chosen hour it is where they are. */
@Injectable()
export class NudgeJob {
  private readonly logger = new Logger(NudgeJob.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly nudges: SendNudges,
  ) {}

  @Cron('10 * * * *')
  async run(): Promise<number> {
    const failed = (error: unknown) =>
      this.logger.error({ err: (error as Error).name }, 'nudge failed');
    try {
      return (
        (await withAdvisoryLock(this.db, LOCK_KEYS.sendNudges, () =>
          this.nudges.runDue(failed),
        )) ?? 0
      );
    } catch (error) {
      failed(error);
      return 0;
    }
  }
}
