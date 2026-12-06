-- Household meal plan: Supabase schema {SCHEMA} (spec {SPEC}).
-- Mirrors the plan sheet's tabs (Dinners, Prep day, Groceries) as tables,
-- with households and members so each household sees only its own rows.
-- Explained at https://ajwtech.github.io/recipes/agents/#supabase
-- Run once in the Supabase SQL editor of a new project.

-- Households and who belongs to them ----------------------------------

create table public.households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null,                      -- first name, shown in the "by" columns
  role         text not null default 'member' check (role in ('owner','member')),
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.household_invites (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  email        text not null,                      -- the partner's sign-in email
  token        uuid not null unique default gen_random_uuid(),
  created_by   uuid not null references auth.users(id),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz
);

-- The plan: one row per week, then its dinners, prep steps and groceries ---

create table public.weeks (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  week_of      date not null,                      -- Monday of the dinner week
  batch_slug   text not null,                      -- e.g. creamy-italian-trattoria
  batch_name   text not null,
  prep_date    date,
  notes        text not null default '',
  unique (household_id, week_of)
);

create table public.dinners (
  id                  uuid primary key default gen_random_uuid(),
  household_id        uuid not null references public.households(id) on delete cascade,
  week_id             uuid not null references public.weeks(id) on delete cascade,
  position            int  not null,               -- 1 = Dinner 1
  cook_date           date not null,
  name                text not null,
  recipe_url          text not null default '',
  cook_with           text not null default '',
  meat_in             text not null default '' check (meat_in in ('','Fridge','Freezer')),
  move_meat_to_fridge date,                        -- null = already in the fridge
  cooked              boolean not null default false,
  cooked_by           uuid references auth.users(id),
  cooked_at           timestamptz,
  notes               text not null default '',
  updated_at          timestamptz not null default now(),
  unique (week_id, position)
);

create table public.prep_steps (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  week_id      uuid not null references public.weeks(id) on delete cascade,
  position     int  not null,
  stage        text not null,
  step         text not null,
  details      text not null default '',
  done         boolean not null default false,
  done_by      uuid references auth.users(id),
  done_at      timestamptz,
  updated_at   timestamptz not null default now(),
  unique (week_id, position)
);

create table public.groceries (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  week_id       uuid not null references public.weeks(id) on delete cascade,
  position      int  not null,
  section       text not null,
  item          text not null,
  amount        text not null default '',          -- grams first, volume beside
  used_in       text not null default '',
  brand_product text not null default '',
  store         text not null default '',
  got           boolean not null default false,
  got_by        uuid references auth.users(id),
  got_at        timestamptz,
  updated_at    timestamptz not null default now(),
  unique (week_id, position)
);

-- Ticks record who and when by themselves -------------------------------
-- The "by" and "at" columns are set from the signed-in user, never typed in.

create or replace function public.stamp_tick() returns trigger
language plpgsql as $$
declare
  flag text := tg_argv[0];                         -- cooked | done | got
  was  boolean;
  now_ boolean;
begin
  now_ := (to_jsonb(new) ->> flag)::boolean;
  was  := case when tg_op = 'UPDATE' then (to_jsonb(old) ->> flag)::boolean else false end;
  if now_ is distinct from was then
    new := jsonb_populate_record(new, jsonb_build_object(
      flag || '_by', case when now_ then auth.uid() end,
      flag || '_at', case when now_ then now() end));
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger dinners_tick    before insert or update on public.dinners
  for each row execute function public.stamp_tick('cooked');
create trigger prep_steps_tick before insert or update on public.prep_steps
  for each row execute function public.stamp_tick('done');
create trigger groceries_tick  before insert or update on public.groceries
  for each row execute function public.stamp_tick('got');

-- Row-level security: only a household's members can read or write it ---

create or replace function public.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members
                 where household_id = hid and user_id = auth.uid());
$$;

alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.weeks             enable row level security;
alter table public.dinners           enable row level security;
alter table public.prep_steps        enable row level security;
alter table public.groceries         enable row level security;

create policy "members read household" on public.households
  for select using (public.is_member(id));
create policy "members rename household" on public.households
  for update using (public.is_member(id));

create policy "members see members" on public.household_members
  for select using (public.is_member(household_id));
create policy "members leave" on public.household_members
  for delete using (user_id = auth.uid());

create policy "members see invites" on public.household_invites
  for select using (public.is_member(household_id));

create policy "members use weeks" on public.weeks
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members use dinners" on public.dinners
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members use prep" on public.prep_steps
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members use groceries" on public.groceries
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

-- Set-up calls: start a household, invite a partner, join ---------------
-- Households and memberships are made only through these.

create or replace function public.create_household(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into households(name) values (p_name) returning id into hid;
  insert into household_members(household_id, user_id, display_name, role)
    values (hid, auth.uid(), p_display_name, 'owner');
  return hid;
end $$;

create or replace function public.invite_member(p_household uuid, p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not is_member(p_household) then raise exception 'not a member'; end if;
  insert into household_invites(household_id, email, created_by)
    values (p_household, lower(p_email), auth.uid()) returning token into t;
  return t;                                        -- send this to the partner yourself
end $$;

create or replace function public.accept_invite(p_token uuid, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv household_invites;
begin
  select * into inv from household_invites
   where token = p_token and accepted_at is null;
  if not found then raise exception 'invite not found or already used'; end if;
  if lower(inv.email) <> lower(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'this invite is for another email';
  end if;
  insert into household_members(household_id, user_id, display_name)
    values (inv.household_id, auth.uid(), p_display_name)
    on conflict do nothing;
  update household_invites set accepted_at = now() where id = inv.id;
  return inv.household_id;
end $$;

-- Handy read for the "by" columns: first names instead of ids.
create or replace view public.dinners_view with (security_invoker = on) as
  select d.*, m.display_name as cooked_by_name
  from public.dinners d
  left join public.household_members m
    on m.household_id = d.household_id and m.user_id = d.cooked_by;

-- Version record -------------------------------------------------------
-- Which spec and schema this database was built on. Members can read it;
-- only the project's administrator changes it, after an upgrade.

create table public.plan_meta (
  key   text primary key,
  value text not null
);
alter table public.plan_meta enable row level security;
create policy "signed-in users read versions" on public.plan_meta
  for select using (auth.uid() is not null);
insert into public.plan_meta(key, value) values
  ('spec_version',   '{SPEC}'),
  ('schema_version', '{SCHEMA}'),
  ('local_changes',  'None');
