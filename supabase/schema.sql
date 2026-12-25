-- ============================================================
-- ZOLO BOUTIK — Schéma Multi-Boutiques & Synchronisation Temps Réel
-- Copie-colle tout ce fichier dans Supabase -> SQL Editor -> Run
-- ============================================================

create extension if not exists pgcrypto;

-- 1. Boutiques (chaque magasin a son propre espace isolé)
-- currency supporte '$HT' (Dollars haïtiens, par défaut) et 'HTG' (Gourdes), 1 $HT = 5 HTG
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  currency text not null default '$HT',
  plan text not null default 'free',
  status text not null default 'active',
  admin_note text not null default '',
  subscription_status text not null default 'trial',
  current_plan_id text,
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '7 days'),
  subscription_starts_at timestamptz,
  subscription_expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.shops add column if not exists plan text not null default 'free';
alter table public.shops add column if not exists status text not null default 'active';
alter table public.shops add column if not exists admin_note text not null default '';
alter table public.shops add column if not exists phone text not null default '';
alter table public.shops add column if not exists address text not null default '';
alter table public.shops add column if not exists shop_type text not null default 'Boutique / Mini-market';
alter table public.shops add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.shops add column if not exists subscription_status text not null default 'trial';
alter table public.shops add column if not exists current_plan_id text;
alter table public.shops add column if not exists trial_started_at timestamptz not null default now();
alter table public.shops add column if not exists trial_ends_at timestamptz not null default (now() + interval '7 days');
alter table public.shops add column if not exists subscription_starts_at timestamptz;
alter table public.shops add column if not exists subscription_expires_at timestamptz;

-- 1c. Formules d'abonnement (tarifs configurables depuis l'admin SaaS)
create table if not exists public.subscription_plans (
  id text primary key,
  name text not null,
  price_htg numeric not null,
  duration_days integer not null,
  is_active boolean not null default true,
  sort_order integer not null default 1,
  updated_at timestamptz not null default now()
);

insert into public.subscription_plans (id, name, price_htg, duration_days, sort_order)
values
  ('monthly', 'Abonnement mensuel', 800, 30, 1),
  ('quarterly', 'Abonnement trimestriel', 2100, 90, 2),
  ('annual', 'Abonnement annuel', 7500, 365, 3)
on conflict (id) do nothing;

