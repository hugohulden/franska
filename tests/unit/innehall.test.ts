import { describe, expect, it } from "vitest";
import { lektioner, nodfraser, siffror, hittaFras } from "../../src/lib/content";
import { bedom, forslag, losningar, summera, type Antal } from "../../src/lib/order";
import { byggSteg, traningsfraser, valjUppvarmning } from "../../src/lib/steps";
import { raknaStreak } from "../../src/lib/streak";
import { resolveForm } from "../../src/lib/form";

describe("innehåll", () => {
  it("har unika fras-id:n", () => {
    const ids = [...nodfraser, ...lektioner.flatMap((l) => l.fraser)].map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("siffrorna är 1–20", () => expect(siffror.map((s) => s.tal)).toEqual([...Array(20)].map((_, i) => i + 1)));
  it("artiga fraser blandar inte tu och vous", () => {
    for (const f of [...nodfraser, ...lektioner.flatMap((l) => l.fraser)]) {
      if (f.tilltal === "vous") expect(f.fr).not.toMatch(/\b(tu|te|toi)\b/i);
      if (f.tilltal === "tu") expect(f.fr).not.toMatch(/\bvous\b/i);
    }
  });
});

for (const l of lektioner)
  for (const v of l.uppdrag.varianter)
    v.ronder.forEach((rond, i) =>
      describe(`${l.id} / ${v.id} / rond ${i + 1}`, () => {
        it("går att lösa", () => expect(losningar(rond).length).toBeGreaterThan(0));
        it("något som gästen vill ha är slut, så gästen måste fråga", () =>
          expect(forslag(rond, true).some((vs) => vs.some((x) => x.slut))).toBe(true));
        it("det går att spräcka budgeten, så priserna spelar roll", () =>
          expect(forslag(rond).some((vs) => summera(vs) > rond.budget)).toBe(true));
        it("facit bedöms som klarat, och slutsåld eller olika svar som missat", () => {
          const antal: Antal = {};
          for (const x of losningar(rond)[0]) antal[x.id] = (antal[x.id] ?? 0) + 1;
          const summa = summera(losningar(rond)[0]);
          expect(bedom(rond, { antal, summa }, { antal, summa }).klarat).toBe(true);
          expect(bedom(rond, { antal, summa: summa + 1 }, { antal, summa }).klarat).toBe(false);
          expect(bedom(rond, { antal: {}, summa }, { antal, summa }).klarat).toBe(false);
        });
      }),
    );

describe("steg", () => {
  const steg = byggSteg(lektioner[0], "a", ["x", "y"], 2);
  it("tränar hälften av fraserna första gången, resten andra och alla tredje", () => {
    for (const l of lektioner) {
      const [a, b, c] = [0, 1, 2].map((k) => traningsfraser(l, k));
      expect(a.length).toBeLessThanOrEqual(3);
      expect([...a, ...b].sort()).toEqual(l.fraser.map((_, i) => i));
      expect(c).toHaveLength(l.fraser.length);
    }
  });
  it("servitören får hjälp att förstå allt gästens guide kan säga", () => {
    for (const { uppdrag: u } of lektioner) {
      const kanda = [...u.personal.guide.kanHora.map((r) => r.fr), ...u.gast.guide.snabba.map((r) => r.fr)];
      for (const o of u.varianter.flatMap((v) => v.ronder.flatMap((r) => r.onskemal)))
        if (!o.vara) expect(kanda.map((x) => x.replace(" sans lait", ""))).toContain(o.fraga.fr.replace(" sans lait", ""));
    }
  });
  it("byter roller mellan ronderna", () => {
    const g = steg.filter((s) => s.typ === "uppdrag").map((s) => s.gast);
    expect(g).toEqual(["a", "b"]);
  });
  it("låter båda säga varje fras", () => {
    lektioner[0].fraser.forEach((_, i) => {
      const t = steg.flatMap((s) => (s.typ === "anvand" && s.index === i ? [s.talar] : []));
      expect(t.sort()).toEqual(["a", "b"]);
    });
  });
});

describe("uppvärmning", () => {
  const nod = nodfraser.map((f) => f.id);
  const finns = (id: string) => !!hittaFras(id);
  const b = (phrase_id: string, rating: "satt" | "osaker" | "kunde_inte", dag = 1, user_id = "u") =>
    ({ phrase_id, rating, user_id, created_at: `2026-01-0${dag}` });
  it("använder nödfraser första gången", () => expect(valjUppvarmning([], nod, finns)).toEqual(nod.slice(0, 4)));
  it("tar svårast först och räknar bara senaste svaret", () => {
    const r = valjUppvarmning(
      [b("cafe-addition", "satt"), b("cafe-lait-dedans", "osaker"), b("cafe-je-voudrais", "kunde_inte"), b("cafe-addition", "kunde_inte", 0)],
      nod, finns);
    expect(r.slice(0, 3)).toEqual(["cafe-je-voudrais", "cafe-lait-dedans", "cafe-addition"]);
  });
});

describe("streak", () => {
  it("räknar dagar", () => expect(raknaStreak(["2026-01-01", "2026-01-02"], "2026-01-02")).toBe(2));
  it("två missade dagar straffar inte", () => {
    expect(raknaStreak(["2026-01-01", "2026-01-04"], "2026-01-07")).toBe(2);
  });
  it("tre missade dagar halverar", () => {
    const d = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"];
    expect(raknaStreak(d, "2026-01-08")).toBe(2);
    expect(raknaStreak([...d, "2026-01-08"], "2026-01-08")).toBe(3);
  });
  it("noll utan övning", () => expect(raknaStreak([], "2026-01-08")).toBe(0));
});

it("väljer rätt böjningsform", () => {
  expect(resolveForm("{Désolé|Désolée}, non", "f")).toBe("Désolée, non");
  expect(resolveForm("{Désolé|Désolée}, non", "m")).toBe("Désolé, non");
});
