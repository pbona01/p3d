-- Additive upgrade. Apply after 20261213_vault.sql, even if that file ran earlier.
alter table public.vault_entries
  add column if not exists request_id uuid not null default gen_random_uuid();
create unique index if not exists vault_entries_request_idx
  on public.vault_entries(request_id);
revoke update on public.vault_boxes from public, anon, authenticated;
grant update(name) on public.vault_boxes to authenticated;
-- NOT VALID preserves pre-existing rows while enforcing these limits on new writes.
alter table public.vault_boxes add constraint vault_box_name_valid
  check (length(btrim(name)) between 1 and 100) not valid;
alter table public.vault_entries add constraint vault_entry_note_length
  check (char_length(note) <= 500) not valid;

-- An admin can reprint recent unclaimed QR labels without loading the full inventory.
create or replace function public.list_unclaimed_vault_boxes()
returns table(box_id uuid, claim_token uuid, capacity bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists
    (select 1 from public.vault_admins where user_id = auth.uid()) then
    raise exception 'Admin access required';
  end if;
  return query select b.id, b.claim_token, b.capacity, b.created_at
    from public.vault_boxes b where b.owner_id is null
    order by b.created_at desc limit 200;
end; $$;
revoke all on function public.list_unclaimed_vault_boxes() from public, anon;
grant execute on function public.list_unclaimed_vault_boxes() to authenticated;

-- Invoker rights and RLS ensure each result contains only the caller's entries.
create or replace function public.vault_totals()
returns table(kind text, item_id uuid, total bigint)
language sql stable security invoker set search_path = '' as $$
  select 'all'::text, null::uuid, coalesce(sum(e.amount), 0)::bigint
    from public.vault_entries e where e.owner_id = auth.uid()
  union all
  select 'box'::text, e.box_id, sum(e.amount)::bigint
    from public.vault_entries e where e.owner_id = auth.uid() group by e.box_id
  union all
  select 'goal'::text, e.goal_id, sum(e.amount)::bigint
    from public.vault_entries e where e.owner_id = auth.uid()
      and e.goal_id is not null group by e.goal_id;
$$;
revoke all on function public.vault_totals() from public, anon;
grant execute on function public.vault_totals() to authenticated;