-- 1d. Transactions de paiement (Bazik / MonCash uniquement)
create table if not exists public.payment_transactions (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  plan_id text not null references public.subscription_plans(id),
  payment_method text not null default 'moncash', -- 'moncash'
  amount_htg numeric not null,
  gateway text not null default 'bazik',
  gateway_reference text unique,
  status text not null default 'pending', -- 'pending' | 'completed' | 'failed' | 'cancelled'
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

create index if not exists idx_payment_tx_shop on public.payment_transactions(shop_id, created_at desc);
create index if not exists idx_payment_tx_status on public.payment_transactions(status);

-- 1e. Historique / traçabilité des changements d'abonnement
create table if not exists public.subscription_audit_logs (
  id text primary key default ('sublog_' || replace(gen_random_uuid()::text, '-', '')),
  shop_id uuid not null references public.shops(id) on delete cascade,
  action text not null,
  actor_email text not null default '',
  old_status text,
  new_status text,
  old_expires_at timestamptz,
  new_expires_at timestamptz,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_sub_audit_shop on public.subscription_audit_logs(shop_id, created_at desc);

-- 1f. Notifications boutique (essai, rappels J-3, paiement, expiration)
create table if not exists public.shop_notifications (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  email_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_shop_notif_shop on public.shop_notifications(shop_id, created_at desc);

-- 1b. Super-Admins du SaaS (propriétaire de la plateforme Zolo Boutik)
create table if not exists public.saas_admins (
  email text primary key,
  note text not null default '',
  created_at timestamptz not null default now()
);

insert into public.saas_admins (email, note)
values ('wendyfontain4@gmail.com', 'Fondateur SaaS Zolo Boutik')
on conflict (email) do nothing;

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

create or replace function public.is_shop_owner(target_shop_id uuid)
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
      and role = 'owner'
  )
  or exists (
    select 1
    from public.shops
    where id = target_shop_id
      and created_by = auth.uid()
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

-- Vérifie côté serveur si la boutique a le droit d'écrire (essai actif ou abonnement payant actif)
create or replace function public.is_shop_writable(target_shop_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.shops s
    where s.id = target_shop_id
      and s.status = 'active'
      and (
        (s.subscription_status = 'active' and s.subscription_expires_at is not null and s.subscription_expires_at > now())
        or
        (s.subscription_status = 'trial' and s.trial_ends_at > now())
      )
  );
$$;

alter table public.shops enable row level security;
alter table public.saas_admins enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.subscription_audit_logs enable row level security;
alter table public.shop_notifications enable row level security;
alter table public.shop_members enable row level security;
alter table public.shop_products enable row level security;
alter table public.shop_sales enable row level security;
alter table public.shop_cash_days enable row level security;
alter table public.shop_closed_days enable row level security;

-- Policies : subscription_plans (lecture publique pour afficher les tarifs)
drop policy if exists "anyone_select_plans" on public.subscription_plans;
create policy "anyone_select_plans" on public.subscription_plans
  for select using (true);

-- Policies : payment_transactions & audit_logs & notifications
drop policy if exists "members_select_transactions" on public.payment_transactions;
create policy "members_select_transactions" on public.payment_transactions
  for select using (public.is_shop_member(shop_id));

drop policy if exists "members_select_audit_logs" on public.subscription_audit_logs;
create policy "members_select_audit_logs" on public.subscription_audit_logs
  for select using (public.is_shop_member(shop_id));

drop policy if exists "members_select_notifications" on public.shop_notifications;
create policy "members_select_notifications" on public.shop_notifications
  for select using (public.is_shop_member(shop_id));

drop policy if exists "members_update_notifications" on public.shop_notifications;
create policy "members_update_notifications" on public.shop_notifications
  for update using (public.is_shop_member(shop_id));

-- Policies : saas_admins (chacun ne peut vérifier que sa propre ligne)
drop policy if exists "saas_admins_select_self" on public.saas_admins;
create policy "saas_admins_select_self" on public.saas_admins
  for select using (
    lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- Policies : shops (membre OU créateur de la boutique)
drop policy if exists "members_select_shops" on public.shops;
create policy "members_select_shops" on public.shops
  for select using (public.is_shop_member(id) or created_by = auth.uid());

drop policy if exists "members_update_shops" on public.shops;
drop policy if exists "owner_update_shops" on public.shops;
create policy "owner_update_shops" on public.shops
  for update using (public.is_shop_owner(id) and public.is_shop_writable(id))
  with check (public.is_shop_owner(id) and public.is_shop_writable(id));

-- Policies : shop_members
drop policy if exists "members_select_members" on public.shop_members;
create policy "members_select_members" on public.shop_members
  for select using (public.is_shop_member(shop_id));

drop policy if exists "members_update_self" on public.shop_members;
create policy "members_update_self" on public.shop_members
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins_update_members" on public.shop_members;
create policy "admins_update_members" on public.shop_members
  for update using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

drop policy if exists "members_delete_self" on public.shop_members;
create policy "members_delete_self" on public.shop_members
  for delete using (user_id = auth.uid() and role <> 'owner');

drop policy if exists "admins_delete_members" on public.shop_members;
create policy "admins_delete_members" on public.shop_members
  for delete using (
    public.is_shop_owner(shop_id)
    and user_id <> auth.uid()
    and role <> 'owner'
  );

-- Trigger de protection stricte sur shop_members (empêche toute élévation de rôle côté client)
create or replace function public.guard_shop_members_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user = 'authenticated' then
    if TG_OP = 'UPDATE' then
      if NEW.shop_id <> OLD.shop_id or NEW.user_id <> OLD.user_id then
        raise exception 'Modification de boutique ou utilisateur interdite';
      end if;
      if NEW.role IS DISTINCT FROM OLD.role then
        if not public.is_shop_owner(OLD.shop_id) then
          raise exception 'Seul le propriétaire peut modifier le rôle d’un membre';
        end if;
        if OLD.role = 'owner' or NEW.role not in ('admin', 'member') then
          raise exception 'Modification du rôle propriétaire interdite';
        end if;
      end if;
      return NEW;
    elsif TG_OP = 'DELETE' then
      if OLD.role = 'owner' then
        raise exception 'Impossible de supprimer le propriétaire de la boutique';
      end if;
      if OLD.user_id <> auth.uid() and not public.is_shop_owner(OLD.shop_id) then
        raise exception 'Seul le propriétaire peut retirer un employé';
      end if;
      return OLD;
    end if;
  end if;
  return coalesce(NEW, OLD);
end;
$$;

drop trigger if exists trg_guard_shop_members on public.shop_members;
create trigger trg_guard_shop_members
  before update or delete on public.shop_members
  for each row execute function public.guard_shop_members_changes();

-- Policies : shop_products (lecture toujours autorisée, écriture bloquée si expiré)
drop policy if exists "members_all_products" on public.shop_products;
drop policy if exists "members_select_products" on public.shop_products;
create policy "members_select_products" on public.shop_products
  for select using (public.is_shop_member(shop_id));
drop policy if exists "members_write_products" on public.shop_products;
create policy "members_write_products" on public.shop_products
  for insert with check (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_update_products" on public.shop_products;
create policy "members_update_products" on public.shop_products
  for update using (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_delete_products" on public.shop_products;
create policy "members_delete_products" on public.shop_products
  for delete using (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));

-- Policies : shop_sales (lecture toujours autorisée, écriture bloquée si expiré)
drop policy if exists "members_all_sales" on public.shop_sales;
drop policy if exists "members_select_sales" on public.shop_sales;
create policy "members_select_sales" on public.shop_sales
  for select using (public.is_shop_member(shop_id));
drop policy if exists "members_write_sales" on public.shop_sales;
create policy "members_write_sales" on public.shop_sales
  for insert with check (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_update_sales" on public.shop_sales;
create policy "members_update_sales" on public.shop_sales
  for update using (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_delete_sales" on public.shop_sales;
create policy "members_delete_sales" on public.shop_sales
  for delete using (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));

-- Policies : shop_cash_days (lecture toujours autorisée, écriture bloquée si expiré)
drop policy if exists "members_all_cash_days" on public.shop_cash_days;
drop policy if exists "members_select_cash_days" on public.shop_cash_days;
create policy "members_select_cash_days" on public.shop_cash_days
  for select using (public.is_shop_member(shop_id));
drop policy if exists "members_write_cash_days" on public.shop_cash_days;
create policy "members_write_cash_days" on public.shop_cash_days
  for insert with check (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_update_cash_days" on public.shop_cash_days;
create policy "members_update_cash_days" on public.shop_cash_days
  for update using (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_delete_cash_days" on public.shop_cash_days;
create policy "members_delete_cash_days" on public.shop_cash_days
  for delete using (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));

-- Policies : shop_closed_days (lecture toujours autorisée, écriture bloquée si expiré)
drop policy if exists "members_all_closed_days" on public.shop_closed_days;
drop policy if exists "members_select_closed_days" on public.shop_closed_days;
create policy "members_select_closed_days" on public.shop_closed_days
  for select using (public.is_shop_member(shop_id));
drop policy if exists "members_write_closed_days" on public.shop_closed_days;
create policy "members_write_closed_days" on public.shop_closed_days
  for insert with check (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_update_closed_days" on public.shop_closed_days;
create policy "members_update_closed_days" on public.shop_closed_days
  for update using (public.is_shop_member(shop_id) and public.is_shop_writable(shop_id));
drop policy if exists "members_delete_closed_days" on public.shop_closed_days;
create policy "members_delete_closed_days" on public.shop_closed_days
  for delete using (public.is_shop_admin(shop_id) and public.is_shop_writable(shop_id));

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

  if exists (select 1 from public.shops where created_by = v_user_id)
     or exists (select 1 from public.shop_members where user_id = v_user_id) then
    raise exception 'Ce compte est déjà rattaché à une boutique. Un compte ne peut appartenir qu’à une seule boutique.';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := 'ZOLO-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
    exit when not exists (select 1 from public.shops where invite_code = v_code);
    if v_attempt > 20 then
      raise exception 'Impossible de générer un code unique';
    end if;
  end loop;

  insert into public.shops (
    name,
    invite_code,
    currency,
    created_by,
    subscription_status,
    trial_started_at,
    trial_ends_at
  )
  values (
    trim(p_name),
    v_code,
    '$HT',
    v_user_id,
    'trial',
    now(),
    now() + interval '7 days'
  )
  returning * into v_shop;

  insert into public.shop_members (shop_id, user_id, display_name, role)
  values (v_shop.id, v_user_id, coalesce(nullif(trim(p_display_name), ''), 'Membre'), 'owner');

  insert into public.shop_notifications (id, shop_id, type, title, message)
  values (
    'notif_' || v_shop.id::text || '_trial_start',
    v_shop.id,
    'trial_start',
    'Essai gratuit de 7 jours activé',
    'Bienvenue sur Zolo Boutik ! Profite de toutes les fonctionnalités gratuitement pendant 7 jours.'
  )
  on conflict (id) do nothing;

  insert into public.subscription_audit_logs (
    shop_id, action, actor_email, old_status, new_status, new_expires_at, reason
  )
  values (
    v_shop.id,
    'trial_started',
    coalesce(auth.jwt() ->> 'email', ''),
    null,
    'trial',
    v_shop.trial_ends_at,
    'Création de la boutique — essai gratuit 7 jours'
  );

  return v_shop;
end;
$$;

-- Récupère toutes les boutiques auxquelles l'utilisateur connecté est rattaché (propriétaire ou employé)
-- Le code d'invitation n'est retourné qu'au propriétaire de la boutique
create or replace function public.get_my_shops()
returns setof public.shops
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_shop public.shops;
begin
  for v_shop in
    select s.*
    from public.shops s
    where s.created_by = auth.uid()
       or exists (
         select 1
         from public.shop_members sm
         where sm.shop_id = s.id
           and sm.user_id = auth.uid()
       )
    order by s.created_at asc
  loop
    if not public.is_shop_owner(v_shop.id) then
      v_shop.invite_code := '';
    end if;
    return next v_shop;
  end loop;
  return;
end;
$$;

-- Synchronise automatiquement l'état d'expiration et génère les rappels J-3 / expiration
create or replace function public.sync_shop_subscription_state(p_shop_id uuid)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_target_end timestamptz;
begin
  if not public.is_shop_member(p_shop_id) then
    raise exception 'Accès refusé';
  end if;

  select * into v_shop from public.shops where id = p_shop_id;
  if v_shop.id is null then
    return v_shop;
  end if;

  -- 1. Passage automatique en expiré si la date est dépassée
  if v_shop.subscription_status = 'trial' and v_shop.trial_ends_at <= now() then
    update public.shops
    set subscription_status = 'expired'
    where id = p_shop_id
    returning * into v_shop;

    insert into public.shop_notifications (id, shop_id, type, title, message)
    values (
      'notif_' || p_shop_id::text || '_trial_expired_' || to_char(v_shop.trial_ends_at, 'YYYYMMDD'),
      p_shop_id,
      'trial_expired',
      'Période d’essai terminée',
      'Tes 7 jours d’essai gratuit sont terminés. Ton compte est en lecture seule : choisis un abonnement pour retrouver l’accès complet.'
    )
    on conflict (id) do nothing;

    insert into public.subscription_audit_logs (
      shop_id, action, old_status, new_status, old_expires_at, reason
    )
    values (
      p_shop_id, 'trial_expired', 'trial', 'expired', v_shop.trial_ends_at, 'Expiration automatique fin des 7 jours'
    );
  elsif v_shop.subscription_status = 'active'
    and (v_shop.subscription_expires_at is null or v_shop.subscription_expires_at <= now()) then
    update public.shops
    set subscription_status = 'expired'
    where id = p_shop_id
    returning * into v_shop;

    insert into public.shop_notifications (id, shop_id, type, title, message)
    values (
      'notif_' || p_shop_id::text || '_sub_expired_' || to_char(coalesce(v_shop.subscription_expires_at, now()), 'YYYYMMDD'),
      p_shop_id,
      'subscription_expired',
      'Abonnement expiré',
      'Ton abonnement est arrivé à échéance. Ton compte est en lecture seule jusqu’au renouvellement.'
    )
    on conflict (id) do nothing;

    insert into public.subscription_audit_logs (
      shop_id, action, old_status, new_status, old_expires_at, reason
    )
    values (
      p_shop_id, 'subscription_expired', 'active', 'expired', v_shop.subscription_expires_at, 'Expiration automatique'
    );
  end if;

  -- 2. Rappel 3 jours avant expiration (essai ou payant)
  if v_shop.subscription_status = 'trial' and v_shop.trial_ends_at > now() and v_shop.trial_ends_at <= now() + interval '3 days' then
    insert into public.shop_notifications (id, shop_id, type, title, message)
    values (
      'notif_' || p_shop_id::text || '_trial_3d_' || to_char(v_shop.trial_ends_at, 'YYYYMMDD'),
      p_shop_id,
      'trial_reminder_3d',
      'Ton essai gratuit se termine bientôt',
      'Il reste moins de 3 jours à ta période d’essai gratuite. Pense à activer un abonnement pour éviter le mode lecture seule.'
    )
    on conflict (id) do nothing;
  elsif v_shop.subscription_status = 'active' and v_shop.subscription_expires_at > now() and v_shop.subscription_expires_at <= now() + interval '3 days' then
    v_target_end := v_shop.subscription_expires_at;
    insert into public.shop_notifications (id, shop_id, type, title, message)
    values (
      'notif_' || p_shop_id::text || '_sub_3d_' || to_char(v_target_end, 'YYYYMMDD'),
      p_shop_id,
      'subscription_reminder_3d',
      'Abonnement bientôt expiré',
      'Ton abonnement expire dans moins de 3 jours. Renouvelle maintenant : les jours restants seront conservés !'
    )
    on conflict (id) do nothing;
  end if;

  return v_shop;
end;
$$;

-- Activation d'un abonnement après confirmation serveur d'un paiement (idempotent)
create or replace function public.activate_shop_subscription_from_payment(
  p_tx_id text,
  p_gateway_reference text,
  p_raw_payload jsonb default '{}'::jsonb
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.payment_transactions;
  v_plan public.subscription_plans;
  v_shop public.shops;
  v_base_date timestamptz;
  v_new_start timestamptz;
  v_new_end timestamptz;
  v_old_status text;
  v_old_exp timestamptz;
begin
  select * into v_tx from public.payment_transactions where id = p_tx_id for update;
  if v_tx.id is null then
    raise exception 'Transaction introuvable';
  end if;

  -- Idempotence : déjà validée -> ne jamais réactiver deux fois
  if v_tx.status = 'completed' then
    select * into v_shop from public.shops where id = v_tx.shop_id;
    return v_shop;
  end if;

  -- Sauvegarde automatique avant activation d'abonnement
  perform public.create_shop_backup(v_tx.shop_id, 'before_payment_activation');

  select * into v_plan from public.subscription_plans where id = v_tx.plan_id;
  select * into v_shop from public.shops where id = v_tx.shop_id for update;

  v_old_status := v_shop.subscription_status;
  v_old_exp := v_shop.subscription_expires_at;

  -- Si renouvellement avant expiration, on additionne à la date d'expiration existante
  if v_shop.subscription_status = 'active' and v_shop.subscription_expires_at is not null and v_shop.subscription_expires_at > now() then
    v_base_date := v_shop.subscription_expires_at;
    v_new_start := coalesce(v_shop.subscription_starts_at, now());
  else
    v_base_date := now();
    v_new_start := now();
  end if;

  v_new_end := v_base_date + make_interval(days => v_plan.duration_days);

  update public.payment_transactions
  set
    status = 'completed',
    gateway_reference = coalesce(nullif(p_gateway_reference, ''), gateway_reference),
    raw_payload = coalesce(p_raw_payload, raw_payload),
    verified_at = now()
  where id = p_tx_id;

  update public.shops
  set
    subscription_status = 'active',
    current_plan_id = v_plan.id,
    plan = case when v_plan.id = 'annual' then 'business' else 'pro' end,
    subscription_starts_at = v_new_start,
    subscription_expires_at = v_new_end
  where id = v_tx.shop_id
  returning * into v_shop;

  insert into public.subscription_audit_logs (
    shop_id, action, old_status, new_status, old_expires_at, new_expires_at, reason
  )
  values (
    v_tx.shop_id,
    'payment_confirmed',
    v_old_status,
    'active',
    v_old_exp,
    v_new_end,
    'Paiement ' || upper(v_tx.payment_method) || ' (' || v_plan.name || ' - ' || v_tx.amount_htg || ' HTG) réf: ' || coalesce(p_gateway_reference, p_tx_id)
  );

  insert into public.shop_notifications (id, shop_id, type, title, message)
  values (
    'notif_' || p_tx_id || '_paid',
    v_tx.shop_id,
    'payment_confirmed',
    'Abonnement activé !',
    'Paiement confirmé (' || v_tx.amount_htg || ' HTG via ' || upper(v_tx.payment_method) || '). Ton abonnement ' || v_plan.name || ' est actif jusqu’au ' || to_char(v_new_end, 'DD/MM/YYYY') || '.'
  )
  on conflict (id) do nothing;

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

  if exists (select 1 from public.shops where created_by = v_user_id)
     or exists (select 1 from public.shop_members where user_id = v_user_id) then
    raise exception 'Ce compte est déjà rattaché à une boutique. Un compte ne peut appartenir qu’à une seule boutique.';
  end if;

  select * into v_shop
  from public.shops
  where upper(trim(invite_code)) = upper(trim(p_invite_code))
  limit 1;

  if v_shop.id is null then
    raise exception 'Code boutique introuvable. Vérifie le code (ex: ZOLO-4829).';
  end if;

  if exists (select 1 from public.shops where created_by = v_user_id and id <> v_shop.id)
     or exists (select 1 from public.shop_members where user_id = v_user_id and shop_id <> v_shop.id) then
    raise exception 'Ce compte est déjà rattaché à une boutique. Un compte ne peut appartenir qu’à une seule boutique.';
  end if;

  insert into public.shop_members (shop_id, user_id, display_name, role)
  values (v_shop.id, v_user_id, coalesce(nullif(trim(p_display_name), ''), 'Membre'), 'member')
  on conflict (shop_id, user_id)
  do update set display_name = excluded.display_name;

  if not public.is_shop_owner(v_shop.id) then
    v_shop.invite_code := '';
  end if;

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

  if not public.is_shop_owner(p_shop_id) then
    raise exception 'Action réservée au propriétaire de la boutique';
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

-- ============================================================
-- SUPER-ADMIN SAAS (Propriétaire de Zolo Boutik)
-- ============================================================

create or replace function public.is_saas_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.saas_admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function public.saas_get_dashboard(p_today_key text default to_char(now(), 'YYYY-MM-DD'))
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_stats jsonb;
  v_shops jsonb;
  v_users jsonb;
  v_plans jsonb;
  v_transactions jsonb;
begin
  if not public.is_saas_admin() then
    raise exception 'Accès réservé au Super-Admin SaaS';
  end if;

  select jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'total_shops', (select count(*) from public.shops),
    'active_shops', (select count(*) from public.shops where status = 'active'),
    'suspended_shops', (select count(*) from public.shops where status = 'suspended'),
    'trial_shops', (select count(*) from public.shops where subscription_status = 'trial' and trial_ends_at > now() and status = 'active'),
    'paid_shops', (select count(*) from public.shops where subscription_status = 'active' and subscription_expires_at > now() and status = 'active'),
    'expired_shops', (select count(*) from public.shops where (subscription_status = 'expired' or (subscription_status = 'trial' and trial_ends_at <= now()) or (subscription_status = 'active' and (subscription_expires_at is null or subscription_expires_at <= now()))) and status = 'active'),
    'total_products', (select count(*) from public.shop_products),
    'sales_today_htg', coalesce((select sum(unit_price * quantity) from public.shop_sales where date_key = p_today_key), 0),
    'sales_today_count', (select count(*) from public.shop_sales where date_key = p_today_key),
    'total_closed_days', (select count(*) from public.shop_closed_days),
    'total_closed_revenue_htg', coalesce((select sum(coalesce((record ->> 'totalSales')::numeric, 0)) from public.shop_closed_days), 0),
    'monthly_revenue_htg', coalesce((select sum(amount_htg) from public.payment_transactions where status = 'completed' and verified_at >= date_trunc('month', now())), 0),
    'annual_revenue_htg', coalesce((select sum(amount_htg) from public.payment_transactions where status = 'completed' and verified_at >= date_trunc('year', now())), 0),
    'total_subscription_revenue_htg', coalesce((select sum(amount_htg) from public.payment_transactions where status = 'completed'), 0)
  ) into v_stats;

  select coalesce(jsonb_agg(row_data order by last_activity_at desc nulls last), '[]'::jsonb)
  into v_shops
  from (
    select
      s.id,
      s.name,
      s.invite_code,
      s.currency,
      s.plan,
      s.status,
      s.subscription_status,
      s.current_plan_id,
      s.trial_started_at,
      s.trial_ends_at,
      s.subscription_starts_at,
      s.subscription_expires_at,
      s.admin_note,
      s.created_at,
      s.created_by,
      u.email as owner_email,
      coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(u.email, ''), '@', 1)) as owner_name,
      (select count(*) from public.shop_members sm where sm.shop_id = s.id) as members_count,
      (select count(*) from public.shop_products sp where sp.shop_id = s.id) as products_count,
      coalesce((select sum(ss.unit_price * ss.quantity) from public.shop_sales ss where ss.shop_id = s.id and ss.date_key = p_today_key), 0) as today_sales_htg,
      (select count(*) from public.shop_sales ss where ss.shop_id = s.id and ss.date_key = p_today_key) as today_sales_count,
      (select count(*) from public.shop_closed_days sc where sc.shop_id = s.id) as closed_days_count,
      coalesce((select sum(coalesce((sc.record ->> 'totalSales')::numeric, 0)) from public.shop_closed_days sc where sc.shop_id = s.id), 0) as closed_revenue_htg,
      greatest(
        s.created_at,
        coalesce((select max(ss.created_at) from public.shop_sales ss where ss.shop_id = s.id), s.created_at),
        coalesce((select max(cd.updated_at) from public.shop_cash_days cd where cd.shop_id = s.id), s.created_at),
        coalesce((select max(sc.closed_at) from public.shop_closed_days sc where sc.shop_id = s.id), s.created_at)
      ) as last_activity_at
    from public.shops s
    left join auth.users u on u.id = s.created_by
  ) row_data;

  select coalesce(jsonb_agg(user_row order by created_at desc), '[]'::jsonb)
  into v_users
  from (
    select
      u.id,
      u.email,
      coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(u.email, ''), '@', 1)) as display_name,
      u.created_at,
      u.last_sign_in_at,
      u.email_confirmed_at,
      (select count(*) from public.shop_members sm where sm.user_id = u.id) as shops_count,
      coalesce((
        select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', sm.role))
        from public.shop_members sm
        join public.shops s on s.id = sm.shop_id
        where sm.user_id = u.id
      ), '[]'::jsonb) as shops
    from auth.users u
  ) user_row;

  select coalesce(jsonb_agg(p order by p.sort_order asc), '[]'::jsonb)
  into v_plans
  from public.subscription_plans p;

  select coalesce(jsonb_agg(tx_row order by created_at desc), '[]'::jsonb)
  into v_transactions
  from (
    select
      pt.id,
      pt.shop_id,
      s.name as shop_name,
      pt.plan_id,
      pt.payment_method,
      pt.amount_htg,
      pt.gateway,
      pt.gateway_reference,
      pt.status,
      pt.created_at,
      pt.verified_at
    from public.payment_transactions pt
    left join public.shops s on s.id = pt.shop_id
    order by pt.created_at desc
    limit 100
  ) tx_row;

  return jsonb_build_object(
    'stats', v_stats,
    'shops', v_shops,
    'users', v_users,
    'plans', v_plans,
    'transactions', v_transactions
  );
end;
$$;

create or replace function public.saas_get_shop_details(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_members jsonb;
  v_closed jsonb;
begin
  if not public.is_saas_admin() then
    raise exception 'Accès réservé au Super-Admin SaaS';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', sm.user_id,
    'email', u.email,
    'display_name', sm.display_name,
    'role', sm.role,
    'joined_at', sm.joined_at
  ) order by sm.joined_at asc), '[]'::jsonb)
  into v_members
  from public.shop_members sm
  left join auth.users u on u.id = sm.user_id
  where sm.shop_id = p_shop_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', sc.id,
    'date_key', sc.date_key,
    'closed_at', sc.closed_at,
    'closed_by', sc.closed_by,
    'total_sales', coalesce((sc.record ->> 'totalSales')::numeric, 0),
    'total_items', coalesce((sc.record ->> 'totalItems')::int, 0)
  ) order by sc.closed_at desc), '[]'::jsonb)
  into v_closed
  from (
    select id, date_key, closed_at, closed_by, record
    from public.shop_closed_days
    where shop_id = p_shop_id
    order by closed_at desc
    limit 10
  ) sc;

  return jsonb_build_object(
    'members', v_members,
    'recent_closed_days', v_closed
  );
