-- ============================================================
-- ZOLO BOUTIK — Schéma Multi-Boutiques & Synchronisation Temps Réel
-- Copie-colle tout ce fichier dans Supabase -> SQL Editor -> Run
-- ============================================================

create extension if not exists pgcrypto;

-- 1. Boutiques (chaque magasin a son propre espace isolé)
-- currency supporte 'HTG' (Gourdes) et '$HT' (Dollars haïtiens, 1 $HT = 5 HTG)
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  currency text not null default 'HTG',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 2. Membres d'une boutique (vendeuses + patron, sans mode strict)
create table if not exists public.shop_members (
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);

-- 3. Catalogue & Stock par boutique
create table if not exists public.shop_products (
  id text not null,
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  aliases text[] not null default '{}',
  category text not null default 'autres',
  price numeric not null default 0,
  opening_stock integer,
  restocked_today integer not null default 0,
  low_stock_threshold integer not null default 5,
  created_at timestamptz not null default now(),
  primary key (shop_id, id)
);

-- 4. Ventes de la journée en cours (avec qui a vendu)
create table if not exists public.shop_sales (
  id text not null,
  shop_id uuid not null references public.shops(id) on delete cascade,
  date_key text not null,
  product_id text,
  product_name text not null,
  category text not null default 'autres',
  unit_price numeric not null default 0,
  quantity integer not null default 1,
  sold_by text not null default '',
  source text not null default 'tap',
  created_at timestamptz not null default now(),
  primary key (shop_id, id)
);

-- 5. État de caisse du jour (fond de caisse, billets, dépenses, pointage, note)
create table if not exists public.shop_cash_days (
  shop_id uuid not null references public.shops(id) on delete cascade,
  date_key text not null,
  opening_cash numeric not null default 0,
  counted_cash numeric,
  bill_counts jsonb not null default '{}'::jsonb,
  expenses jsonb not null default '[]'::jsonb,
  checked_summary_keys text[] not null default '{}',
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (shop_id, date_key)
);

-- 6. Historique des journées clôturées
create table if not exists public.shop_closed_days (
  id text not null,
  shop_id uuid not null references public.shops(id) on delete cascade,
  date_key text not null,
  closed_at timestamptz not null default now(),
  closed_by text not null default '',
  record jsonb not null,
  primary key (shop_id, id)
);

-- Index utiles
create index if not exists idx_shop_members_user on public.shop_members(user_id);
create index if not exists idx_shop_sales_shop_date on public.shop_sales(shop_id, date_key);
create index if not exists idx_shop_closed_shop_date on public.shop_closed_days(shop_id, closed_at desc);

-- ============================================================
-- Sécurité : isolation stricte entre différentes boutiques (RLS)
-- Tous les membres d'une MÊME boutique ont accès complet (collaboratif)
-- ============================================================

