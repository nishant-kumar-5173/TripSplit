-- Supports chronological trip snapshots and member totals on the dashboard.
create index if not exists expenses_trip_chronological_idx
  on public.expenses (trip_id, expense_at desc, id);
create index if not exists expense_splits_trip_member_idx
  on public.expense_splits (trip_id, member_id) include (amount_minor);
