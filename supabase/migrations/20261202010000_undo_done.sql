-- Undo an accidental "done": put the task back where it was just before.
-- The events log already records every move, so the last move into 'done'
-- says where it came from. A Today task goes back to Today if there's room;
-- otherwise it goes to Later, and the app says so.
-- Returns where it went: 'today', 'later', 'goal', or 'later_full'.
create function public.undo_done(p_task_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_area public.task_area;
  v_from text;
  v_regular int;
  v_fun int;
  v_next smallint;
begin
  select area into v_area
  from public.tasks
  where id = p_task_id and status = 'done'
  for update;
  if not found then
    raise exception 'task_not_done' using errcode = 'P0002';
  end if;

  select details ->> 'from' into v_from
  from public.events
  where task_id = p_task_id and name = 'task_moved' and details ->> 'to' = 'done'
  order by occurred_at desc, id desc
  limit 1;

  if v_from = 'goal' then
    update public.tasks set status = 'goal', finished_at = null where id = p_task_id;
    return 'goal';
  end if;

  if v_from = 'today' then
    select count(*) filter (where area is distinct from 'fun'),
           count(*) filter (where area = 'fun'),
           coalesce(max(today_position), -1) + 1
      into v_regular, v_fun, v_next
    from public.tasks
    where status = 'today';

    if (v_area = 'fun' and v_fun < 1) or (v_area is distinct from 'fun' and v_regular < 3) then
      update public.tasks
      set status = 'today',
          finished_at = null,
          today_position = least(v_next, 9),
          moved_to_today_at = now()
      where id = p_task_id;
      return 'today';
    end if;

    update public.tasks
    set status = 'later', finished_at = null, today_position = null, moved_to_today_at = null
    where id = p_task_id;
    return 'later_full';
  end if;

  -- From Later (including this week's tasks, which keep their this_week mark).
  update public.tasks
  set status = 'later', finished_at = null, today_position = null, moved_to_today_at = null
  where id = p_task_id;
  return 'later';
end;
$$;

revoke execute on function public.undo_done(uuid) from public, anon;
grant execute on function public.undo_done(uuid) to authenticated;
