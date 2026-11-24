-- "Set timer" lets you type your own length, so allow any whole number of
-- minutes from 1 to 180 instead of a fixed list.
alter table public.timer_sessions drop constraint timer_sessions_planned_minutes_check;
alter table public.timer_sessions
  add constraint timer_sessions_planned_minutes_check check (planned_minutes between 1 and 180);
