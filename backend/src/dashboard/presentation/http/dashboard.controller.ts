import {
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  LocalDate,
  RecapPreference,
  TransferMarkRequest,
  type TransferMarkResponse,
} from '@two-cents/shared/contracts';
import type { Response } from 'express';
import type { z } from 'zod';
import {
  BudgetAccessGuard,
  BudgetId,
  RequirePermission,
} from '../../../budgets/presentation/http/budget-access.guard';
import {
  type AuthContext,
  AuthGuard,
  CurrentAuth,
} from '../../../shared-kernel/presentation/auth.guard';
import { withEtag } from '../../../shared-kernel/presentation/with-etag';
import {
  ZodBody,
  ZodValidationPipe,
} from '../../../shared-kernel/presentation/zod-validation.pipe';
import { GetDashboard } from '../../application/use-cases/get-dashboard';
import { GetTrends } from '../../application/use-cases/get-trends';
import { Recap } from '../../application/use-cases/recap';
import { Transfers } from '../../application/use-cases/transfers';

const MonthStart = new ZodValidationPipe(LocalDate);

/** Spec 005 (contracts/rest-api.md). */
@Controller('budgets/:budgetId')
@UseGuards(AuthGuard, BudgetAccessGuard)
export class DashboardController {
  constructor(
    private readonly dashboard: GetDashboard,
    private readonly trends: GetTrends,
    private readonly transfers: Transfers,
    private readonly recap: Recap,
  ) {}

  @Get('months/:monthStart/dashboard')
  @RequirePermission('transactions.read')
  getDashboard(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('monthStart', MonthStart) monthStart: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    return withEtag(
      res,
      ifNoneMatch,
      () => this.dashboard.tag(auth, budgetId, monthStart),
      () => this.dashboard.execute(auth, budgetId, monthStart),
      (body) => body.tag,
    );
  }

  @Get('months/:monthStart/dashboard/trends')
  @RequirePermission('transactions.read')
  getTrends(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('monthStart', MonthStart) monthStart: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    return withEtag(
      res,
      ifNoneMatch,
      () => this.trends.tag(auth, budgetId, monthStart),
      () => this.trends.execute(auth, budgetId, monthStart),
      (body) => body.tag,
    );
  }

  @Put('months/:monthStart/transfers/me')
  @RequirePermission('entries.write')
  markTransfer(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('monthStart', MonthStart) monthStart: string,
    @ZodBody(TransferMarkRequest) body: z.infer<typeof TransferMarkRequest>,
  ): Promise<TransferMarkResponse> {
    return this.transfers.mark(
      auth,
      budgetId,
      monthStart,
      BigInt(body.amountMinor),
    );
  }

  @Delete('months/:monthStart/transfers/me')
  @HttpCode(204)
  @RequirePermission('entries.write')
  unmarkTransfer(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('monthStart', MonthStart) monthStart: string,
  ): Promise<void> {
    return this.transfers.unmark(auth, budgetId, monthStart);
  }

  @Get('recap-preference')
  @RequirePermission('budget.read')
  getRecap(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
  ): Promise<RecapPreference> {
    return this.recap.get(auth, budgetId);
  }

  /** The caller's own notifications only, so a Viewer may change it too. */
  @Put('recap-preference')
  @RequirePermission('budget.read')
  setRecap(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @ZodBody(RecapPreference) body: z.infer<typeof RecapPreference>,
  ): Promise<RecapPreference> {
    return this.recap.set(auth, budgetId, body.enabled);
  }
}
