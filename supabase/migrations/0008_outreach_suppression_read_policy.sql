-- Keep direct database reads aligned with the operator permission map.
drop policy if exists outreach_suppressions_read on public.outreach_suppressions;
create policy outreach_suppressions_read on public.outreach_suppressions
  for select to authenticated
  using ((select public.outreach_operator_role()) in ('reviewer', 'operations_manager', 'super_admin'));
