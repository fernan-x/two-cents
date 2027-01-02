import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Category, Group, Kind, LineView, Scope, SplitMode } from '@two-cents/shared/contracts';
import { computeShares, needsScope } from '@two-cents/shared/domain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Amount } from '@/components/amount';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, TextField } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { SwitchRow } from '@/components/ui/switch';
import { Choices } from '@/features/budgets/components';
import { formatMinor } from '@/features/budgets/format';
import { useClose } from '@/features/dashboard/panel';
import { goalsQuery } from '@/features/goals/use-goals';
import { ResponsivePanel } from '@/layout/responsive-panel';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { onSubmit } from '@/lib/on-submit';

import { AmountField, amountInputText, readAmount } from './amount-field';
import { planningApi } from './api';
import { askConflict, staleCurrent } from './conflict-dialog';
import { FormulaInput, type FormulaValue, readFormula } from './formula-input';
import { LineRow } from './line-row';
import { OfflineBanner } from './offline-banner';
import { OverrunBadge } from './overrun-badge';
import { memberName, otherName, type PlanOutlet } from './plan-sections';
import { planningKeys } from './query-keys';
import { askScope } from './scope-sheet';
import { countedIncomes, SplitPicker } from './split-picker';
import { type SubItemInputValue, subItemsBalance, SubItemsEditor } from './sub-items-editor';
import { type LineDraft, liveSummary } from './use-live-summary';
import { useMonthMutation } from './use-month';

const GROUPS: Group[] = ['personal', 'recurring_shared', 'one_off_shared'];
const KINDS: Kind[] = ['expense', 'savings'];

/** Add or edit a budget line. What may not be edited is only shown. */
export function LinePanel({ lineId, initialGroup, initialOwner, ...plan }: PlanOutlet & { lineId: string | null; initialGroup?: Group; /** Whose line to add. */ initialOwner?: string }) {
  const { t } = useTranslation();
  const { budgetId, monthStart, detail } = plan;
  const close = useClose(`/budgets/${budgetId}/months/${monthStart}`);
  // As it was when opened. The month is refreshed behind the form: a partner's change must neither
  // replace what is typed nor be overwritten without asking (FR-034).
  const [line] = useState(() => detail.lines.find((l) => l.id === lineId));
  const [editable] = useState(() => (line ? line.editable : detail.can.editShared));
  if (editable && (line || !lineId)) return <LineForm {...plan} line={line} initialGroup={initialGroup} initialOwner={initialOwner} close={close} />;
  return (
    <ResponsivePanel open onClose={close} title={t(line || lineId ? 'planning.line.editTitle' : 'planning.line.newTitle')} desktop="beside">
      <OfflineBanner />
      {line ? (
        <Card className="gap-0 py-2">
          <LineRow line={line} detail={detail} />
        </Card>
      ) : lineId ? (
        <ErrorBanner message={t('errors.NOT_FOUND')} />
      ) : (
        <Text color="muted">{t('planning.month.readOnly')}</Text>
      )}
    </ResponsivePanel>
  );
}

/**
 * US1, US3, US4; FR-012 to FR-023. Personal lines take one amount and may be private; shared lines
 * are split by custom amounts (checked against a typed total, FR-020), equal parts, income or one
 * payer. Amounts may be periodic (FR-023), the line an envelope with sub-items (FR-015). What each
 * member would have left is shown while typing, here and in the plan (FR-031).
 */