create or replace function public.is_shop_member(target_shop_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.shop_members
    where shop_id = target_shop_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_shop_admin(target_shop_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.shop_members
    where shop_id = target_shop_id
      and user_id = auth.uid()
      and role in ('owner', 'admin')
  )
  or exists (
    select 1
    from public.shops
    where id = target_shop_id
      and created_by = auth.uid()
  );
$$;

alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.shop_products enable row level security;
alter table public.shop_sales enable row level security;
alter table public.shop_cash_days enable row level security;
alter table public.shop_closed_days enable row level security;

-- Policies : shops
drop policy if exists "members_select_shops" on public.shops;
create policy "members_select_shops" on public.shops
  for select using (public.is_shop_member(id));

drop policy if exists "members_update_shops" on public.shops;
create policy "members_update_shops" on public.shops
  for update using (public.is_shop_member(id));

-- Policies : shop_members
drop policy if exists "members_select_members" on public.shop_members;
create policy "members_select_members" on public.shop_members
  for select using (public.is_shop_member(shop_id));

drop policy if exists "members_update_self" on public.shop_members;
create policy "members_update_self" on public.shop_members
  for update using (user_id = auth.uid());

drop policy if exists "admins_update_members" on public.shop_members;
create policy "admins_update_members" on public.shop_members
  for update using (public.is_shop_admin(shop_id));

drop policy if exists "members_delete_self" on public.shop_members;
create policy "members_delete_self" on public.shop_members
  for delete using (user_id = auth.uid());

drop policy if exists "admins_delete_members" on public.shop_members;
create policy "admins_delete_members" on public.shop_members
  for delete using (
    public.is_shop_admin(shop_id)
    and user_id <> auth.uid()
  );

-- Policies : shop_products
drop policy if exists "members_all_products" on public.shop_products;
create policy "members_all_products" on public.shop_products
  for all
  using (public.is_shop_member(shop_id))
  with check (public.is_shop_member(shop_id));

-- Policies : shop_sales
drop policy if exists "members_all_sales" on public.shop_sales;
create policy "members_all_sales" on public.shop_sales
  for all
  using (public.is_shop_member(shop_id))
  with check (public.is_shop_member(shop_id));

-- Policies : shop_cash_days
drop policy if exists "members_all_cash_days" on public.shop_cash_days;
create policy "members_all_cash_days" on public.shop_cash_days
  for all
  using (public.is_shop_member(shop_id))
  with check (public.is_shop_member(shop_id));

-- Policies : shop_closed_days
drop policy if exists "members_all_closed_days" on public.shop_closed_days;
create policy "members_all_closed_days" on public.shop_closed_days
  for all
  using (public.is_shop_member(shop_id))
  with check (public.is_shop_member(shop_id));

-- ============================================================
-- Fonctions RPC : Créer une boutique / Rejoindre par Code Boutique
-- ============================================================

create or replace function public.create_shop(
  p_name text,
  p_display_name text
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text;
  v_shop public.shops;
  v_attempt int := 0;
begin
  if v_user_id is null then
    raise exception 'Authentification requise';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := 'ZOLO-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
    exit when not exists (select 1 from public.shops where invite_code = v_code);
    if v_attempt > 20 then
      raise exception 'Impossible de générer un code unique';
    end if;
  end loop;

  insert into public.shops (name, invite_code, created_by)
  values (trim(p_name), v_code, v_user_id)
  returning * into v_shop;

  insert into public.shop_members (shop_id, user_id, display_name, role)
  values (v_shop.id, v_user_id, coalesce(nullif(trim(p_display_name), ''), 'Membre'), 'owner');

  return v_shop;
end;
$$;

create or replace function public.join_shop_by_code(
  p_invite_code text,
  p_display_name text
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop public.shops;
begin
  if v_user_id is null then
    raise exception 'Authentification requise';
  end if;

  select * into v_shop
  from public.shops
  where upper(trim(invite_code)) = upper(trim(p_invite_code))
  limit 1;

  if v_shop.id is null then
    raise exception 'Code boutique introuvable. Vérifie le code (ex: ZOLO-4829).';
  end if;

  insert into public.shop_members (shop_id, user_id, display_name, role)
  values (v_shop.id, v_user_id, coalesce(nullif(trim(p_display_name), ''), 'Membre'), 'member')
  on conflict (shop_id, user_id)
  do update set display_name = excluded.display_name;

  return v_shop;
end;
$$;

create or replace function public.regenerate_shop_invite_code(
  p_shop_id uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text;
  v_attempt int := 0;
begin
  if v_user_id is null then
    raise exception 'Authentification requise';
  end if;

  if not public.is_shop_admin(p_shop_id) then
    raise exception 'Action réservée au patron / admin de la boutique';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := 'ZOLO-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
    exit when not exists (select 1 from public.shops where invite_code = v_code);
    if v_attempt > 20 then
      raise exception 'Impossible de générer un code unique';
    end if;
  end loop;

  update public.shops
  set invite_code = v_code
  where id = p_shop_id;

  return v_code;
end;
$$;

-- ============================================================
-- Activer Supabase Realtime sur les tables de la boutique
-- ============================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'shop_products'
  ) then
    alter publication supabase_realtime add table public.shop_products;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'shop_sales'
  ) then
    alter publication supabase_realtime add table public.shop_sales;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'shop_cash_days'
  ) then
    alter publication supabase_realtime add table public.shop_cash_days;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'shop_closed_days'
  ) then
    alter publication supabase_realtime add table public.shop_closed_days;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'shop_members'
  ) then
    alter publication supabase_realtime add table public.shop_members;
  end if;
end $$;
