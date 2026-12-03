#!/usr/bin/env tsx
// Standalone CLI-wrapper til ODA → Supabase sync.
// Kør med: npm run sync  (eller: tsx scripts/sync-oda.ts)
// Kræver: SUPABASE_SERVICE_ROLE_KEY i .env.local eller miljøet.

// Prøv at loade .env.local hvis variabler ikke allerede er sat.
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
  try {
    // dotenv er kun devDependency – ok at fejle i prod
    const { config } = await import("dotenv");
    config({ path: ".env.local" });
    config({ path: ".env" });
  } catch {
    // dotenv ikke tilgængeligt – fortsæt med process.env
  }
}

import { runSync } from "../lib/sync.js";

const result = await runSync();

if (result.error) {
  console.error(`[sync] FEJL: ${result.error}`);
  process.exit(1);
}

console.log(
  `[sync] Resultat: ${result.votings} votings, ${result.votes} votes, ${result.pages} sider fra ${result.fromDate}`,
);
