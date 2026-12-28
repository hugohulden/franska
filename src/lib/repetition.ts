import { createEmptyCard, fsrs, Rating, type Card, type Grade } from "ts-fsrs";
import type { Betyg } from "./steps";

/**
 * Repetition med FSRS. Varje person har egna kort, två per fras:
 * "lyssna" (förstå) och "saga" (säga själv).
 * Korta steg är avstängda: ett kort kommer tidigast tillbaka nästa dag.
 * Det du missar får du i stället en gång till i slutet av samma pass.
 */
const f = fsrs({ enable_short_term: false, enable_fuzz: false, request_retention: 0.9 });

export type Sort = "lyssna" | "saga";
export type Kort = { phrase_id: string; kind: Sort; due: string; card: Card; rated_through: string | null };

const GRAD: Record<Betyg, Grade> = { kunde_inte: Rating.Again, osaker: Rating.Hard, satt: Rating.Good };

/** Kort från databasen har datum som text. */
const medDatum = (c: Card): Card => ({
  ...c,
  due: new Date(c.due),
  last_review: c.last_review ? new Date(c.last_review) : undefined,
});

export function repetera(kort: Kort, betyg: Betyg, nu: Date): Kort {
  const card = f.next(medDatum(kort.card), nu, GRAD[betyg]).card;
  return { ...kort, card, due: card.due.toISOString() };
}

const nyttKort = (phrase_id: string, kind: Sort, nu: Date): Kort => ({
  phrase_id, kind, due: nu.toISOString(), card: createEmptyCard(nu), rated_through: null,
});
export const arNytt = (k: Kort) => k.card.reps === 0;

/**
 * Räknar fram vilka kort som behöver skapas eller uppdateras utifrån lektionerna.
 * Går att köra hur många gånger som helst utan att något räknas dubbelt.
 */
export function uppdateraFranLektioner(
  kort: Kort[],
  betyg: { phrase_id: string; rating: Betyg; created_at: string }[],
  nodIds: string[],
  nu: Date,
): Kort[] {
  if (betyg.length === 0) return [];
  const karta = new Map(kort.map((k) => [`${k.phrase_id}|${k.kind}`, k]));
  const andrade = new Map<string, Kort>();
  const satt = (k: Kort) => {
    karta.set(`${k.phrase_id}|${k.kind}`, k);
    andrade.set(`${k.phrase_id}|${k.kind}`, k);
  };
  for (const b of [...betyg].sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at))) {
    const nar = new Date(b.created_at);
    const k = karta.get(`${b.phrase_id}|saga`) ?? nyttKort(b.phrase_id, "saga", nar);
    if (k.rated_through && Date.parse(k.rated_through) >= nar.getTime()) continue;
    const senast = k.card.last_review ? new Date(k.card.last_review).getTime() : 0;
    satt({ ...(senast < nar.getTime() ? repetera(k, b.rating, nar) : k), rated_through: b.created_at });
  }
  for (const id of [...new Set([...betyg.map((b) => b.phrase_id), ...nodIds])]) {
    const lyssna = karta.get(`${id}|lyssna`);
    if (!lyssna) satt(nyttKort(id, "lyssna", nu));
    // Nödfraserna betygsätts inte i lektionen. De får sitt "säga"-kort när du har lyssnat på dem en gång.
    else if (!arNytt(lyssna) && !karta.has(`${id}|saga`)) satt(nyttKort(id, "saga", nu));
  }
  return [...andrade.values()];
}

const dag = (d: Date) => d.toLocaleDateString("sv-SE");
/** Kort som du övade för första gången i dag, utanför lektionen. */
const borjadeIdag = (k: Kort, nu: Date) =>
  k.card.reps === 1 && !k.rated_through && !!k.card.last_review && dag(new Date(k.card.last_review)) === dag(nu);

export const MAX_KORT = 12;
export const MAX_NYA = 4;
export const MAX_SEKUNDER = 300;

/** Dagens pass: förfallna kort först, sedan högst fyra nya per dag. Aldrig samma fras två gånger. */
export function valjPass(kort: Kort[], nu: Date, finns: (id: string) => boolean, nodIds: string[] = []): Kort[] {
  const redo = kort
    .filter((k) => finns(k.phrase_id) && Date.parse(k.due) <= nu.getTime())
    .sort((a, b) =>
      Number(arNytt(a)) - Number(arNytt(b)) ||
      (arNytt(a) ? Number(nodIds.includes(a.phrase_id)) - Number(nodIds.includes(b.phrase_id)) : 0) ||
      Date.parse(a.due) - Date.parse(b.due) ||
      a.phrase_id.localeCompare(b.phrase_id));
  const fraser = new Set<string>();
  const pass: Kort[] = [];
  let nya = kort.filter((k) => borjadeIdag(k, nu)).length;
  for (const k of redo) {
    if (pass.length === MAX_KORT) break;
    if (fraser.has(k.phrase_id) || (arNytt(k) && nya >= MAX_NYA)) continue;
    if (arNytt(k)) nya++;
    fraser.add(k.phrase_id);
    pass.push(k);
  }
  return pass;
}
