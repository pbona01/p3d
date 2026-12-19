-- Apply after 20261215_vault_integrity.sql. Inventory changes are additive.
alter table public.vault_boxes add column if not exists is_active boolean not null default true;
create index if not exists vault_boxes_admin_inventory_idx on public.vault_boxes(created_at desc);

create or replace function public.claim_vault_box(p_token uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_box uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.vault_boxes set owner_id = auth.uid(), claimed_at = now(),
    name = left(coalesce(nullif(trim(p_name), ''), 'My Vault'), 100)
    where claim_token = p_token and owner_id is null and is_active = true
    returning id into v_box;
  if v_box is null then raise exception 'Box code is invalid, disabled, or already claimed'; end if;
  return v_box;
end; $$;
revoke all on function public.claim_vault_box(uuid, text) from public, anon;
grant execute on function public.claim_vault_box(uuid, text) to authenticated;

create or replace function public.create_vault_boxes(p_count integer, p_capacity bigint)
returns table(box_id uuid, claim_token uuid)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists
    (select 1 from public.vault_admins where user_id = auth.uid()) then
    raise exception 'Admin access required';
  end if;
  if p_count is null or p_count < 1 or p_count > 20 then
    raise exception 'Create between 1 and 20 boxes at a time';
  end if;
  if p_capacity is null or p_capacity < 1 or p_capacity > 1000000000000 then
    raise exception 'Invalid capacity';
  end if;
  return query insert into public.vault_boxes as b(capacity)
    select p_capacity from generate_series(1, p_count)
    returning b.id, b.claim_token;
end; $$;
revoke all on function public.create_vault_boxes(integer, bigint) from public, anon;
grant execute on function public.create_vault_boxes(integer, bigint) to authenticated;

create or replace function public.vault_admin_inventory(p_status text default 'all', p_limit integer default 50, p_offset integer default 0)
returns table(box_id uuid, claim_token uuid, capacity bigint, created_at timestamptz,
  claimed_at timestamptz, owner_id uuid, is_active boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists
    (select 1 from public.vault_admins where user_id = auth.uid()) then
    raise exception 'Admin access required';
  end if;
  if p_status not in ('all', 'unclaimed', 'claimed', 'disabled') then
    raise exception 'Invalid status';
  end if;
  return query select b.id, case when b.owner_id is null and b.is_active then b.claim_token else null end,
    b.capacity, b.created_at, b.claimed_at, b.owner_id, b.is_active
    from public.vault_boxes b
    where p_status = 'all'
      or (p_status = 'unclaimed' and b.owner_id is null and b.is_active)
      or (p_status = 'claimed' and b.owner_id is not null)
      or (p_status = 'disabled' and not b.is_active)
    order by b.created_at desc, b.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end; $$;
revoke all on function public.vault_admin_inventory(text, integer, integer) from public, anon;
grant execute on function public.vault_admin_inventory(text, integer, integer) to authenticated;

create or replace function public.vault_admin_stats()
returns table(total bigint, unclaimed bigint, claimed bigint, disabled bigint)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists
    (select 1 from public.vault_admins where user_id = auth.uid()) then
    raise exception 'Admin access required';
  end if;
  return query select count(*)::bigint,
    count(*) filter (where b.owner_id is null and b.is_active)::bigint,
    count(*) filter (where b.owner_id is not null)::bigint,
    count(*) filter (where not b.is_active)::bigint
    from public.vault_boxes b;
end; $$;
revoke all on function public.vault_admin_stats() from public, anon;
grant execute on function public.vault_admin_stats() to authenticated;

create or replace function public.disable_unclaimed_vault_box(p_box_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists
    (select 1 from public.vault_admins where user_id = auth.uid()) then
    raise exception 'Admin access required';
  end if;
  update public.vault_boxes set is_active = false
    where id = p_box_id and owner_id is null and is_active = true;
  return found;
end; $$;
revoke all on function public.disable_unclaimed_vault_box(uuid) from public, anon;
grant execute on function public.disable_unclaimed_vault_box(uuid) to authenticated;
