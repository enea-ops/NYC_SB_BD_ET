-- Block sign-ups from throwaway email addresses.
--
-- Supabase Auth calls public.hook_block_disposable_email(event) just before it creates a user
-- (the "Before User Created" auth hook, switched on in the dashboard under Authentication >
-- Hooks). If the address is on the block list, or is a reserved test address that can't get
-- mail, sign-up is refused with a message the app shows as is. Existing accounts are untouched:
-- the hook only runs when a new user is created.
--
-- The list lives in private.blocked_email_domains so it can grow without code changes:
--   insert into private.blocked_email_domains (domain, reason) values ('example.org', 'manual');
-- A subdomain of a listed domain (a.b.mailinator.com) is blocked too.

create table if not exists private.blocked_email_domains (
  domain text primary key check (domain = lower(domain) and domain ~ '^[a-z0-9.-]+$'),
  reason text not null default 'manual',
  added_at timestamptz not null default now()
);
alter table private.blocked_email_domains enable row level security;
revoke all on private.blocked_email_domains from public, anon, authenticated;
drop policy if exists "auth server reads block list" on private.blocked_email_domains;
create policy "auth server reads block list" on private.blocked_email_domains
  for select to supabase_auth_admin using (true);

-- Domains that can never receive mail (RFC 2606 / 6761 reserved names).
insert into private.blocked_email_domains (domain, reason) values
  ('example.com', 'reserved'), ('example.net', 'reserved'), ('example.org', 'reserved'),
  ('test', 'reserved'), ('example', 'reserved'), ('invalid', 'reserved'), ('localhost', 'reserved'),
  ('local', 'reserved')
on conflict (domain) do nothing;

create or replace function public.hook_block_disposable_email(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  email text := lower(trim(coalesce(event->'user'->>'email', '')));
  domain text := split_part(email, '@', 2);
  labels text[];
  candidates text[] := '{}';
begin
  -- Phone or OAuth sign-ups without an email: nothing to check here.
  if email = '' then
    return '{}'::jsonb;
  end if;

  if domain = '' or position('.' in domain) = 0 then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 400,
      'message', 'Please use a real email address you can open. We’ll send a link there to confirm it.'));
  end if;

  -- The domain and every parent of it: a.b.mailinator.com, b.mailinator.com, mailinator.com, com.
  labels := string_to_array(domain, '.');
  for i in 1 .. coalesce(array_length(labels, 1), 0) loop
    candidates := candidates || array_to_string(labels[i:], '.');
  end loop;

  if exists (select 1 from private.blocked_email_domains b where b.domain = any (candidates)) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 400,
      'message', 'Throwaway email addresses can’t be used for Tote & Table. Please sign up with an email you keep.'));
  end if;

  return '{}'::jsonb;
end;
$$;

-- Only the Auth server may call the hook or read the list.
grant usage on schema private to supabase_auth_admin;
grant select on private.blocked_email_domains to supabase_auth_admin;
grant execute on function public.hook_block_disposable_email(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_block_disposable_email(jsonb) from public, anon, authenticated;
