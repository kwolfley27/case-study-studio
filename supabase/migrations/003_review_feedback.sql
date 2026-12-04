-- Private review comments for live sessions on published case studies.
--
-- Who can do what (enforced here, not in the page):
--   * The presenter (a signed-in Studio account) starts a session; a row in review_sessions says comments are open for that code.
--   * A reviewer has no account. Their browser makes a random secret for the session; only its hash is stored.
--     Reviewers never touch the tables: they can only call the three functions below, which add a comment to an open
--     session and return or delete the comments made with their own secret (plus replies on those). They can never read
--     anyone else's comments, from this session or an earlier one.
--   * The presenter reads and manages everything left in their own sessions through row-level security.
--   * Nobody else (ordinary visitors with the public key) can read anything.
-- Safe to run more than once.

create table if not exists public.review_sessions (
  code text primary key check (code ~ '^[a-z0-9]{6,16}$'),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
alter table public.review_sessions enable row level security;
drop policy if exists "own sessions" on public.review_sessions;
create policy "own sessions" on public.review_sessions for all to authenticated
  using (owner = auth.uid() and public.studio_role() is not null)
  with check (owner = auth.uid() and public.studio_role() is not null);
revoke all on public.review_sessions from anon;
grant select, insert, update, delete on public.review_sessions to authenticated;

create table if not exists public.review_comments (
  id uuid primary key default gen_random_uuid(),
  session_code text not null references public.review_sessions (code) on delete cascade,
  owner uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.review_comments (id) on delete cascade,
  reviewer_key text,                       -- sha256 of the reviewer's secret; null on the presenter's own notes and replies
  reviewer_name text not null,
  from_owner boolean not null default false,
  slug text not null,
  project text,
  section_id text,
  section_title text,
  anchor jsonb,                            -- where on the page: element path inside the section and position within it
  body text not null check (char_length(body) between 1 and 2000),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists review_comments_owner_idx on public.review_comments (owner, created_at desc);
create index if not exists review_comments_session_idx on public.review_comments (session_code, reviewer_key);
alter table public.review_comments enable row level security;
drop policy if exists "owner reads feedback" on public.review_comments;
create policy "owner reads feedback" on public.review_comments for select to authenticated using (owner = auth.uid() and public.studio_role() is not null);
drop policy if exists "owner updates feedback" on public.review_comments;
create policy "owner updates feedback" on public.review_comments for update to authenticated using (owner = auth.uid() and public.studio_role() is not null) with check (owner = auth.uid());
drop policy if exists "owner deletes feedback" on public.review_comments;
create policy "owner deletes feedback" on public.review_comments for delete to authenticated using (owner = auth.uid() and public.studio_role() is not null);
drop policy if exists "owner adds notes and replies" on public.review_comments;
create policy "owner adds notes and replies" on public.review_comments for insert to authenticated
  with check (owner = auth.uid() and public.studio_role() is not null and from_owner and reviewer_key is null
    and exists (select 1 from public.review_sessions s where s.code = session_code and s.owner = auth.uid()));
revoke all on public.review_comments from anon;
grant select, insert, update, delete on public.review_comments to authenticated;

create or replace function public.review_key_hash(p_key text) returns text
  language sql immutable as $$ select encode(sha256(convert_to(p_key, 'UTF8')), 'hex') $$;

-- Are comments open for this session code? (A session closes when the presenter ends it, or after 12 hours.)
create or replace function public.review_session_open(p_code text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.review_sessions where code = p_code and ended_at is null and started_at > now() - interval '12 hours')
$$;

-- A reviewer adds a comment, or replies in a thread they started.
create or replace function public.review_comment_add(
  p_code text, p_key text, p_name text, p_slug text, p_project text, p_section_id text, p_section_title text,
  p_anchor jsonb, p_body text, p_parent uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare s public.review_sessions; h text; n int; new_id uuid;
begin
  if p_key is null or char_length(p_key) not between 24 and 100 then raise exception 'Something went wrong. Reload the page and try again.'; end if;
  if p_slug is null or p_slug !~ '^[a-z0-9-]{1,80}$' then raise exception 'Unknown page.'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 2000 then raise exception 'A comment needs 1 to 2,000 characters.'; end if;
  if p_anchor is not null and pg_column_size(p_anchor) > 4000 then raise exception 'Unknown place on the page.'; end if;
  select * into s from public.review_sessions where code = p_code and ended_at is null and started_at > now() - interval '12 hours';
  if not found then raise exception 'This session has ended, so comments are closed.'; end if;
  h := public.review_key_hash(p_key);
  select count(*) into n from public.review_comments where session_code = p_code and reviewer_key = h;
  if n >= 200 then raise exception 'That is a lot of comments for one session. Tell the presenter the rest.'; end if;
  if p_parent is not null and not exists (
    select 1 from public.review_comments where id = p_parent and session_code = p_code and parent_id is null and reviewer_key = h
  ) then raise exception 'You can only reply to your own comments.'; end if;
  insert into public.review_comments (session_code, owner, parent_id, reviewer_key, reviewer_name, slug, project, section_id, section_title, anchor, body)
  values (p_code, s.owner, p_parent, h, coalesce(nullif(btrim(left(p_name, 40)), ''), 'Guest'), p_slug, left(p_project, 120),
          left(p_section_id, 120), left(p_section_title, 160), p_anchor, btrim(p_body))
  returning id into new_id;
  return new_id;
end $$;

-- A reviewer's own comments in this session, plus the replies on them. Never anyone else's.
create or replace function public.review_comments_mine(p_code text, p_key text)
returns table (id uuid, parent_id uuid, reviewer_name text, from_owner boolean, slug text, section_id text, section_title text,
               anchor jsonb, body text, resolved boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with mine as (
    select c.id from public.review_comments c
    where c.session_code = p_code and c.reviewer_key = public.review_key_hash(p_key) and char_length(coalesce(p_key, '')) >= 24
  )
  select c.id, c.parent_id, c.reviewer_name, c.from_owner, c.slug, c.section_id, c.section_title, c.anchor, c.body, c.resolved, c.created_at
  from public.review_comments c
  where c.session_code = p_code and (c.id in (select id from mine) or c.parent_id in (select id from mine))
  order by c.created_at
$$;

-- A reviewer takes back one of their own comments.
create or replace function public.review_comment_delete(p_code text, p_key text, p_id uuid) returns void
  language sql security definer set search_path = public as $$
  delete from public.review_comments
  where id = p_id and session_code = p_code and reviewer_key = public.review_key_hash(p_key) and char_length(coalesce(p_key, '')) >= 24
$$;

revoke all on function public.review_comment_add(text, text, text, text, text, text, text, jsonb, text, uuid) from public;
revoke all on function public.review_comments_mine(text, text) from public;
revoke all on function public.review_comment_delete(text, text, uuid) from public;
revoke all on function public.review_session_open(text) from public;
grant execute on function public.review_comment_add(text, text, text, text, text, text, text, jsonb, text, uuid) to anon, authenticated;
grant execute on function public.review_comments_mine(text, text) to anon, authenticated;
grant execute on function public.review_comment_delete(text, text, uuid) to anon, authenticated;
grant execute on function public.review_session_open(text) to anon, authenticated;
