-- The coach: what it knows about you, today's check-in, the conversation,
-- and its notes about you. Owner-only, like every other table.

-- About you: written once, editable in Settings.
create table public.coach_profile (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  situation text not null default '' check (char_length(situation) <= 2000),
  aiming_for text not null default '' check (char_length(aiming_for) <= 2000),
  hard_things text not null default '' check (char_length(hard_things) <= 2000),
  weekly_job_target smallint not null default 3 check (weekly_job_target between 0 and 20),
  updated_at timestamptz not null default now()
);
create trigger coach_profile_set_updated_at before update on public.coach_profile
  for each row execute function public.set_updated_at();

-- One check-in a day (the day starts at 4am), with the coach's one thing.
-- The pick, its reason, a smaller version and one alternative are all kept,
-- so "why", "too much" and "something else" don't need another call.
create table public.coach_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  brain text not null check (brain in ('rough', 'foggy', 'okay', 'sharp')),
  minutes smallint not null check (minutes in (15, 60)),
  pick jsonb,
  choice text check (choice in ('start', 'smaller', 'other')),
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

-- The conversation on the Coach page.
create table public.coach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('me', 'coach')),
  body text not null check (char_length(body) between 1 and 4000),
  suggestion jsonb,
  created_at timestamptz not null default now()
);
create index coach_messages_user_time_idx on public.coach_messages (user_id, created_at);

-- What the coach has learned about you. You can read, change and delete them.
create table public.coach_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index coach_notes_user_idx on public.coach_notes (user_id, created_at);

alter table public.coach_profile enable row level security;
alter table public.coach_checkins enable row level security;
alter table public.coach_messages enable row level security;
alter table public.coach_notes enable row level security;

create policy "Owner can read coach profile" on public.coach_profile
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can add coach profile" on public.coach_profile
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can change coach profile" on public.coach_profile
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Owner can read check-ins" on public.coach_checkins
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can add check-ins" on public.coach_checkins
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can change check-ins" on public.coach_checkins
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner can delete check-ins" on public.coach_checkins
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Owner can read coach messages" on public.coach_messages
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can add coach messages" on public.coach_messages
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can delete coach messages" on public.coach_messages
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Owner can read coach notes" on public.coach_notes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can add coach notes" on public.coach_notes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can change coach notes" on public.coach_notes
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner can delete coach notes" on public.coach_notes
  for delete to authenticated using ((select auth.uid()) = user_id);
