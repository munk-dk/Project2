// Sync-logik der kan importeres i Next.js API-routes.
// Henter afstemninger fra ODA og upsertér til Supabase.
// Kræver SUPABASE_SERVICE_ROLE_KEY i miljøet.

import { createClient } from "@supabase/supabase-js";

const ODA_BASE = process.env.NEXT_PUBLIC_ODA_BASE_URL ?? "https://oda.ft.dk/api";
const PAGE_SIZE = 50;
const MAX_RETRIES = 3;

interface OdaListResponse<T> {
  value: T[];
  "odata.nextLink"?: string;
}

interface OdaAfstemning {
  id: number;
  konklusion?: string | null;
  vedtaget?: boolean | null;
  opdateringsdato?: string | null;
  sagstrinid?: number | null;
  Sagstrin?: {
    id: number;
    sagid?: number | null;
    Sag?: {
      id: number;
      titel: string;
      titelkort?: string | null;
      nummer?: string | null;
    } | null;
  } | null;
  Stemme?: Array<{
    id: number;
    typeid: number;
    aktørid: number;
    afstemningid: number;
    opdateringsdato?: string | null;
    Aktør?: {
      id: number;
      navn: string;
      gruppenavnkort?: string | null;
    } | null;
  }>;
}

async function fetchWithRetry(url: string, attempt = 0): Promise<Response> {
  try {
    const res = await fetch(url, { headers: { accept: "application/json" } });
    if (!res.ok && attempt < MAX_RETRIES) {
      await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)));
      return fetchWithRetry(url, attempt + 1);
    }
    return res;
  } catch (err) {
    if (attempt < MAX_RETRIES) {
      await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)));
      return fetchWithRetry(url, attempt + 1);
    }
    throw err;
  }
}

function buildOdaUrl(skip: number, fromDate: string): string {
  const params = new URLSearchParams({
    "$expand": "Sagstrin/Sag,Stemme/Aktør",
    "$orderby": "opdateringsdato asc",
    "$top": String(PAGE_SIZE),
    "$skip": String(skip),
    "$filter": `opdateringsdato ge datetime'${fromDate}'`,
  });
  return `${ODA_BASE}/Afstemning?${params.toString()}`;
}

export interface SyncResult {
  votings: number;
  votes: number;
  pages: number;
  fromDate: string;
  error?: string;
}

export async function runSync(): Promise<SyncResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      votings: 0,
      votes: 0,
      pages: 0,
      fromDate: "",
      error: "NEXT_PUBLIC_SUPABASE_URL og SUPABASE_SERVICE_ROLE_KEY skal sættes",
    };
  }

  const sb = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Find seneste synced dato for inkrementelt sync.
  const { data: latest } = await sb
    .from("votings")
    .select("opdateringsdato")
    .order("opdateringsdato", { ascending: false })
    .limit(1)
    .maybeSingle();

  let fromDate = "2024-01-01T00:00:00";
  if (latest?.opdateringsdato) {
    // Gå 1 dag tilbage for sikker overlap.
    const d = new Date(latest.opdateringsdato);
    d.setDate(d.getDate() - 1);
    fromDate = d.toISOString().slice(0, 19);
  }

  let totalVotings = 0;
  let totalVotes = 0;
  let page = 0;
  let skip = 0;

  while (true) {
    const url = buildOdaUrl(skip, fromDate);
    console.log(`[sync] Henter side ${page + 1} (skip=${skip}, fra=${fromDate})...`);

    let res: Response;
    try {
      res = await fetchWithRetry(url);
    } catch (err) {
      console.error(`[sync] Fetch fejlede:`, err);
      break;
    }

    if (!res.ok) {
      console.error(`[sync] ODA svarede ${res.status}`);
      break;
    }

    const data = (await res.json()) as OdaListResponse<OdaAfstemning>;
    const batch = data.value ?? [];
    if (batch.length === 0) break;

    // Byg voting-rækker.
    const votingRows = batch.map((v) => ({
      id: v.id,
      case_id: v.Sagstrin?.Sag?.id ?? null,
      case_step_id: v.Sagstrin?.id ?? null,
      case_nummer: v.Sagstrin?.Sag?.nummer ?? null,
      case_titel: v.Sagstrin?.Sag?.titel ?? null,
      case_titelkort: v.Sagstrin?.Sag?.titelkort ?? null,
      konklusion: v.konklusion ?? null,
      vedtaget: v.vedtaget ?? null,
      opdateringsdato: v.opdateringsdato ?? null,
      synced_at: new Date().toISOString(),
    }));

    // Byg vote-rækker.
    const voteRows = batch.flatMap((v) =>
      (v.Stemme ?? []).map((s) => ({
        id: s.id,
        actor_id: s.aktørid,
        voting_id: s.afstemningid,
        type_id: s.typeid,
        party: s.Aktør?.gruppenavnkort ?? null,
        actor_navn: s.Aktør?.navn ?? null,
        opdateringsdato: s.opdateringsdato ?? null,
        synced_at: new Date().toISOString(),
      }))
    );

    // Upsert i chunks af 500 for at holde request-størrelse nede.
    const { error: vErr } = await sb.from("votings").upsert(votingRows, { onConflict: "id" });
    if (vErr) console.error(`[sync] votings upsert fejl:`, vErr.message);

    for (let i = 0; i < voteRows.length; i += 500) {
      const chunk = voteRows.slice(i, i + 500);
      const { error: stErr } = await sb.from("votes").upsert(chunk, { onConflict: "id" });
      if (stErr) console.error(`[sync] votes upsert fejl:`, stErr.message);
    }

    totalVotings += votingRows.length;
    totalVotes += voteRows.length;
    page++;
    skip += batch.length;

    console.log(`[sync] Upsertede ${votingRows.length} votings, ${voteRows.length} votes.`);

    if (batch.length < PAGE_SIZE) break;
  }

  console.log(`[sync] Færdig. ${totalVotings} votings, ${totalVotes} votes, ${page} sider.`);
  return { votings: totalVotings, votes: totalVotes, pages: page, fromDate };
}