end;
$$;

create or replace function public.saas_update_shop(
  p_shop_id uuid,
  p_plan text default null,
  p_status text default null,
  p_admin_note text default null
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
begin
  if not public.is_saas_admin() then
    raise exception 'Accès réservé au Super-Admin SaaS';
  end if;

  update public.shops
  set
    plan = coalesce(nullif(trim(p_plan), ''), plan),
    status = coalesce(nullif(trim(p_status), ''), status),
    admin_note = coalesce(p_admin_note, admin_note)
  where id = p_shop_id
  returning * into v_shop;

  return v_shop;
end;
$$;

create or replace function public.saas_delete_shop(p_shop_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_saas_admin() then
    raise exception 'Accès réservé au Super-Admin SaaS';
  end if;

  delete from public.shops where id = p_shop_id;
  return found;
end;
$$;

-- Modifier un tarif d'abonnement depuis l'admin SaaS
create or replace function public.saas_update_plan(
  p_plan_id text,
  p_price_htg numeric,
  p_duration_days integer,
  p_name text default null
)
returns public.subscription_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.subscription_plans;
begin
  if not public.is_saas_admin() then
    raise exception 'Accès réservé au Super-Admin SaaS';
  end if;

  update public.subscription_plans
  set
    price_htg = greatest(0, p_price_htg),
    duration_days = greatest(1, p_duration_days),
    name = coalesce(nullif(trim(p_name), ''), name),
    updated_at = now()
  where id = p_plan_id
  returning * into v_plan;

  return v_plan;
end;
$$;

-- Prolonger ou modifier manuellement un abonnement avec traçabilité
create or replace function public.saas_manage_subscription(
  p_shop_id uuid,
  p_subscription_status text default null,
  p_extend_days integer default 0,
  p_plan_id text default null,
  p_reason text default ''
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  v_old_status text;
  v_old_exp timestamptz;
  v_new_exp timestamptz;
  v_new_status text;
begin
  if not public.is_saas_admin() then
    raise exception 'Accès réservé au Super-Admin SaaS';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  if v_shop.id is null then
    raise exception 'Boutique introuvable';
  end if;

  -- Sauvegarde automatique avant changement manuel d'abonnement
  perform public.create_shop_backup(p_shop_id, 'before_saas_subscription_change');

  v_old_status := v_shop.subscription_status;
  v_old_exp := coalesce(v_shop.subscription_expires_at, v_shop.trial_ends_at);
  v_new_status := coalesce(nullif(trim(p_subscription_status), ''), v_shop.subscription_status);
  v_new_exp := v_old_exp;

  if coalesce(p_extend_days, 0) > 0 then
    if v_new_status = 'trial' then
      v_new_exp := greatest(now(), v_shop.trial_ends_at) + make_interval(days => p_extend_days);
    else
      v_new_status := 'active';
      v_new_exp := greatest(now(), coalesce(v_shop.subscription_expires_at, now())) + make_interval(days => p_extend_days);
    end if;
  end if;

  update public.shops
  set
    subscription_status = v_new_status,
    current_plan_id = coalesce(nullif(trim(p_plan_id), ''), current_plan_id),
    trial_ends_at = case when v_new_status = 'trial' and coalesce(p_extend_days, 0) > 0 then v_new_exp else trial_ends_at end,
    subscription_starts_at = case when v_new_status = 'active' and subscription_starts_at is null then now() else subscription_starts_at end,
    subscription_expires_at = case when v_new_status = 'active' then v_new_exp else subscription_expires_at end
  where id = p_shop_id
  returning * into v_shop;

  insert into public.subscription_audit_logs (
    shop_id, action, actor_email, old_status, new_status, old_expires_at, new_expires_at, reason
  )
  values (
    p_shop_id,
    case when coalesce(p_extend_days, 0) > 0 then 'admin_extension' else 'admin_status_change' end,
    coalesce(auth.jwt() ->> 'email', ''),
    v_old_status,
    v_new_status,
    v_old_exp,
    v_new_exp,
    coalesce(nullif(trim(p_reason), ''), 'Modification manuelle Super-Admin')
  );

  if coalesce(p_extend_days, 0) > 0 then
    insert into public.shop_notifications (id, shop_id, type, title, message)
    values (
      'notif_' || p_shop_id::text || '_ext_' || extract(epoch from now())::bigint::text,
      p_shop_id,
      'admin_extension',
      'Prolongation accordée',
      'Ton accès a été prolongé de ' || p_extend_days || ' jours par l’administration Zolo Boutik.'
    );
  end if;

  return v_shop;
end;
$$;

-- ============================================================
-- Droits (GRANT / REVOKE) explicites par rôle PostgreSQL
-- ============================================================
grant usage on schema public to anon, authenticated, service_role;

-- Accès complet réservé au serveur (service_role)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Anon : uniquement lecture des formules d'abonnement publiques (jamais shops)
revoke all on public.shops from anon;
revoke all on public.shop_members from anon;
revoke all on public.payment_transactions from anon;
revoke all on public.subscription_audit_logs from anon;
revoke all on public.shop_notifications from anon;
revoke all on public.saas_admins from anon;
grant select on public.subscription_plans to anon;

-- Authenticated : droits minimaux protégés par RLS (chacun ne voit que sa boutique)
revoke update on public.shops from authenticated;
grant select on public.shops to authenticated;
grant update (name, currency, phone, address, shop_type, settings) on public.shops to authenticated;
grant select, update, delete on public.shop_members to authenticated;
grant select on public.subscription_plans to authenticated;
grant select on public.payment_transactions to authenticated;
grant select on public.subscription_audit_logs to authenticated;
grant select, update on public.shop_notifications to authenticated;
grant select on public.saas_admins to authenticated;
grant select, insert, update, delete on public.shop_products to authenticated;
grant select, insert, update, delete on public.shop_sales to authenticated;
grant select, insert, update, delete on public.shop_cash_days to authenticated;
grant select, insert, update, delete on public.shop_closed_days to authenticated;

-- Sécuriser l'activation de paiement : réservée au backend (service_role) uniquement
revoke all on function public.activate_shop_subscription_from_payment(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.activate_shop_subscription_from_payment(text, text, jsonb) to service_role;

-- ============================================================
-- 7. Sauvegardes automatiques (shop_backups) & Limitation tentatives de connexion
-- ============================================================

create table if not exists public.shop_backups (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  reason text not null default 'auto',
  snapshot jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_shop_backups_shop_date on public.shop_backups(shop_id, created_at desc);

alter table public.shop_backups enable row level security;

drop policy if exists "owners_select_backups" on public.shop_backups;
create policy "owners_select_backups" on public.shop_backups
  for select using (public.is_shop_owner(shop_id) or public.is_saas_admin());

revoke all on public.shop_backups from anon;
grant select on public.shop_backups to authenticated;

create or replace function public.create_shop_backup(
  p_shop_id uuid,
  p_reason text default 'auto'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_backup_id uuid;
  v_snapshot jsonb;
begin
  if current_user = 'authenticated' and not public.is_shop_member(p_shop_id) and not public.is_saas_admin() then
    raise exception 'Accès refusé';
  end if;

  select jsonb_build_object(
    'shop', (select to_jsonb(s) from public.shops s where s.id = p_shop_id),
    'members', coalesce((select jsonb_agg(to_jsonb(m)) from public.shop_members m where m.shop_id = p_shop_id), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(to_jsonb(p)) from public.shop_products p where p.shop_id = p_shop_id), '[]'::jsonb),
    'sales', coalesce((select jsonb_agg(to_jsonb(sa)) from public.shop_sales sa where sa.shop_id = p_shop_id), '[]'::jsonb),
    'cash_days', coalesce((select jsonb_agg(to_jsonb(cd)) from public.shop_cash_days cd where cd.shop_id = p_shop_id), '[]'::jsonb),
    'closed_days', coalesce((select jsonb_agg(to_jsonb(cl)) from public.shop_closed_days cl where cl.shop_id = p_shop_id), '[]'::jsonb)
  ) into v_snapshot;

  insert into public.shop_backups (shop_id, reason, snapshot, created_by)
  values (p_shop_id, coalesce(nullif(trim(p_reason), ''), 'auto'), v_snapshot, auth.uid())
  returning id into v_backup_id;

  -- Conserver les 30 dernières sauvegardes par boutique
  delete from public.shop_backups
  where shop_id = p_shop_id
    and id not in (
      select id from public.shop_backups
      where shop_id = p_shop_id
      order by created_at desc
      limit 30
    );

  return v_backup_id;
end;
$$;

grant execute on function public.create_shop_backup(uuid, text) to authenticated, service_role;

-- Réparation non-destructive des ventes enregistrées sous une mauvaise date (heure d'Haïti)
create or replace function public.repair_misdated_sales(p_shop_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  if not public.is_shop_member(p_shop_id) then
    raise exception 'Accès refusé';
  end if;

  update public.shop_sales
  set date_key = to_char(created_at at time zone 'America/Port-au-Prince', 'YYYY-MM-DD')
  where shop_id = p_shop_id
    and created_at is not null
    and date_key <> to_char(created_at at time zone 'America/Port-au-Prince', 'YYYY-MM-DD');

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.repair_misdated_sales(uuid) to authenticated, service_role;

-- Limitation des tentatives de connexion répétées (anti brute-force côté serveur)
create table if not exists public.login_attempts (
  email_key text primary key,
  failed_count integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

revoke all on public.login_attempts from anon, authenticated;

create or replace function public.check_and_record_login_attempt(
  p_email text,
  p_action text default 'check'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := lower(trim(coalesce(p_email, '')));
  v_row public.login_attempts;
  v_wait_sec integer := 0;
  v_next_count integer;
  v_lock_until timestamptz := null;
begin
  if v_key = '' then
    return jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select * into v_row from public.login_attempts where email_key = v_key;

  if p_action = 'success' then
    delete from public.login_attempts where email_key = v_key;
    return jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  if p_action = 'check' then
    if v_row.locked_until is not null and v_row.locked_until > now() then
      v_wait_sec := greatest(1, ceil(extract(epoch from (v_row.locked_until - now())))::integer);
      return jsonb_build_object('allowed', false, 'retry_after_seconds', v_wait_sec);
    end if;
    return jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  if p_action = 'fail' then
    if v_row.email_key is null or (v_row.updated_at < now() - interval '30 minutes') then
      v_next_count := 1;
    else
      v_next_count := v_row.failed_count + 1;
    end if;

    if v_next_count >= 10 then
      v_lock_until := now() + interval '15 minutes';
    elsif v_next_count >= 8 then
      v_lock_until := now() + interval '5 minutes';
    elsif v_next_count >= 5 then
      v_lock_until := now() + interval '60 seconds';
    end if;

    insert into public.login_attempts (email_key, failed_count, locked_until, updated_at)
    values (v_key, v_next_count, v_lock_until, now())
    on conflict (email_key) do update set
      failed_count = excluded.failed_count,
      locked_until = excluded.locked_until,
      updated_at = now();

    if v_lock_until is not null then
      v_wait_sec := greatest(1, ceil(extract(epoch from (v_lock_until - now())))::integer);
      return jsonb_build_object('allowed', false, 'retry_after_seconds', v_wait_sec, 'failed_count', v_next_count);
    end if;
    return jsonb_build_object('allowed', true, 'retry_after_seconds', 0, 'failed_count', v_next_count);
  end if;

  return jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$$;

grant execute on function public.check_and_record_login_attempt(text, text) to anon, authenticated, service_role;
