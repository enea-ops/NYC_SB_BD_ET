-- Creating an event failed with "new row violates row-level security policy for table events".
--
-- The app inserts the event and asks for its id back (insert ... returning id). With RETURNING,
-- Postgres also checks the new row against the SELECT policy. That policy only called
-- private.can_see_event(id), a stable function that looks the event up in public.events, and a
-- stable function can't see a row inserted by the statement that is calling it. So the host's
-- own new event failed the check and the whole insert was rejected.
--
-- Fix: let the host read their own events straight from the row's host_id, and keep the helper
-- for guests. Everyone else sees exactly what they saw before, and guest (anonymous) sessions
-- are still kept out by private.is_permanent_user(), as before.
drop policy if exists "host and guests see event" on public.events;
create policy "host and guests see event" on public.events for select to authenticated
  using ((host_id = (select auth.uid()) and (select private.is_permanent_user())) or (select private.can_see_event(id)));
