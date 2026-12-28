-- Learning posts: a one-line summary (shown in the feed) and saved moments in a video (time + note).
-- Safe to run more than once.

alter table public.learning_posts add column if not exists summary text check (char_length(summary) <= 280);
alter table public.learning_posts add column if not exists moments jsonb not null default '[]'::jsonb;

-- The public feed returns the new fields too (its columns changed, so it is replaced).
drop function if exists public.learning_feed();
create function public.learning_feed()
returns table (id uuid, url text, kind text, title text, summary text, source text, thumb_url text, topic text, learned_on date,
               moments jsonb, learned text, thoughts text, practice text, practice_image text, practice_caption text, minutes bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.url, p.kind, p.title, p.summary, p.source, p.thumb_url, p.topic, p.learned_on, p.moments, p.learned, p.thoughts, p.practice,
         p.practice_image, p.practice_caption, coalesce((select sum(s.minutes) from public.learning_sessions s where s.post_id = p.id), 0)
  from public.learning_posts p where p.published order by p.learned_on desc, p.created_at desc;
$$;
revoke all on function public.learning_feed() from public;
-- Private for now (Dec 28): only Katelyn, signed in, can call it. To open it to the public Learning page, grant it to anon again.
revoke execute on function public.learning_feed() from anon;
grant execute on function public.learning_feed() to authenticated;
