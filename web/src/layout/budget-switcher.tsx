import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { budgetsApi } from '@/features/budgets/api';
import { budgetKeys } from '@/features/budgets/query-keys';
import { roleLabel } from '@/features/budgets/role-label';
import { cn } from '@/lib/cn';

/** The budget shown, and moving to another one in two clicks (spec 002 FR-035). */
export function BudgetSwitcher({ budgetId, name, className }: { budgetId: string; name: string; className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mine = useQuery({ queryKey: budgetKeys.mine, queryFn: budgetsApi.mine });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${t('web.currentBudget', { name })}. ${t('web.budgets')}`}
        className={cn('flex min-h-11 min-w-0 items-center gap-2 rounded-md px-3 text-left hover:bg-background-selected', className)}>
        <Text type="row" className="min-w-0 flex-1 truncate">
          {name}
        </Text>
        <Icon name="chevD" size={18} className="text-muted-text" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={budgetId} onValueChange={(id) => void navigate(`/budgets/${id}`)}>
          {mine.data?.budgets.map((b) => (
            <DropdownMenuRadioItem key={b.id} value={b.id}>
              <span className="flex flex-col">
                <span>{b.name}</span>
                <Text type="detail" color="muted">
                  {roleLabel(t, b.myRole)}
                </Text>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon="switch" onSelect={() => void navigate(`/budgets/picker?current=${budgetId}`)}>
          {t('budgets.picker.title')}
        </DropdownMenuItem>
        <DropdownMenuItem icon="plus" onSelect={() => void navigate('/budgets/new')}>
          {t('budgets.picker.create')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
