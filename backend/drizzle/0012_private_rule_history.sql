-- Spec 008 R5: history entries of recurring expenses on private lines were readable by everyone.
-- Data only. The series is the rule's, or the ones the entry recorded; private in its latest month.
WITH latest AS (
  SELECT DISTINCT ON (bl.budget_id, bl.series_id) bl.budget_id, bl.series_id, bl.is_private, bl.owner_membership_id
    FROM budget_line bl JOIN budget_month bm ON bm.id = bl.month_id
   ORDER BY bl.budget_id, bl.series_id, bm.period_start DESC
), touched AS (
  SELECT mc.id, r.series_id::text AS series_id
    FROM month_change mc JOIN recurring_txn_rule r ON r.id = mc.entity_id
   WHERE mc.entity = 'recurring_rule' AND r.series_id IS NOT NULL
  UNION
  SELECT mc.id, s.series_id
    FROM month_change mc
    JOIN month_change other ON other.entity = 'recurring_rule' AND other.entity_id = mc.entity_id
    CROSS JOIN LATERAL jsonb_array_elements(other.changes) c
    CROSS JOIN LATERAL (VALUES (c->>'old'), (c->>'new')) s(series_id)
   WHERE mc.entity = 'recurring_rule' AND c->>'field' = 'seriesId' AND s.series_id IS NOT NULL
)
UPDATE month_change mc
   SET is_private = true, owner_membership_id = l.owner_membership_id
  FROM touched t, latest l, budget_month bm
 WHERE t.id = mc.id AND bm.id = mc.month_id AND l.budget_id = bm.budget_id
   AND l.series_id::text = t.series_id AND l.is_private AND NOT mc.is_private;
