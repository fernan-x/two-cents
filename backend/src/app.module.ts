import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { BudgetsModule } from './budgets/budgets.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { HabitsModule } from './habits/habits.module';
import { IdentityModule } from './identity/identity.module';
import { PlanningModule } from './planning/planning.module';
import { TrackingModule } from './tracking/tracking.module';
import { EnvModule } from './shared-kernel/infrastructure/config/env.module';
import { DbModule } from './shared-kernel/infrastructure/db/db.module';
import { HttpContextModule } from './shared-kernel/infrastructure/http/http.module';
import { LoggerModule } from './shared-kernel/infrastructure/logging/logger.module';
import { MailModule } from './shared-kernel/infrastructure/mail/mail.module';
import { OutboxModule } from './shared-kernel/infrastructure/outbox/outbox.module';
import { PushModule } from './shared-kernel/infrastructure/push/push.module';
import { SystemModule } from './shared-kernel/infrastructure/system/system.module';
import { WellKnownModule } from './shared-kernel/infrastructure/well-known/well-known.module';

@Module({
  imports: [
    EnvModule,
    LoggerModule,
    SystemModule,
    DbModule,
    MailModule,
    OutboxModule,
    PushModule,
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 10 }]),
    ScheduleModule.forRoot(),
    HttpContextModule,
    IdentityModule,
    BudgetsModule,
    PlanningModule,
    TrackingModule,
    DashboardModule,
    HabitsModule,
    WellKnownModule,
  ],
})
export class AppModule {}
