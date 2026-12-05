-- Site versions: tailored copies of the katelynwolfley.design homepage, one link each (katelynwolfley.design/for/<slug>).
--
-- Who can do what (enforced here, not in the page):
--   * Only the Studio owner reads, adds, changes or removes versions (row-level security).
--   * Visitors with the public key never touch the table. They can only call site_version_get with one link name,
--     which returns that version's layout (never the list of other companies) and notes that the link was opened.
--     Previews from the Studio pass p_count = false, so they never count as opens.
-- Safe to run more than once.

create table if not exists public.site_versions (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null check (char_length(company) between 1 and 80),
  hello text check (char_length(hello) <= 280),
  work_order text[] not null default '{}',
  hidden text[] not null default '{}',
  resume_url text check (resume_url is null or resume_url ~ '^(https://|/)'),
  resume_name text,
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  opens integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.site_versions enable row level security;
drop policy if exists "owner manages site versions" on public.site_versions;
create policy "owner manages site versions" on public.site_versions for all to authenticated
  using (owner = auth.uid() and public.studio_role() = 'owner')
  with check (owner = auth.uid() and public.studio_role() = 'owner');
revoke all on public.site_versions from anon;
grant select, insert, update, delete on public.site_versions to authenticated;

-- One version by its link name. Counts the open unless it's a Studio preview.
create or replace function public.site_version_get(p_slug text, p_count boolean default true)
returns table (slug text, company text, hello text, work_order text[], hidden text[], resume_url text)
language plpgsql security definer set search_path = public as $$
begin
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,39}$' then return; end if;
  if p_count then
    update public.site_versions v set opens = v.opens + 1, last_opened_at = now(), first_opened_at = coalesce(v.first_opened_at, now())
    where v.slug = p_slug;
  end if;
  return query select v.slug, v.company, v.hello, v.work_order, v.hidden, v.resume_url from public.site_versions v where v.slug = p_slug;
end $$;
revoke all on function public.site_version_get(text, boolean) from public;
grant execute on function public.site_version_get(text, boolean) to anon, authenticated;
