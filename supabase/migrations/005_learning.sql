-- Learning log: posts about what Katelyn watched or read, and timed learning sessions by topic.
--
-- Who can do what (enforced here, not in the page):
--   * Only the Studio owner reads, adds, changes or removes posts and sessions (row-level security).
--   * Visitors with the public key never touch the tables. They can only call learning_feed, which returns
--     posts the owner turned on for the site, with the minutes timed on each. Drafts and sessions stay private.
-- Safe to run more than once.

create table if not exists public.learning_posts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url text check (url is null or url ~ '^https?://'),
  kind text not null default 'video' check (kind in ('video', 'article', 'other')),
  title text not null check (char_length(title) between 1 and 200),
  source text check (char_length(source) <= 120),
  thumb_url text check (thumb_url is null or thumb_url ~ '^(https://|/)'),
  topic text check (char_length(topic) <= 60),
  learned_on date not null default current_date,
  learned text,
  thoughts text,
  practice text,
  practice_image text check (practice_image is null or practice_image ~ '^(https://|/)'),
  practice_caption text check (char_length(practice_caption) <= 200),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.learning_posts enable row level security;
drop policy if exists "owner manages learning posts" on public.learning_posts;
create policy "owner manages learning posts" on public.learning_posts for all to authenticated
  using (owner = auth.uid() and public.studio_role() = 'owner')
  with check (owner = auth.uid() and public.studio_role() = 'owner');
revoke all on public.learning_posts from anon;
grant select, insert, update, delete on public.learning_posts to authenticated;

create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topic text not null check (char_length(topic) between 1 and 60),
  post_id uuid references public.learning_posts (id) on delete set null,
  started_at timestamptz not null default now(),
  minutes integer not null check (minutes between 1 and 1440),
  created_at timestamptz not null default now()
);
create index if not exists learning_sessions_started on public.learning_sessions (owner, started_at desc);
alter table public.learning_sessions enable row level security;
drop policy if exists "owner manages learning sessions" on public.learning_sessions;
create policy "owner manages learning sessions" on public.learning_sessions for all to authenticated
  using (owner = auth.uid() and public.studio_role() = 'owner')
  with check (owner = auth.uid() and public.studio_role() = 'owner');
revoke all on public.learning_sessions from anon;
grant select, insert, update, delete on public.learning_sessions to authenticated;

-- What the public Learning page reads: only posts turned on for the site, newest first.
-- Dropped first: 006 replaces it with more columns, and a later run of this file must not clash with that.
drop function if exists public.learning_feed();
create function public.learning_feed()
returns table (id uuid, url text, kind text, title text, source text, thumb_url text, topic text, learned_on date,
               learned text, thoughts text, practice text, practice_image text, practice_caption text, minutes bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.url, p.kind, p.title, p.source, p.thumb_url, p.topic, p.learned_on, p.learned, p.thoughts, p.practice,
         p.practice_image, p.practice_caption, coalesce((select sum(s.minutes) from public.learning_sessions s where s.post_id = p.id), 0)
  from public.learning_posts p where p.published order by p.learned_on desc, p.created_at desc;
$$;
revoke all on function public.learning_feed() from public;
-- Private for now (Dec 28): only Katelyn, signed in, can call it. To open it to the public Learning page, grant it to anon again.
revoke execute on function public.learning_feed() from anon;
grant execute on function public.learning_feed() to authenticated;
