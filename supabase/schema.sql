create table if not exists public.congregation_workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.congregation_workspaces enable row level security;

grant select, insert, update on public.congregation_workspaces to authenticated;

drop policy if exists "Users can read their workspace" on public.congregation_workspaces;
create policy "Users can read their workspace"
  on public.congregation_workspaces
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their workspace" on public.congregation_workspaces;
create policy "Users can create their workspace"
  on public.congregation_workspaces
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their workspace" on public.congregation_workspaces;
create policy "Users can update their workspace"
  on public.congregation_workspaces
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
