-- FitCoach v2 additive migration (safe & idempotent)
-- Run in Supabase SQL Editor on existing projects after supabase/schema.sql.

-- 1. Extend plans for 12-week programme & budget-aware meal plans
alter table plans add column if not exists programme jsonb not null default '{}';
alter table plans add column if not exists meal_plan jsonb not null default '{}';

-- 2. Extend workout_logs for duration, difficulty feedback, programme context & idempotent offline sync
alter table workout_logs add column if not exists duration_min int;
alter table workout_logs add column if not exists difficulty text;
alter table workout_logs add column if not exists week_number int;
alter table workout_logs add column if not exists session_key text;
alter table workout_logs add column if not exists client_id text;
create unique index if not exists workout_logs_user_client_idx
  on workout_logs (user_id, client_id) where client_id is not null;

-- 3. Extend runs for effort, notes, created_at & idempotent offline sync
alter table runs add column if not exists effort text;
alter table runs add column if not exists notes text;
alter table runs add column if not exists client_id text;
alter table runs add column if not exists created_at timestamptz default now();
create unique index if not exists runs_user_client_idx
  on runs (user_id, client_id) where client_id is not null;

-- 4. Extend weigh_ins for created_at & idempotent offline sync
alter table weigh_ins add column if not exists client_id text;
alter table weigh_ins add column if not exists created_at timestamptz default now();
create unique index if not exists weigh_ins_user_client_idx
  on weigh_ins (user_id, client_id) where client_id is not null;

-- 5. Extend grocery_items for nutrition density, units & alternatives
alter table grocery_items add column if not exists unit text not null default 'kg';
alter table grocery_items add column if not exists category text not null default 'protein';
alter table grocery_items add column if not exists protein_per_100g numeric;
alter table grocery_items add column if not exists calories_per_100g numeric;
alter table grocery_items add column if not exists grams_per_unit numeric not null default 1000;
alter table grocery_items add column if not exists alternatives jsonb not null default '[]';

-- 6. Meal logs table
create table if not exists meal_logs (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  name text not null,
  calories numeric not null default 0 check (calories >= 0),
  protein_g numeric not null default 0 check (protein_g >= 0),
  carbs_g numeric not null default 0 check (carbs_g >= 0),
  fat_g numeric not null default 0 check (fat_g >= 0),
  cost_inr numeric not null default 0 check (cost_inr >= 0),
  client_id text,
  created_at timestamptz default now()
);
create unique index if not exists meal_logs_user_client_idx
  on meal_logs (user_id, client_id) where client_id is not null;

-- 7. Calendar schedule overrides & missed workout status
create table if not exists schedule_overrides (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  day_date date not null,
  status text not null check (status in ('scheduled', 'completed', 'missed', 'rescheduled', 'rest')),
  rescheduled_to date,
  session jsonb,
  note text,
  updated_at timestamptz default now(),
  unique (user_id, day_date)
);

-- 8. Personal records cache per exercise
create table if not exists personal_records (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  exercise text not null,
  best_weight_kg numeric not null default 0,
  best_reps int not null default 0,
  best_e1rm numeric not null default 0,
  achieved_on date not null,
  updated_at timestamptz default now(),
  unique (user_id, exercise)
);

-- 9. Enable RLS and own-rows policies on new tables
do $$
declare
  t text;
begin
  foreach t in array array['meal_logs', 'schedule_overrides', 'personal_records'] loop
    execute format('alter table %I enable row level security', t);
    if not exists (
      select 1 from pg_policies where tablename = t and policyname = 'own rows'
    ) then
      execute format(
        'create policy "own rows" on %I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
        t
      );
    end if;
  end loop;
end $$;
