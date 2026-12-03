-- "Ask my portfolio" question log for katelynwolfley.design.
-- Visitors' questions are saved so Katelyn knows which answers to write next. Only the question text,
-- which written answer it matched (if any) and how it was asked are kept: no names, emails, IP addresses or browser details.
-- Anyone can add a question (the site uses the public key); only Studio owners can read the list.
-- Safe to run more than once.

create table if not exists public.ask_questions (
  id bigint generated always as identity primary key,
  asked_at timestamptz not null default now(),
  question text not null check (char_length(question) between 1 and 300),
  answer_id text check (answer_id is null or char_length(answer_id) <= 40),
  source text not null default 'typed' check (source in ('typed', 'suggestion', 'chip', 'resume', 'link', 'voice'))
);
alter table public.ask_questions enable row level security;

drop policy if exists "anyone can add a question" on public.ask_questions;
create policy "anyone can add a question" on public.ask_questions for insert to anon, authenticated with check (true);
drop policy if exists "owners read questions" on public.ask_questions;
create policy "owners read questions" on public.ask_questions for select to authenticated using (public.studio_role() = 'owner');

grant insert on public.ask_questions to anon, authenticated;
grant select on public.ask_questions to authenticated;
