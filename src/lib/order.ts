import type { Onskemal, Rond, Vara } from "./schema";

/** Antal av varje vara, t.ex. { creme: 1, the: 1 } */
export type Antal = Record<string, number>;
export type Svar = { antal: Antal; summa: number };
export type Resultat = {
  sammaSvar: boolean;
  summa: number;
  summaRatt: boolean;
  inomBudget: boolean;
  allaOnskemal: boolean;
  slutVaror: Vara[];
  klarat: boolean;
};

export function passar(v: Vara, o: Onskemal): boolean {
  if (o.vara && v.id !== o.vara) return false;
  if (o.kategori && v.kategori !== o.kategori) return false;
  if (o.har?.some((e) => !v.egenskaper.includes(e))) return false;
  if (o.inte?.some((e) => v.egenskaper.includes(e))) return false;
  return true;
}

/** Kan varje önskemål få en egen vara ur beställningen? */
export function uppfyller(varor: Vara[], onskemal: Onskemal[]): boolean {
  if (onskemal.length === 0) return true;
  const [forsta, ...resten] = onskemal;
  return varor.some(
    (v, i) => passar(v, forsta) && uppfyller(varor.filter((_, j) => j !== i), resten),
  );
}

export function lista(rond: Rond, antal: Antal): Vara[] {
  return rond.meny.flatMap((v) => Array<Vara>(antal[v.id] ?? 0).fill(v));
}

export const summera = (varor: Vara[]) => varor.reduce((s, v) => s + v.pris, 0);

export function bedom(rond: Rond, gast: Svar, personal: Svar): Resultat {
  const varor = lista(rond, personal.antal);
  const summa = summera(varor);
  const sammaSvar = rond.meny.every((v) => (gast.antal[v.id] ?? 0) === (personal.antal[v.id] ?? 0));
  const summaRatt = gast.summa === summa && personal.summa === summa;
  const inomBudget = summa <= rond.budget;
  const allaOnskemal = uppfyller(varor, rond.onskemal);
  const slutVaror = rond.meny.filter((v) => v.slut && (personal.antal[v.id] ?? 0) > 0);
  return {
    sammaSvar,
    summa,
    summaRatt,
    inomBudget,
    allaOnskemal,
    slutVaror,
    klarat: sammaSvar && summaRatt && inomBudget && allaOnskemal && slutVaror.length === 0,
  };
}

/** Alla sätt att välja exakt en vara per önskemål. Används i testerna och för att visa ett facit. */
export function forslag(rond: Rond, medSlut = false): Vara[][] {
  const val = rond.onskemal.map((o) => rond.meny.filter((v) => (medSlut || !v.slut) && passar(v, o)));
  return val.reduce<Vara[][]>((acc, vs) => acc.flatMap((a) => vs.map((v) => [...a, v])), [[]]);
}
export const losningar = (rond: Rond) => forslag(rond).filter((vs) => summera(vs) <= rond.budget);
