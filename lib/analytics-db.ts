// Analytics-funktioner der læser fra Supabase-databasen i stedet for ODA.
// Bruges som primær datakilde; ODA er fallback.

import { createClient } from "@supabase/supabase-js";
import type { OdaVoting, OdaVote } from "./types";
import { agreementMatrix, distinctParties, type AgreementCell } from "./analytics";

function getClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

// Returnerer true hvis der er synkroniserede afstemninger i databasen.
export async function hasDbVotingData(): Promise<boolean> {
  const sb = getClient();
  if (!sb) return false;
  const { count, error } = await sb
    .from("votings")
    .select("id", { count: "exact", head: true });
  return !error && (count ?? 0) > 0;
}

// Henter de nyeste `limit` afstemninger fra DB og returnerer OdaVoting[].
async function dbFetchVotings(limit: number): Promise<OdaVoting[]> {
  const sb = getClient();
  if (!sb) return [];

  const { data: votingRows, error: vErr } = await sb
    .from("votings")
    .select("id, case_id, case_nummer, case_titel, case_titelkort, konklusion, vedtaget, opdateringsdato")
    .order("opdateringsdato", { ascending: false })
    .limit(limit);

  if (vErr || !votingRows?.length) return [];

  const ids = votingRows.map((r) => r.id);

  const { data: voteRows, error: stErr } = await sb
    .from("votes")
    .select("id, voting_id, actor_id, type_id, party, actor_navn, opdateringsdato")
    .in("voting_id", ids);

  if (stErr) console.error("[analytics-db] votes fejl:", stErr.message);

  // Grupper votes per voting_id.
  const votesByVoting = new Map<number, OdaVote[]>();
  for (const row of voteRows ?? []) {
    const list = votesByVoting.get(row.voting_id) ?? [];
    list.push({
      id: row.id,
      typeid: row.type_id,
      afstemningid: row.voting_id,
      aktørid: row.actor_id,
      opdateringsdato: row.opdateringsdato ?? null,
      Aktør: {
        id: row.actor_id,
        navn: row.actor_navn ?? `#${row.actor_id}`,
        typeid: 5,
        gruppenavnkort: row.party ?? null,
      },
    });
    votesByVoting.set(row.voting_id, list);
  }

  return votingRows.map((r) => ({
    id: r.id,
    konklusion: r.konklusion ?? null,
    vedtaget: r.vedtaget ?? null,
    opdateringsdato: r.opdateringsdato ?? null,
    Sagstrin: r.case_id
      ? {
          id: 0,
          sagid: r.case_id,
          Sag: {
            id: r.case_id,
            titel: r.case_titel ?? "",
            titelkort: r.case_titelkort ?? null,
            nummer: r.case_nummer ?? null,
          },
        }
      : null,
    Stemme: votesByVoting.get(r.id) ?? [],
  }));
}

export interface DbMatrixResult {
  cells: AgreementCell[];
  parties: string[];
  votingCount: number;
}

// Beregner enigheds-matrix fra databasen.
export async function dbAgreementMatrix(limit = 300): Promise<DbMatrixResult> {
  const votings = await dbFetchVotings(limit);
  const parties = distinctParties(votings).filter((p) => p !== "UFG");
  const cells = agreementMatrix(votings, parties);
  return { cells, parties, votingCount: votings.length };
}

// Henter afstemninger fra databasen klar til rebel-analyse.
export async function dbRebelVotings(limit = 500): Promise<OdaVoting[]> {
  return dbFetchVotings(limit);
}
