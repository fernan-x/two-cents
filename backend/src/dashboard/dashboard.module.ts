import { Module, type Provider } from '@nestjs/common';
import { BudgetsCoreModule } from '../budgets/budgets-core.module';
import { BudgetAccessGuard } from '../budgets/presentation/http/budget-access.guard';
import { PlanningCoreModule } from '../planning/planning-core.module';
import { TrackingModule } from '../tracking/tracking.module';
import { GetDashboard } from './application/use-cases/get-dashboard';
import { GetTrends } from './application/use-cases/get-trends';
import { Recap } from './application/use-cases/recap';
import { Transfers } from './application/use-cases/transfers';
import {
  DASHBOARD_STATE_READER,
  RECAP_PREFERENCE_REPOSITORY,
  TRANSFER_MARK_REPOSITORY,
} from './domain/ports/repositories';
import { DashboardExportContributor } from './infrastructure/export/dashboard-export.contributor';
import {
  DrizzleDashboardStateReader,
  DrizzleRecapPreferenceRepository,
  DrizzleTransferMarkRepository,
} from './infrastructure/persistence/drizzle-dashboard.repositories';
import { DashboardController } from './presentation/http/dashboard.controller';

const adapters: Provider[] = [
  {
    provide: TRANSFER_MARK_REPOSITORY,
    useClass: DrizzleTransferMarkRepository,
  },
  {
    provide: RECAP_PREFERENCE_REPOSITORY,
    useClass: DrizzleRecapPreferenceRepository,
  },
  { provide: DASHBOARD_STATE_READER, useClass: DrizzleDashboardStateReader },
];

/** Spec 005: the month dashboard. Reads planning and tracking; neither knows about it. */
@Module({
  imports: [BudgetsCoreModule, PlanningCoreModule, TrackingModule],
  controllers: [DashboardController],
  providers: [
    ...adapters,
    BudgetAccessGuard,
    GetDashboard,
    GetTrends,
    Transfers,
    Recap,
    DashboardExportContributor,
  ],
  // Spec 006 checks the tag a review was based on, and counts late payments.
  exports: [GetDashboard],
})
export class DashboardModule {}
