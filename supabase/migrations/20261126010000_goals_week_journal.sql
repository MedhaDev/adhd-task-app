-- Plan page and journal.
-- A goal is a task with status 'goal'; its steps are the plan of action.
-- Goals carry over from month to month until they're finished or deleted.
alter type public.task_status add value if not exists 'goal';

-- This week's bigger tasks: still in Later, but shown on the Plan page instead.
alter table public.tasks add column this_week boolean not null default false;

-- Journal: one page per day (the day starts at 4am, like Today).
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  body text not null default '' check (char_length(body) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);
create trigger journal_entries_set_updated_at before update on public.journal_entries
  for each row execute function public.set_updated_at();

alter table public.journal_entries enable row level security;

create policy "Owner can read journal" on public.journal_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can add journal" on public.journal_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can change journal" on public.journal_entries
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner can delete journal" on public.journal_entries
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Log "this week" changes with the other task events (the journal's words are
-- private, so nothing about them goes into the events log).
create or replace function public.log_task_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.events (user_id, task_id, name, details)
    values (new.user_id, new.id, 'task_added',
            jsonb_build_object('area', new.area, 'status', new.status));
    return new;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      insert into public.events (user_id, task_id, name, details)
      values (new.user_id, new.id, 'task_moved',
              jsonb_build_object('from', old.status, 'to', new.status));
    end if;
    if new.area is distinct from old.area then
      insert into public.events (user_id, task_id, name, details)
      values (new.user_id, new.id, 'task_area_set',
              jsonb_build_object('from', old.area, 'to', new.area));
    end if;
    if new.this_week is distinct from old.this_week then
      insert into public.events (user_id, task_id, name, details)
      values (new.user_id, new.id, 'task_week_set',
              jsonb_build_object('this_week', new.this_week));
    end if;
    return new;
  else
    insert into public.events (user_id, task_id, name, details)
    values (old.user_id, null, 'task_deleted',
            jsonb_build_object('task_id', old.id, 'status', old.status));
    return old;
  end if;
end;
$$;
