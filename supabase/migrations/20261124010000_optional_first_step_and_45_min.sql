-- After daily use: the first step is optional (not every task needs one),
-- and timers can also run for 45 minutes.

alter table public.timer_sessions drop constraint timer_sessions_planned_minutes_check;
alter table public.timer_sessions
  add constraint timer_sessions_planned_minutes_check check (planned_minutes in (5, 15, 25, 45));

create or replace function public.move_to_today(p_task_id uuid, p_first_step text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_area public.task_area;
  v_regular int;
  v_fun int;
  v_next smallint;
  v_step text := nullif(btrim(coalesce(p_first_step, '')), '');
begin
  select area into v_area
  from public.tasks
  where id = p_task_id and status = 'later'
  for update;
  if not found then
    raise exception 'task_not_in_later' using errcode = 'P0002';
  end if;

  select count(*) filter (where area is distinct from 'fun'),
         count(*) filter (where area = 'fun'),
         coalesce(max(today_position), -1) + 1
    into v_regular, v_fun, v_next
  from public.tasks
  where status = 'today';

  if v_area = 'fun' and v_fun >= 1 then
    raise exception 'today_fun_full' using errcode = 'P0001';
  elsif v_area is distinct from 'fun' and v_regular >= 3 then
    raise exception 'today_full' using errcode = 'P0001';
  end if;

  -- Only touch steps when a first step was given.
  if v_step is not null then
    update public.steps
    set body = v_step, done_at = null
    where task_id = p_task_id and position = 0;
    if not found then
      insert into public.steps (task_id, body, position)
      values (p_task_id, v_step, 0);
    end if;
  end if;

  update public.tasks
  set status = 'today',
      today_position = least(v_next, 9),
      moved_to_today_at = now()
  where id = p_task_id;
end;
$$;
