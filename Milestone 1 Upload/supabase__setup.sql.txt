-- Run once in the SQL Editor of a fresh MVP project.
begin;

create table public.words (
  id integer generated always as identity primary key,
  hanzi text not null check (btrim(hanzi) <> ''),
  pinyin text not null check (btrim(pinyin) <> ''),
  english text not null check (btrim(english) <> ''),
  created_at timestamptz not null default now(),
  unique (hanzi, pinyin)
);

alter table public.words enable row level security;
revoke all on public.words from public, anon, authenticated;
grant select, insert on public.words to service_role;
grant usage on sequence public.words_id_seq to service_role;

-- Reserve private storage for the word audio introduced in Milestone 2.
insert into storage.buckets (id, name, public)
values ('word-audio', 'word-audio', false);

commit;
