-- Politisk Radar - cache-skema for ODA-data.
-- Kør denne i Supabase SQL Editor efter projektet er oprettet.

create table if not exists public.members (
  id bigint primary key,
  navn text not null,
  fornavn text,
  efternavn text,
  party text,
  biografi text,
  startdato timestamptz,
  slutdato timestamptz,
  opdateringsdato timestamptz,
  synced_at timestamptz not null default now()
);

create index if not exists members_party_idx on public.members (party);
create index if not exists members_navn_idx on public.members using gin (to_tsvector('simple', navn));

create table if not exists public.cases (
  id bigint primary key,
  titel text not null,
  titelkort text,
  resume text,
  nummer text,
  tags text[] default '{}',
  opdateringsdato timestamptz,
  synced_at timestamptz not null default now()
);

create index if not exists cases_tags_idx on public.cases using gin (tags);
create index if not exists cases_titel_idx on public.cases using gin (to_tsvector('simple', titel));

create table if not exists public.votes (
  id bigint primary key,
  actor_id bigint not null,
  voting_id bigint not null,
  type_id smallint not null,
  opdateringsdato timestamptz,
  synced_at timestamptz not null default now()
);

create index if not exists votes_actor_idx on public.votes (actor_id);
create index if not exists votes_voting_idx on public.votes (voting_id);

-- Tillad offentlig læseadgang via anon-rolle.
alter table public.members enable row level security;
alter table public.cases enable row level security;
alter table public.votes enable row level security;

do $$ begin
  create policy "Public read members" on public.members for select using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "Public read cases" on public.cases for select using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "Public read votes" on public.votes for select using (true);
exception when duplicate_object then null; end $$;

-- Ny tabel: afstemninger (votings) med sag-metadata denormaliseret for hurtige opslag.
create table if not exists public.votings (
  id bigint primary key,
  case_id bigint,
  case_step_id bigint,
  case_nummer text,
  case_titel text,
  case_titelkort text,
  konklusion text,
  vedtaget boolean,
  opdateringsdato timestamptz,
  synced_at timestamptz not null default now()
);

create index if not exists votings_dato_idx on public.votings (opdateringsdato desc);
create index if not exists votings_case_idx on public.votings (case_id);

-- Udvid votes med parti og navn (denormaliseret fra Aktør på sync-tidspunktet).
alter table public.votes add column if not exists party text;
alter table public.votes add column if not exists actor_navn text;

alter table public.votings enable row level security;

do $$ begin
  create policy "Public read votings" on public.votings for select using (true);
exception when duplicate_object then null; end $$;
