import { Module, type Provider } from '@nestjs/common';
import { BudgetsCoreModule } from '../budgets/budgets-core.module';
import { BudgetAccessGuard } from '../budgets/presentation/http/budget-access.guard';
import { DashboardModule } from '../dashboard/dashboard.module';
import { PlanningCoreModule } from '../planning/planning-core.module';
import { Celebrations } from './application/services/celebrations';
import { HabitsStates } from './application/services/habits-state';
import { CompleteReview } from './application/use-cases/complete-review';
import { Goals } from './application/use-cases/goals';
import { Habits } from './application/use-cases/habits';
import { SendNudges } from './application/use-cases/send-nudges';
import { GOAL_REPOSITORY } from './domain/ports/goal-repository';
import {
  HABITS_REPOSITORY,
  NUDGE_REPOSITORY,
} from './domain/ports/repositories';
import { HabitsExportContributor } from './infrastructure/export/habits-export.contributor';
import { NudgeJob } from './infrastructure/jobs/nudge.job';
import { DrizzleGoalRepository } from './infrastructure/persistence/drizzle-goal.repository';
import {
  DrizzleHabitsRepository,
  DrizzleNudgeRepository,
} from './infrastructure/persistence/drizzle-habits.repositories';
import { GoalsController } from './presentation/http/goals.controller';
import { HabitsController } from './presentation/http/habits.controller';

const adapters: Provider[] = [
  { provide: HABITS_REPOSITORY, useClass: DrizzleHabitsRepository },
  { provide: GOAL_REPOSITORY, useClass: DrizzleGoalRepository },
  { provide: NUDGE_REPOSITORY, useClass: DrizzleNudgeRepository },
];

/** Spec 006: streak, monthly review, nudges, mascot and savings goals. Reads specs 003 to 005; none of them knows it. */
@Module({
  imports: [BudgetsCoreModule, PlanningCoreModule, DashboardModule],
  controllers: [HabitsController, GoalsController],
  providers: [
    ...adapters,
    BudgetAccessGuard,
    HabitsStates,
    Celebrations,
    Goals,
    Habits,
    CompleteReview,
    SendNudges,
    NudgeJob,
    HabitsExportContributor,
  ],
})
export class HabitsModule {}
