import { groupMedicines, searchMedicine } from "./medicine";
import type { MedicineGroupData } from "./types";

// Kurateret liste af ofte købt medicin hvor der typisk er mærkbar prisforskel
// mellem originalpræparat og generiske alternativer. Brug den aktive stofnavn
// (ikke mærkevaren) så søgningen rammer bredt.
export interface PopularMedicine {
  key: string;
  titel: string;
  indikation: string;
  search: string;
}

export const POPULAR_MEDICINES: PopularMedicine[] = [
  {
    key: "paracetamol",
    titel: "Panodil / Pinex / Paracetamol",
    indikation: "Smerter og feber",
    search: "Paracetamol",
  },
  {
    key: "ibuprofen",
    titel: "Ibuprofen",
    indikation: "Smerter og betændelse",
    search: "Ibuprofen",
  },
  {
    key: "simvastatin",
    titel: "Simvastatin",
    indikation: "Forhøjet kolesterol",
    search: "Simvastatin",
  },
  {
    key: "metformin",
    titel: "Metformin",
    indikation: "Type 2-diabetes",
    search: "Metformin",
  },
  {
    key: "omeprazol",
    titel: "Omeprazol",
    indikation: "Mavesyre og halsbrand",
    search: "Omeprazol",
  },
  {
    key: "losartan",
    titel: "Losartan",
    indikation: "Forhøjet blodtryk",
    search: "Losartan",
  },
];

/**
 * Find den gruppe med størst besparelse for et givet stofnavn. Returnerer
 * null hvis vi ikke kunne finde en gruppe med reel prisforskel (>= 1 kr).
 */
export async function fetchTopSavingGroup(
  name: string,
): Promise<MedicineGroupData | null> {
  try {
    const results = await searchMedicine(name);
    if (results.length === 0) return null;
    const groups = groupMedicines(results);
    // groupMedicines sorterer allerede faldende efter maxBesparelseKr
    const top = groups[0];
    if (!top || top.maxBesparelseKr < 1) return null;
    return top;
  } catch {
    return null;
  }
}
