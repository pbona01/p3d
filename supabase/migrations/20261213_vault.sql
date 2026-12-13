-- Run once in the Supabase SQL editor. The browser uses only the publishable key.
create extension if not exists pgcrypto;

create table if not exists public.vault_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.vault_boxes (
  id uuid primary key default gen_random_uuid(),
  claim_token uuid not null unique default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  name text not null default 'My Vault',
  capacity bigint not null default 1500000 check (capacity > 0),
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create table if not exists public.vault_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  icon text not null default '✦',
  target bigint not null check (target > 0),
  due text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.vault_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  box_id uuid not null references public.vault_boxes(id),
  goal_id uuid references public.vault_goals(id),
  amount bigint not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists vault_boxes_owner_idx on public.vault_boxes(owner_id);
create index if not exists vault_goals_owner_idx on public.vault_goals(owner_id);
create index if not exists vault_entries_owner_date_idx on public.vault_entries(owner_id, created_at desc);

alter table public.vault_admins enable row level security;
alter table public.vault_boxes enable row level security;
alter table public.vault_goals enable row level security;
alter table public.vault_entries enable row level security;

create policy "admins see own role" on public.vault_admins for select to authenticated using (user_id = auth.uid());
create policy "owners see boxes" on public.vault_boxes for select to authenticated using (owner_id = auth.uid());
create policy "owners rename boxes" on public.vault_boxes for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke update on public.vault_boxes from anon, authenticated;
grant update(name) on public.vault_boxes to authenticated;
create policy "owners see goals" on public.vault_goals for select to authenticated using (owner_id = auth.uid());
create policy "owners create goals" on public.vault_goals for insert to authenticated with check (owner_id = auth.uid());
create policy "owners see entries" on public.vault_entries for select to authenticated using (owner_id = auth.uid());
create policy "owners create entries" on public.vault_entries for insert to authenticated with check (
  owner_id = auth.uid() and
  exists (select 1 from public.vault_boxes where id = box_id and owner_id = auth.uid()) and
  (goal_id is null or exists (select 1 from public.vault_goals where id = goal_id and owner_id = auth.uid()))
);

create or replace function public.claim_vault_box(p_token uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_box uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.vault_boxes set owner_id = auth.uid(), claimed_at = now(), name = left(coalesce(nullif(trim(p_name), ''), 'My Vault'), 100)
    where claim_token = p_token and owner_id is null returning id into v_box;
  if v_box is null then raise exception 'Box code is invalid or already claimed'; end if;
  return v_box;
end; $$;
revoke all on function public.claim_vault_box(uuid, text) from public, anon;
grant execute on function public.claim_vault_box(uuid, text) to authenticated;

create or replace function public.create_vault_box(p_capacity bigint default 1500000)
returns table(box_id uuid, claim_token uuid) language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.vault_admins where user_id = auth.uid()) then
    raise exception 'Admin access required';
  end if;
  if p_capacity <= 0 then raise exception 'Capacity must be positive'; end if;
  return query insert into public.vault_boxes as b(capacity) values(p_capacity) returning b.id, b.claim_token;
end; $$;
revoke all on function public.create_vault_box(bigint) from public, anon;
grant execute on function public.create_vault_box(bigint) to authenticated;

create or replace function public.list_unclaimed_vault_boxes()
returns table(box_id uuid, claim_token uuid, capacity bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.vault_admins where user_id = auth.uid()) then
    raise exception 'Admin access required';
  end if;
  return query select b.id, b.claim_token, b.capacity, b.created_at
    from public.vault_boxes b where b.owner_id is null order by b.created_at desc;
end; $$;
revoke all on function public.list_unclaimed_vault_boxes() from public, anon;
grant execute on function public.list_unclaimed_vault_boxes() to authenticated;
