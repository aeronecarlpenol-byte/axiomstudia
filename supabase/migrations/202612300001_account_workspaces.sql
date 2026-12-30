-- Additive only. Guest data, guest permissions and administrator roles are unchanged.
create table public.account_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  revision bigint not null default 1 check (revision > 0)
);
alter table public.account_workspaces enable row level security;
revoke all on public.account_workspaces from public, anon, authenticated;
grant select on public.account_workspaces to authenticated;
create policy read_own_account_workspace on public.account_workspaces for select to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()->>'is_anonymous') = 'false');

create function public.save_account_workspace(document jsonb, expected_revision bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  next_revision bigint;
begin
  if owner_id is null or (auth.jwt()->>'is_anonymous') is distinct from 'false'
    or not exists (select 1 from auth.users u where u.id = owner_id
      and u.is_anonymous is false and u.email_confirmed_at is not null) then
    raise exception 'Verified account required' using errcode = '42501';
  end if;
  if jsonb_typeof(document) is distinct from 'object'
    or jsonb_typeof(document->'subjects') is distinct from 'array'
    or jsonb_typeof(document->'tasks') is distinct from 'array'
    or document ? '__axiomCloud' or octet_length(document::text) > 10000000 then
    raise exception 'Invalid workspace';
  end if;
  if expected_revision = 0 then
    insert into public.account_workspaces(user_id, payload) values(owner_id, document)
      on conflict(user_id) do nothing returning revision into next_revision;
  else
    update public.account_workspaces set payload = document, revision = revision + 1
      where user_id = owner_id and revision = expected_revision returning revision into next_revision;
  end if;
  if next_revision is null then
    raise exception 'Workspace changed. Retry.' using errcode = 'PT409';
  end if;
  return next_revision;
end;
$$;
revoke all on function public.save_account_workspace(jsonb,bigint) from public, anon, authenticated;
grant execute on function public.save_account_workspace(jsonb,bigint) to authenticated;
notify pgrst, 'reload schema';
