import type { Lektion } from "./schema";

export type Seat = "a" | "b";
export const andra = (s: Seat): Seat => (s === "a" ? "b" : "a");

export type Fas = "redo" | "uppvarmning" | "fraser" | "genomgang1" | "uppdrag1" | "genomgang2" | "uppdrag2" | "avslut";
/** Sekunder per fas. Faser utan tid har ingen klocka. */
export const FASTID: Partial<Record<Fas, number>> = {
  uppvarmning: 120,
  fraser: 210,
  uppdrag1: 270,
  uppdrag2: 240,
  avslut: 60,
};
export const FASNAMN: Record<Fas, string> = {
  redo: "Redo?",
  uppvarmning: "Uppvärmning",
  fraser: "Nya fraser",
  genomgang1: "Hemligt uppdrag",
  uppdrag1: "Hemligt uppdrag",
  genomgang2: "Byt roller",
  uppdrag2: "Byt roller",
  avslut: "Avslut",
};

export type Steg = { fas: Fas } & (
  | { typ: "redo" }
  | { typ: "forhor"; frasId: string; fragar: Seat }
  | { typ: "tips" }
  | { typ: "lyssna"; index: number }
  | { typ: "anvand"; index: number; talar: Seat; ovning: 0 | 1 }
  | { typ: "dialog"; gast: Seat }
  | { typ: "roll"; rond: 0 | 1; gast: Seat }
  | { typ: "uppdrag"; rond: 0 | 1; gast: Seat }
  | { typ: "svar"; rond: 0 | 1; gast: Seat }
  | { typ: "resultat"; rond: 0 | 1; gast: Seat }
  | { typ: "betyg" }
);

/** Första och andra gången tränas hälften av fraserna var. Tredje gången alla, sedan börjar det om. */
export function traningsfraser(lektion: Lektion, korning: number): number[] {
  const alla = lektion.fraser.map((_, i) => i);
  const ids = lektion.omgangar[korning % 3];
  return ids ? alla.filter((i) => ids.includes(lektion.fraser[i].id)) : alla;
}

/** Båda mobilerna räknar fram exakt samma lista. Databasen håller bara reda på numret. */
export function byggSteg(lektion: Lektion, starter: Seat, warmup: string[], korning: number): Steg[] {
  const steg: Steg[] = [{ fas: "redo", typ: "redo" }];
  warmup.forEach((frasId, i) =>
    steg.push({ fas: "uppvarmning", typ: "forhor", frasId, fragar: i % 2 === 0 ? starter : andra(starter) }),
  );
  steg.push({ fas: "fraser", typ: "tips" });
  traningsfraser(lektion, korning).forEach((index, plats) => {
    const forst = plats % 2 === 0 ? starter : andra(starter);
    steg.push({ fas: "fraser", typ: "lyssna", index });
    steg.push({ fas: "fraser", typ: "anvand", index, talar: forst, ovning: 0 });
    steg.push({ fas: "fraser", typ: "anvand", index, talar: andra(forst), ovning: 1 });
  });
  steg.push({ fas: "fraser", typ: "dialog", gast: starter });
  for (const rond of [0, 1] as const) {
    const gast = rond === 0 ? starter : andra(starter);
    const spel: Fas = rond === 0 ? "uppdrag1" : "uppdrag2";
    steg.push({ fas: rond === 0 ? "genomgang1" : "genomgang2", typ: "roll", rond, gast });
    for (const typ of ["uppdrag", "svar", "resultat"] as const) steg.push({ fas: spel, typ, rond, gast });
  }
  steg.push({ fas: "avslut", typ: "betyg" });
  return steg;
}

/** Steg där båda måste trycka innan lektionen går vidare. */
export const kraverBada = (s: Steg) =>
  s.typ === "redo" || s.typ === "lyssna" || s.typ === "tips" || s.typ === "dialog" || s.typ === "roll" || s.typ === "svar" || s.typ === "betyg";

const VIKT = { kunde_inte: 3, osaker: 2, satt: 0 } as const;
export type Betyg = keyof typeof VIKT;

/**
 * Fraser till uppvärmningen: det ni hade svårast för senast kommer först.
 * Första gången finns inga gamla fraser, så då blir det nödfraser.
 */
export function valjUppvarmning(
  betyg: { phrase_id: string; rating: Betyg; created_at: string; user_id: string }[],
  nodIds: string[],
  finns: (id: string) => boolean,
  antal = 4,
): string[] {
  const senaste = new Map<string, (typeof betyg)[number]>();
  for (const b of betyg) {
    const nyckel = `${b.user_id}|${b.phrase_id}`;
    const f = senaste.get(nyckel);
    if (!f || b.created_at > f.created_at) senaste.set(nyckel, b);
  }
  const poang = new Map<string, { vikt: number; nar: string }>();
  for (const b of senaste.values()) {
    if (!finns(b.phrase_id)) continue;
    const p = poang.get(b.phrase_id) ?? { vikt: 0, nar: b.created_at };
    poang.set(b.phrase_id, { vikt: p.vikt + VIKT[b.rating], nar: b.created_at < p.nar ? b.created_at : p.nar });
  }
  const gamla = [...poang.entries()]
    .sort(([ia, a], [ib, b]) => b.vikt - a.vikt || a.nar.localeCompare(b.nar) || ia.localeCompare(ib))
    .map(([id]) => id);
  return [...gamla, ...nodIds.filter((id) => !poang.has(id))].slice(0, antal);
}