function LineForm({ budgetId, monthStart, detail, setDraft, line, initialGroup, initialOwner, close }: PlanOutlet & { line?: LineView; initialGroup?: Group; initialOwner?: string; close: () => void }) {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const client = useQueryClient();
  const me = detail.members.find((m) => m.isMe);
  const { currency } = detail;
  const money = (minor: string) => formatMinor(minor, currency, i18n.language);
  const typed = (minor: string) => amountInputText(minor, i18n.language);
  const name = (id: string) => memberName(t, detail, id);
  const categories = useQuery({ queryKey: planningKeys.categories(budgetId), queryFn: () => planningApi.categories(budgetId) });

  const [label, setLabel] = useState(line?.label ?? '');
  const [kind, setKind] = useState<Kind>(line?.kind ?? 'expense');
  const [group, setGroup] = useState<Group>(line?.group ?? initialGroup ?? 'recurring_shared');
  // Whose personal line: theirs for good once it is one (spec 008 FR-009).
  const people = detail.members.filter((m) => !m.formerMember);
  const [owner, setOwner] = useState(() => line?.ownerMembershipId ?? people.find((m) => m.membershipId === initialOwner)?.membershipId ?? me?.membershipId ?? people[0]?.membershipId ?? null);
  const [mode, setMode] = useState<SplitMode>(line?.splitMode ?? 'custom');
  const [payer, setPayer] = useState<string | null>(line?.payerMembershipId ?? null);
  const [amountInput, setAmountInput] = useState<FormulaValue>(() =>
    line?.formula
      ? { frequency: line.formula.kind, base: typed(line.formula.baseMinor), factor: String(line.formula.factor) }
      : { frequency: 'monthly', base: line && (line.group === 'personal' || line.splitMode !== 'custom') ? typed(line.totalMinor) : '', factor: '2' },
  );
  const [total, setTotal] = useState(line && line.group !== 'personal' && line.splitMode === 'custom' ? typed(line.totalMinor) : '');
  const [shares, setShares] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      detail.members.map((m) => {
        const s = line?.shares.find((x) => x.membershipId === m.membershipId);
        return [m.membershipId, s && line?.group !== 'personal' ? typed(s.amountMinor) : ''];
      }),
    ),
  );
  const [categoryId, setCategoryId] = useState<string | null>(line?.categoryId ?? null);
  const [isEnvelope, setIsEnvelope] = useState(line?.isEnvelope ?? false);
  const [subItems, setSubItems] = useState<SubItemInputValue[]>(() => line?.subItems.map((s) => ({ key: s.id, label: s.label, amount: s.amountMinor ? typed(s.amountMinor) : '' })) ?? []);
  const [isPrivate, setIsPrivate] = useState(line?.isPrivate ?? false);
  const [error, setError] = useState<unknown>(null);

  const values = JSON.stringify([label, kind, group, owner, mode, payer, amountInput, total, shares, categoryId, isEnvelope, subItems, isPrivate]);
  const [opened] = useState(values);
  const release = useUnsavedGuard(values !== opened);

  const personal = group === 'personal';
  const choosesOwner = personal && line?.group !== 'personal';
  /** The person concerned, when it is not me. */
  const other = personal ? otherName(t, detail, owner) : null;
  const custom = !personal && mode === 'custom';
  const formulaRead = readFormula(amountInput, currency);
  const totalRead = readAmount(total, currency);
  const shareReads = detail.members.map((m) => ({ id: m.membershipId, ...readAmount(shares[m.membershipId] ?? '', currency) }));
  const sharesValid = shareReads.every((s) => !s.error) && shareReads.some((s) => s.minor !== null);
  const sharesSum = shareReads.reduce((sum, s) => sum + BigInt(s.minor ?? '0'), 0n);
  const difference = custom && sharesValid && totalRead.minor !== null ? BigInt(totalRead.minor) - sharesSum : 0n;

  // The line's amounts as the API will compute them (FR-017, FR-023), for the live summary.
  const computed = ((): { totalMinor: string; shares: { membershipId: string; amountMinor: string }[] } | null => {
    if (personal) return formulaRead && owner ? { totalMinor: formulaRead.totalMinor, shares: [{ membershipId: owner, amountMinor: formulaRead.totalMinor }] } : null;
    if (custom)
      return sharesValid && !totalRead.error && difference === 0n
        ? { totalMinor: sharesSum.toString(), shares: shareReads.map((s) => ({ membershipId: s.id, amountMinor: s.minor ?? '0' })) }
        : null;
    if (!formulaRead) return null;
    try {
      const result = computeShares({
        mode,
        total: BigInt(formulaRead.totalMinor),
        payerMembershipId: payer ?? undefined,
        members: detail.members.map((m) => ({ membershipId: m.membershipId, order: m.order })),
        incomes: countedIncomes(detail),
      });
      return {
        totalMinor: result.total.toString(),
        shares: Object.entries(result.shares).map(([membershipId, v]) => ({ membershipId, amountMinor: v.toString() })),
      };
    } catch {
      return null;
    }
  })();
  const subBalance = isEnvelope ? subItemsBalance(subItems, computed?.totalMinor ?? null, currency) : 0n;
  const subItemsOk = !isEnvelope || (subItems.every((s) => s.label.trim().length > 0 && !readAmount(s.amount, currency).error) && (subBalance === null || subBalance >= 0n));
  const labelOk = label.trim().length > 0 && [...label.trim()].length <= 60;
  const valid = labelOk && computed !== null && subItemsOk;

  const draft: LineDraft | null = computed ? { id: line?.id, group, kind, shares: computed.shares } : null;
  const preview = draft ? liveSummary(detail, { line: draft }) : detail.summary;
  const draftKey = JSON.stringify(draft);
  useEffect(() => setDraft(JSON.parse(draftKey) as LineDraft | null), [draftKey, setDraft]);
  useEffect(() => () => setDraft(null), [setDraft]);

  const formulaKey = (f: { kind: string; baseMinor: string; factor: number } | null | undefined) => (f ? `${f.kind}:${f.baseMinor}:${f.factor}` : '');
  const amountsChanged = (): boolean => {
    if (!line || !computed) return true;
    if (group !== line.group) return true;
    if (!personal && (mode !== line.splitMode || (mode === 'one_payer' && payer !== line.payerMembershipId))) return true;
    if (!custom && formulaKey(formulaRead?.formula) !== formulaKey(line.formula)) return true;
    if (computed.totalMinor !== line.totalMinor) return true;
    const before = Object.fromEntries(line.shares.map((s) => [s.membershipId, s.amountMinor]));
    return custom && computed.shares.some((s) => (before[s.membershipId] ?? '0') !== s.amountMinor);
  };

  const amountBody = () =>
    custom
      ? {
          entry: 'shares' as const,
          shares: shareReads.map((s) => ({ membershipId: s.id, amountMinor: s.minor ?? '0' })),
          ...(totalRead.minor !== null ? { totalMinor: totalRead.minor } : {}),
        }
      : formulaRead!.formula
        ? { entry: 'total' as const, formula: formulaRead!.formula }
        : { entry: 'total' as const, totalMinor: formulaRead!.totalMinor };
  const splitBody = () => (personal ? {} : { split: { mode, ...(mode === 'one_payer' && payer ? { payerMembershipId: payer } : {}) } });
  const subItemsBody = () =>
    isEnvelope
      ? subItems.map((s) => {
          const amount = readAmount(s.amount, currency).minor;
          return { label: s.label.trim(), ...(amount !== null ? { amountMinor: amount } : {}) };
        })
      : [];

  const save = useMonthMutation(budgetId, monthStart, (vars: { version?: number; scope?: Scope }) => {
    const common = { label: label.trim(), kind, categoryId, isEnvelope, subItems: subItemsBody(), ...(personal && !other ? { isPrivate } : {}) };
    if (!line) return planningApi.createLine(budgetId, monthStart, { ...common, group, ...(personal ? { ownerMembershipId: owner! } : {}), ...splitBody(), amount: amountBody() });
    return planningApi.updateLine(budgetId, monthStart, line.id, {
      ...common,
      expectedVersion: vars.version ?? line.version,
      ...(group !== line.group ? { group, ...(personal ? { ownerMembershipId: owner! } : {}) } : {}),
      ...(amountsChanged() ? { amount: amountBody(), ...splitBody() } : {}),
      ...(vars.scope ? { scope: vars.scope } : {}),
    });
  });
  const remove = useMonthMutation(budgetId, monthStart, () => planningApi.deleteLine(budgetId, monthStart, line!.id, line!.version));
  const busy = save.isPending || remove.isPending;

  const done = (message?: string) => {
    release();
    if (message) toast(message);
    close();
  };

  /** Deleted, or made private by its owner: what it held leaves this screen (spec 008 R4). */
  const gone = async (e: unknown) => {
    if (!line || !(e instanceof ApiError) || e.code !== 'NOT_FOUND') return false;
    await client.invalidateQueries({ queryKey: planningKeys.month(budgetId, monthStart) });
    done();
    void dialogs.message({ title: t('planning.line.gone') });
    return true;
  };

  const send = async (vars: { version?: number; scope?: Scope }): Promise<void> => {
    try {
      await save.mutateAsync(vars);
      done(t('web.saved'));
    } catch (e) {
      if (await gone(e)) return;
      const current = staleCurrent<LineView>(e);
      if (!current) return setError(e);
      const choice = await askConflict(dialogs, t, {
        theirs: `${current.label} — ${money(current.totalMinor)}`,
        mine: `${label.trim()} — ${money(computed?.totalMinor ?? '0')}`,
      });
      if (choice === 'mine') return send({ ...vars, version: current.version });
      await client.invalidateQueries({ queryKey: planningKeys.month(budgetId, monthStart) });
      done();
    }
  };
  const submit = async () => {
    if (!valid || busy) return;
    setError(null);
    let scope: Scope | undefined;
    if (line && line.group === group && amountsChanged() && needsScope(line.group, ['totalMinor'])) {
      const choice = await askScope(dialogs, t);
      if (!choice) return;
      scope = choice;
    }
    await send({ scope });
  };

  const confirmDelete = async () => {
    // What it put in a jar leaves with it: said before, not after (spec 006 US5).
    const goals = line!.kind === 'savings' ? await client.fetchQuery(goalsQuery(budgetId)).catch(() => null) : null;
    const goalId = goals?.lines.find((l) => l.seriesId === line!.seriesId)?.goalId;
    const goal = goals?.goals.find((g) => g.id === goalId)?.name;
    const confirmed = await dialogs.confirm({
      title: t('planning.line.deleteConfirmTitle', { label: line!.label }),
      body: [t('planning.line.deleteConfirmBody'), other ? t('planning.concerns', { name: other }) : null, goal ? t('goals.lineDeleted', { goal }) : null].filter(Boolean).join('\n\n'),
      confirm: t('planning.line.delete'),
      cancel: t('planning.line.cancel'),
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    try {
      await remove.mutateAsync(undefined);
      done();
    } catch (e) {
      if (!(await gone(e))) setError(e);
    }
  };

  const categoryName = (c: Category) => c.name ?? (c.systemKey ? t(`planning.categories.${c.systemKey}`) : '');
  return (
    <ResponsivePanel
      open
      onClose={close}
      title={t(line ? 'planning.line.editTitle' : 'planning.line.newTitle')}
      desktop="beside"
      initialFocus={() => (line ? null : document.querySelector<HTMLElement>('[data-line-label]'))}>
      <form noValidate onSubmit={onSubmit(() => void submit())} className="flex flex-col gap-4">
        <OfflineBanner />
        <TextField label={t('planning.line.label')} value={label} onChangeText={setLabel} maxLength={60} autoComplete="off" data-line-label />
        <Choices showLabel label={t('planning.line.group')} value={group} onChange={setGroup} options={GROUPS.map((g) => ({ value: g, label: t(`planning.groups.${g}`) }))} />
        {choosesOwner ? (
          <Choices showLabel label={t('planning.line.owner')} value={owner} onChange={setOwner} options={people.map((m) => ({ value: m.membershipId, label: name(m.membershipId) }))} />
        ) : other ? (
          <Text type="smallBold">{t('planning.forPerson', { name: other })}</Text>
        ) : null}
        <Choices showLabel label={t('planning.line.kind')} value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: t(`planning.kinds.${k}`) }))} />

        {!personal ? (
          <SplitPicker
            detail={detail}
            mode={mode}
            payer={payer}
            onChange={(m, p) => {
              setMode(m);
              setPayer(p);
            }}
          />
        ) : null}

        {custom ? (
          <>
            {detail.members.map((m) => (
              <AmountField
                key={m.membershipId}
                label={t('planning.line.share', { name: name(m.membershipId), currency })}
                currency={currency}
                value={shares[m.membershipId] ?? ''}
                onChange={(text) => setShares((s) => ({ ...s, [m.membershipId]: text }))}
              />
            ))}
            <AmountField label={t('planning.line.totalOptional', { currency })} currency={currency} value={total} onChange={setTotal} />
            <Text as="p" aria-live="polite" type="smallBold" className="empty:hidden">
              {!sharesValid
                ? null
                : difference > 0n
                  ? t('planning.line.missing', { amount: money(difference.toString()) })
                  : difference < 0n
                    ? t('planning.line.excess', { amount: money((-difference).toString()) })
                    : t('planning.line.computedTotal', { amount: money(sharesSum.toString()) })}
            </Text>
          </>
        ) : (
          <>
            <FormulaInput label={t('planning.line.total', { currency })} currency={currency} value={amountInput} onChange={setAmountInput} />
            <Text as="p" aria-live="polite" type="small" color="muted" className="empty:hidden">
              {!personal && computed ? computed.shares.map((s) => `${name(s.membershipId)} ${money(s.amountMinor)}`).join(' · ') : null}
            </Text>
          </>
        )}

        {personal && !other ? <SwitchRow label={t('planning.privacy.label')} hint={t('planning.privacy.hint')} checked={isPrivate} onChange={setIsPrivate} /> : null}

        {categories.data ? (
          <Choices
            showLabel
            label={t('planning.lineCategory')}
            value={categoryId ?? ''}
            onChange={(id) => setCategoryId(id || null)}
            options={[{ value: '', label: t('planning.categoriesScreen.none') }, ...categories.data.categories.map((c) => ({ value: c.id as string, label: categoryName(c) }))]}
          />
        ) : null}

        <SwitchRow label={t('planning.envelope.label')} hint={t('planning.envelope.hint')} checked={isEnvelope} onChange={setIsEnvelope} />
        {isEnvelope ? <SubItemsEditor items={subItems} onChange={setSubItems} totalMinor={computed?.totalMinor ?? null} currency={currency} /> : null}

        {/* On a desktop, always in sight while typing. */}
        <div className="flex flex-col gap-3 bg-background desktop:sticky desktop:-bottom-6 desktop:-mx-6 desktop:px-6 desktop:py-3">
          <Card role="group" aria-label={t('planning.line.liveTitle')} className="gap-1">
            <Text type="smallBold">{t('planning.line.liveTitle')}</Text>
            <div className="flex flex-col">
              {preview.members.map((s) => (
                <div key={s.membershipId} className="flex min-h-7 items-center gap-2">
                  <Text type="small" className="min-w-0 flex-1 truncate">
                    {name(s.membershipId)}
                  </Text>
                  {s.overrun ? <OverrunBadge /> : null}
                  <Amount minor={s.whatsLeftMinor} currency={currency} type="smallBold" />
                </div>
              ))}
            </div>
          </Card>
          <ErrorBanner message={error ? errorMessage(t, error) : null} />
          <Button type="submit" label={t('planning.line.save')} disabled={!valid || busy} loading={save.isPending} />
        </div>
        {line ? <Button label={t('planning.line.delete')} variant="danger" disabled={busy} loading={remove.isPending} onClick={() => void confirmDelete()} /> : null}
      </form>
    </ResponsivePanel>
  );
}
