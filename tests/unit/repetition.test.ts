import { describe, expect, it } from "vitest";
import { arNytt, MAX_KORT, MAX_NYA, repetera, uppdateraFranLektioner, valjPass, type Kort } from "../../src/lib/repetition";
import type { Betyg } from "../../src/lib/steps";

const D = 86_400_000;
const t0 = new Date("2026-01-01T10:00:00Z");
const om = (dagar: number) => new Date(t0.getTime() + dagar * D);
const dagar = (k: Kort, fran: Date) => (Date.parse(k.due) - fran.getTime()) / D;
const b = (phrase_id: string, rating: Betyg, nar = t0) => ({ phrase_id, rating, created_at: nar.toISOString() });
const saga = (ks: Kort[], id: string) => ks.find((k) => k.phrase_id === id && k.kind === "saga")!;
/** Samma resa som genom databasen: allt blir text och tillbaka. */
const db = (ks: Kort[]) => JSON.parse(JSON.stringify(ks)) as Kort[];
const slaIhop = (gamla: Kort[], nya: Kort[]) => [...gamla.filter((g) => !nya.some((n) => n.phrase_id === g.phrase_id && n.kind === g.kind)), ...nya];
const alla = () => true;

describe("schemat", () => {
  const ks = db(uppdateraFranLektioner([], [b("a", "satt"), b("b", "osaker"), b("c", "kunde_inte")], ["nod"], t0));
  it("det svåra kommer tillbaka först, men tidigast nästa dag", () => {
    const [s, o, k] = ["a", "b", "c"].map((id) => dagar(saga(ks, id), t0));
    expect(k).toBeGreaterThanOrEqual(1);
    expect(k).toBeLessThanOrEqual(o);
    expect(o).toBeLessThan(s);
  });
  it("avståndet växer när det går bra och krymper när man missar", () => {
    let k = saga(ks, "a");
    let nu = t0, forra = 0;
    for (let i = 0; i < 4; i++) {
      const d = dagar(k, nu);
      expect(d).toBeGreaterThan(forra);
      forra = d;
      nu = new Date(k.due);
      k = db([repetera(k, "satt", nu)])[0];
    }
    expect(dagar(repetera(k, "kunde_inte", new Date(k.due)), new Date(k.due))).toBeLessThan(forra);
  });
  it("samma betyg räknas aldrig två gånger, men ett nytt betyg räknas", () => {
    const betyg = [b("a", "satt"), b("b", "osaker"), b("c", "kunde_inte")];
    expect(uppdateraFranLektioner(ks, betyg, ["nod"], om(1))).toEqual([]);
    const nya = uppdateraFranLektioner(ks, [...betyg, b("a", "kunde_inte", om(1))], ["nod"], om(1));
    expect(nya.map((k) => `${k.phrase_id}|${k.kind}`)).toEqual(["a|saga"]);
  });
  it("ett gammalt betyg skriver inte över en senare egen övning", () => {
    const ovat = repetera(saga(ks, "c"), "satt", om(2));
    const nya = uppdateraFranLektioner(slaIhop(ks, [ovat]), [b("c", "kunde_inte", om(1))], [], om(3));
    expect(saga(nya, "c").due).toBe(ovat.due);
  });
  it("utan lektioner finns inga kort", () => expect(uppdateraFranLektioner([], [], ["nod"], t0)).toEqual([]));
  it("nödfraser får säga-kort först när man har lyssnat", () => {
    expect(saga(ks, "nod")).toBeUndefined();
    const l = repetera(ks.find((k) => k.phrase_id === "nod")!, "satt", t0);
    expect(saga(uppdateraFranLektioner(slaIhop(ks, [l]), [b("a", "satt")], ["nod"], om(1)), "nod")).toBeDefined();
  });
});

describe("passet", () => {
  const manga = db(uppdateraFranLektioner([], Array.from({ length: 30 }, (_, i) => b(`f${i}`, "kunde_inte")), ["nod"], t0));
  it("håller sig till högst 12 kort, 4 nya och en gång per fras", () => {
    const pass = valjPass(manga, om(3), alla);
    expect(pass).toHaveLength(MAX_KORT);
    expect(new Set(pass.map((k) => k.phrase_id)).size).toBe(MAX_KORT);
    const nya = valjPass(manga, t0, alla);
    expect(nya).toHaveLength(MAX_NYA);
    expect(nya.every(arNytt)).toBe(true);
  });
  it("nya kort räknas per dag, inte per pass", () => {
    // "satt" gör att säga-korten väntar längre än en dag, så bara nya kort är aktuella.
    const start = db(uppdateraFranLektioner([], Array.from({ length: 10 }, (_, i) => b(`g${i}`, "satt")), [], t0));
    const klara = valjPass(start, t0, alla).map((k) => repetera(k, "satt", t0));
    const efter = db(slaIhop(start, klara));
    expect(valjPass(efter, new Date(t0.getTime() + 3600_000), alla)).toEqual([]);
    expect(valjPass(efter, om(1), alla).filter(arNytt)).toHaveLength(MAX_NYA);
  });
  it("lektionens fraser går före nödfraser, och borttagna fraser hoppas över", () => {
    const ks = uppdateraFranLektioner([], [b("z", "satt")], ["nod"], t0);
    expect(valjPass(ks, t0, alla, ["nod"]).map((k) => k.phrase_id)).toEqual(["z", "nod"]);
    expect(valjPass(ks, t0, (id) => id !== "z").map((k) => k.phrase_id)).toEqual(["nod"]);
  });
  it("två veckors daglig övning: kort försvinner och kommer tillbaka", () => {
    let ks = db(uppdateraFranLektioner([], ["a", "b", "c"].map((x) => b(x, "osaker")), [], t0));
    const langd: number[] = [];
    for (let d = 0; d < 14; d++) {
      const pass = valjPass(ks, om(d), alla);
      langd.push(pass.length);
      ks = db(slaIhop(ks, pass.map((k) => repetera(k, "satt", om(d)))));
    }
    expect(langd[0]).toBe(3);
    expect(langd).toContain(0);
    expect(langd.slice(3).some((n) => n > 0)).toBe(true);
  });
});
