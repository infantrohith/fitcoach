create table profiles(user_id uuid primary key references auth.users on delete cascade, data jsonb not null default '{}', updated_at timestamptz default now());
create table plans(user_id uuid primary key references auth.users on delete cascade, week jsonb not null, nutrition jsonb not null default '{}', version int not null default 1, updated_at timestamptz default now());
create table workout_logs(id bigserial primary key, user_id uuid not null references auth.users on delete cascade, day date not null, exercise text not null, sets jsonb not null, note text, created_at timestamptz default now());
create table runs(id bigserial primary key, user_id uuid not null references auth.users on delete cascade, day date not null, km numeric not null check(km>0), minutes numeric not null check(minutes>0));
create table weigh_ins(id bigserial primary key, user_id uuid not null references auth.users on delete cascade, day date not null, kg numeric not null check(kg between 20 and 300));
create table chat_messages(id bigserial primary key, user_id uuid not null references auth.users on delete cascade, role text not null check(role in('user','assistant')), content text not null, demo boolean default false, created_at timestamptz default now());
create table plan_audit(id bigserial primary key, user_id uuid not null references auth.users on delete cascade, summary text not null, patch jsonb not null, created_at timestamptz default now());
create table grocery_items(id bigserial primary key, user_id uuid not null references auth.users on delete cascade, name text not null, qty numeric not null default 0, price numeric, bought boolean default false);
do $$ declare t text; begin
 foreach t in array array['profiles','plans','workout_logs','runs','weigh_ins','chat_messages','plan_audit','grocery_items'] loop
  execute format('alter table %I enable row level security',t);
  execute format('create policy "own rows" on %I for all using (auth.uid()=user_id) with check (auth.uid()=user_id)',t);
 end loop; end $$;
