import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  CompleteReviewRequest,
  HabitPreferences,
  type HabitsView,
  LocalDate,
  Mascot,
  SeenCelebrationsRequest,
} from '@two-cents/shared/contracts';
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
import {
  ZodBody,
  ZodValidationPipe,
} from '../../../shared-kernel/presentation/zod-validation.pipe';
import { CompleteReview } from '../../application/use-cases/complete-review';
import { Habits } from '../../application/use-cases/habits';

const Day = new ZodValidationPipe(LocalDate);

/** Spec 006 (contracts/rest-api.md). */
@Controller('budgets/:budgetId')
@UseGuards(AuthGuard, BudgetAccessGuard)
export class HabitsController {
  constructor(
    private readonly habits: Habits,
    private readonly review: CompleteReview,
  ) {}

  @Get('habits')
  @RequirePermission('budget.read')
  get(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
  ): Promise<HabitsView> {
    return this.habits.get(auth, budgetId);
  }

  @Put('check-ins/:day')
  @RequirePermission('entries.write')
  confirm(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('day', Day) day: string,
  ): Promise<HabitsView> {
    return this.habits.confirm(auth, budgetId, day);
  }

  /** The caller's own display and notifications only, so a Viewer may change them too. */
  @Put('habit-preferences')
  @RequirePermission('budget.read')
  setPreferences(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @ZodBody(HabitPreferences) body: z.infer<typeof HabitPreferences>,
  ): Promise<HabitPreferences> {
    return this.habits.setPreferences(auth, budgetId, body);
  }

  @Put('mascot')
  @RequirePermission('entries.write')
  setMascot(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @ZodBody(Mascot) body: z.infer<typeof Mascot>,
  ): Promise<Mascot> {
    return this.habits.setMascot(auth, budgetId, body);
  }

  /** What the caller has seen; changes nothing for anyone else. */
  @Post('celebrations/seen')
  @HttpCode(204)
  @RequirePermission('budget.read')
  markSeen(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @ZodBody(SeenCelebrationsRequest)
    body: z.infer<typeof SeenCelebrationsRequest>,
  ): Promise<void> {
    return this.habits.markSeen(auth, budgetId, body.keys);
  }

  @Post('months/:monthStart/review')
  @HttpCode(200)
  @RequirePermission('months.close')
  completeReview(
    @CurrentAuth() auth: AuthContext,
    @BudgetId() budgetId: string,
    @Param('monthStart', Day) monthStart: string,
    @ZodBody(CompleteReviewRequest) body: z.infer<typeof CompleteReviewRequest>,
  ): Promise<HabitsView> {
    return this.review.execute(auth, budgetId, monthStart, body);
  }
}
