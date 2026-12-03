# Politisk Radar

Et gratis, åbent værktøj der gør Folketingets afstemningsdata tilgængeligt for
alle danskere. Søg en politiker og se hvordan de har stemt. Søg et emne og se
hvor partierne står.

## Stack

- **Next.js 14** (App Router, React Server Components)
- **TypeScript** i strict-mode
- **Tailwind CSS** til styling
- **Supabase** (PostgreSQL) til caching af ODA-responses
- **Vercel** til deploy

## Datakilde

Alt data kommer fra [Folketingets Åbne Data (ODA)](https://oda.ft.dk/Help).
Ingen API-nøgle er påkrævet. Vigtige endpoints der bruges:

- `GET /Aktør?$filter=typeid eq 5` – folketingsmedlemmer
- `GET /Stemme?$filter=aktørid eq {id}&$expand=Afstemning` – stemmer pr. politiker
- `GET /Afstemning?$expand=Stemme,Sag` – afstemninger med individuelle stemmer
- `GET /Sag` – sager og lovforslag

## Kør lokalt

```bash
npm install
cp .env.example .env.local
# udfyld Supabase-variablerne i .env.local
npm run dev
```

Appen kører nu på http://localhost:3000. Hvis Supabase ikke er konfigureret
fungerer appen stadig – den henter bare direkte fra ODA uden caching.

## Miljøvariabler

| Variabel | Beskrivelse |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL til dit Supabase projekt, fx `https://abc.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon-nøglen fra Supabase (Project Settings → API) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key – bruges kun af sync-job (aldrig eksponeret klient-side) |
| `CRON_SECRET` | Valgfrit. Beskytter `/api/cron/sync` mod uautoriserede kald |
| `NEXT_PUBLIC_ODA_BASE_URL` | Valgfrit. Default `https://oda.ft.dk/api` |

## Supabase setup

1. Opret et projekt på [supabase.com](https://supabase.com).
2. Kør `supabase/schema.sql` i SQL Editor – den opretter `members`, `cases`,
   `votes` og `votings` med indeks og read-only RLS policies.
3. Kopiér URL + anon key til `.env.local`.

## Sync-job (ODA → Supabase)

Sync-jobbet henter afstemninger fra ODA og gemmer dem i `votings`/`votes`
tabellerne. Analytics-siderne (matrix og rebeller) bruger DB som primær kilde
og falder tilbage til direkte ODA-kald hvis DB er tom.

### Kør sync manuelt

```bash
# Tilføj service role key til .env.local:
# SUPABASE_SERVICE_ROLE_KEY=sb_secret_...

npm run sync
# [sync] Henter side 1 (skip=0, fra=2024-01-01T00:00:00)...
# [sync] Færdig. 1234 votings, 98765 votes, 25 sider.
```

### Automatisk sync

**GitHub Actions** (`.github/workflows/sync.yml`): kører dagligt kl. 04:00 UTC.
Tilføj disse secrets i repo Settings → Secrets and variables → Actions:

| Secret | Beskrivelse |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Din Supabase projekt-URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon-nøglen |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key |

**Vercel Cron** (alternativt): aktivér `GET /api/cron/sync` i `vercel.json` og
sæt `CRON_SECRET` som env-variabel i Vercel-projektet.

Typer ligger i `lib/database.types.ts`. Regenerér dem hvis skemaet ændres:

```bash
npx supabase gen types typescript --project-id <id> > lib/database.types.ts
```

## Projektstruktur

```
app/
  page.tsx                   # forside med søg og seneste afstemninger
  politiker/[id]/page.tsx    # politikerprofil
  afstemning/[id]/page.tsx   # detaljeret afstemning
  emne/[slug]/page.tsx       # emneside (fase 2)
  sog/page.tsx               # søgeresultater
components/
  SearchBar.tsx
  PoliticianCard.tsx
  VoteList.tsx
  PartyVoteBar.tsx
  StatsGrid.tsx
  PartyComparisonTable.tsx
lib/
  oda.ts                     # typed ODA-klient
  supabase.ts                # Supabase-klient
  cache.ts                   # cache helpers
  parties.ts                 # partifarver og aliaser
  types.ts                   # delte typer
supabase/
  schema.sql                 # databaseskema
```

## Caching-strategi

- **ISR**: alle sider har `revalidate = 3600` (1 time) så de kan serveres
  statisk men stadig holdes friske.
- **Supabase**: politikere caches i `members` med 24-timers TTL. Sager lagres
  i `cases` med udledte tags. En daglig sync-job er et naturligt næste skridt.
- **Fallback**: appen virker uden Supabase – `getSupabase()` returnerer `null`
  og lag lag aktiveres aldrig.

## Fase 2 – emnesøgning

Strukturen er på plads:

- `cases.tags` som `text[]` + GIN-indeks for hurtig tag-lookup
- `/emne/[slug]` ruten er klar og viser sager + afstemninger
- `PartyComparisonTable` er færdig og forbundet – den venter kun på at
  `votes`-tabellen bliver fyldt med aktør+parti information via et
  sync-job (næste PR).

## Deploy til Vercel

1. Push repo'et til GitHub.
2. Importér det i Vercel.
3. Tilføj env-variablerne (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
4. Deploy. `vercel.json` sætter region til Stockholm (`arn1`).

## Licens & attribution

Data © Folketinget, leveret under åbne licensbetingelser. Se
<https://oda.ft.dk/Help>. Politisk Radar er et uafhængigt værktøj uden
tilknytning til Folketinget.
