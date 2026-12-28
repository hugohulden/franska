-- Etapp 3: hur mycket hjälp var och en vill ha, och repetitionskort per person.

alter table public.profiles add column stod text not null default 'mycket' check (stod in ('mycket', 'mindre'));

create table public.review_cards (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  phrase_id text not null check (char_length(phrase_id) <= 80),
  kind text not null check (kind in ('lyssna', 'saga')),
  due timestamptz not null,
  card jsonb not null check (pg_column_size(card) < 2000),
  -- Till och med vilket lektionsbetyg kortet är uppdaterat.
  rated_through timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, phrase_id, kind)
);

create table public.review_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  phrase_id text not null,
  kind text not null check (kind in ('lyssna', 'saga')),
  rating text not null check (rating in ('satt', 'osaker', 'kunde_inte')),
  reviewed_at timestamptz not null default now()
);
create index review_logs_by_user on public.review_logs (user_id, reviewed_at desc);

alter table public.review_cards enable row level security;
alter table public.review_logs enable row level security;
create policy "bara egna kort" on public.review_cards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "läs egen historik" on public.review_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "skriv egen historik" on public.review_logs for insert to authenticated
  with check (user_id = (select auth.uid()));

revoke all on public.review_cards, public.review_logs from anon, authenticated;
grant select, insert, update on public.review_cards to authenticated;
grant select, insert on public.review_logs to authenticated;

-- Sparar kortet och historiken tillsammans, med samma säkerhetsregler som ovan.
create function public.save_review(p_phrase text, p_kind text, p_rating text, p_due timestamptz, p_card jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  update public.review_cards set card = p_card, due = p_due, updated_at = now()
    where user_id = auth.uid() and phrase_id = p_phrase and kind = p_kind;
  if not found then raise exception 'inget_kort'; end if;
  insert into public.review_logs (phrase_id, kind, rating) values (p_phrase, p_kind, p_rating);
end $$;
revoke execute on function public.save_review(text, text, text, timestamptz, jsonb) from public, anon;
grant execute on function public.save_review(text, text, text, timestamptz, jsonb) to authenticated;
