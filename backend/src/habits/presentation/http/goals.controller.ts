import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CreateGoalRequest,
  type GoalHistoryResponse,
  type GoalsView,
  UpdateGoalRequest,
} from '@two-cents/shared/contracts';
import { z } from 'zod';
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
import {
  ZodBody,
  ZodValidationPipe,
} from '../../../shared-kernel/presentation/zod-validation.pipe';
import { Goals } from '../../application/use-cases/goals';

/** Spec 006 US5 (contracts/rest-api.md). Every write returns all the goals. */
@Controller('budgets/:budgetId/goals')
@UseGuards(AuthGuard, BudgetAccessGuard)
export class GoalsController {
  constructor(private readonly goals: Goals) {}

  @Get()
  @RequirePermission('budget.read')
  list(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
  ): Promise<GoalsView> {
    return this.goals.list(auth, budgetId);
  }

  @Get('history')
  @RequirePermission('budget.read')
  history(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
  ): Promise<GoalHistoryResponse> {
    return this.goals.history(auth, budgetId);
  }

  @Post()
  @RequirePermission('entries.write')
  create(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @ZodBody(CreateGoalRequest) body: z.infer<typeof CreateGoalRequest>,
  ): Promise<GoalsView> {
    return this.goals.create(auth, budgetId, body);
  }

  @Patch(':goalId')
  @RequirePermission('entries.write')
  update(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('goalId', ParseUUIDPipe) goalId: string,
    @ZodBody(UpdateGoalRequest) body: z.infer<typeof UpdateGoalRequest>,
  ): Promise<GoalsView> {
    return this.goals.update(auth, budgetId, goalId, body);
  }

  @Delete(':goalId')
  @RequirePermission('entries.write')
  remove(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('goalId', ParseUUIDPipe) goalId: string,
    @Query(
      'expectedVersion',
      new ZodValidationPipe(z.coerce.number().int().min(1)),
    )
    expectedVersion: number,
  ): Promise<GoalsView> {
    return this.goals.remove(auth, budgetId, goalId, expectedVersion);
  }
}
