-- Hosts remove a guest by handle (the app never sees other people's user ids).
create or replace function public.remove_guest(p_event uuid, p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_host(p_event) then raise exception 'Only the host can remove guests'; end if;
  delete from public.event_guests g using public.profiles p
   where g.event_id = p_event and g.user_id = p.user_id and p.handle = lower(btrim(p_handle));
end $$;
revoke execute on function public.remove_guest(uuid, text) from public, anon;
grant execute on function public.remove_guest(uuid, text) to authenticated;
