import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

// Kräver lokal Supabase: npx supabase start
const URL = "http://127.0.0.1:54321";
const KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

async function person(namn: string) {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `${namn}-${crypto.randomUUID()}@example.com`, password: "hemligt123" });
  if (error) throw error;
  await c.from("profiles").insert({ id: data.user!.id, name: namn, form: "f" });
  return { c, id: data.user!.id };
}
type P = Awaited<ReturnType<typeof person>>;
const adv = (c: SupabaseClient, id: string, step: number, target: number, fas = "fraser", extra = {}) =>
  c.rpc("advance_step", { p_session: id, p_step: step, p_target: target, p_next_phase: fas, ...extra });

let a: P, b: P, x: P, sid: string;
beforeAll(async () => {
  [a, b, x] = await Promise.all([person("Anna"), person("Bo"), person("Inkraktare")]);
});

describe("ihopparning", () => {
  it("kräver partner innan lektion", async () => {
    const { error } = await a.c.rpc("start_lesson", { p_lesson_id: "l", p_warmup: [] });
    expect(error?.message).toContain("inget_par");
  });
  it("nekar fel kod och egen kod, kopplar även om båda skapat kod", async () => {
    const { data: kod } = await a.c.rpc("create_couple");
    await b.c.rpc("create_couple");
    expect(kod).toMatch(/^[A-Z2-9]{6}$/);
    expect((await b.c.rpc("join_couple", { p_code: "XXXXXX" })).error?.message).toContain("fel_kod");
    expect((await a.c.rpc("join_couple", { p_code: kod })).error?.message).toContain("egen_kod");
    expect((await b.c.rpc("join_couple", { p_code: ` ${String(kod).toLowerCase()} ` })).error).toBeNull();
    // Koden är förbrukad, och paret är låst.
    expect((await x.c.rpc("join_couple", { p_code: kod })).error?.message).toContain("fel_kod");
    expect((await a.c.rpc("create_couple")).error?.message).toContain("redan_ihopkopplad");
  });
});

describe("lektion", () => {
  it("båda startar samtidigt men får samma lektion", async () => {
    const r = await Promise.all([a, b].map((p) => p.c.rpc("start_lesson", { p_lesson_id: "l", p_warmup: ["w"] })));
    expect(r[0].data.id).toBe(r[1].data.id);
    sid = r[0].data.id;
  });
  it("väntar in båda, och samma person två gånger räcker inte", async () => {
    const e = { p_need_both: true };
    expect((await adv(a.c, sid, 0, 1, "fraser", e)).data.step).toBe(0);
    expect((await adv(a.c, sid, 0, 1, "fraser", e)).data.step).toBe(0);
    expect((await adv(b.c, sid, 0, 1, "fraser", e)).data.step).toBe(1);
  });
  it("samtidiga tryck går bara ett steg", async () => {
    await Promise.all([a, b, a, b].map((p) => adv(p.c, sid, 1, 2)));
    const { data } = await a.c.from("lesson_sessions").select("step").eq("id", sid).single();
    expect(data!.step).toBe(2);
  });
  it("kan inte hoppa flera steg", async () => {
    expect((await adv(a.c, sid, 2, 9)).error?.message).toContain("ogiltigt_steg");
  });
  it("båda svaren sparas även när de skickas samtidigt", async () => {
    await Promise.all([
      adv(a.c, sid, 2, 3, "fraser", { p_need_both: true, p_answer: { n: 1 } }),
      adv(b.c, sid, 2, 3, "fraser", { p_need_both: true, p_answer: { n: 2 } }),
    ]);
    const { data } = await a.c.from("lesson_sessions").select("step,answers").eq("id", sid).single();
    expect(data).toEqual({ step: 3, answers: { "2": { a: { n: 1 }, b: { n: 2 } } } });
  });
  it("klockan fortsätter i samma fas, startar om i ny fas och står still i paus", async () => {
    const f0 = (await a.c.from("lesson_sessions").select("phase_started_at").eq("id", sid).single()).data!.phase_started_at;
    expect((await adv(a.c, sid, 3, 4)).data.phase_started_at).toBe(f0);
    const f1 = (await adv(a.c, sid, 4, 5, "uppdrag1")).data.phase_started_at;
    expect(Date.parse(f1)).toBeGreaterThan(Date.parse(f0));
    await a.c.rpc("set_paused", { p_session: sid, p_paused: true });
    expect((await adv(b.c, sid, 5, 6)).data.step).toBe(5);
    await new Promise((r) => setTimeout(r, 1100));
    const f2 = (await b.c.rpc("set_paused", { p_session: sid, p_paused: false })).data.phase_started_at;
    expect(Date.parse(f2) - Date.parse(f1)).toBeGreaterThan(1000);
  });
  it("betygen är personliga och streakdagen sparas en gång", async () => {
    await a.c.rpc("save_ratings", { p_session: sid, p_ratings: { f1: "satt" } });
    await b.c.rpc("save_ratings", { p_session: sid, p_ratings: { f1: "kunde_inte" } });
    const { data } = await a.c.from("phrase_ratings").select("user_id,rating");
    expect(data).toHaveLength(2);
    expect(data).toContainEqual({ user_id: a.id, rating: "satt" });
    expect((await adv(a.c, sid, 5, 6, "avslut", { p_finish: true })).data.status).toBe("completed");
    expect((await b.c.from("practice_days").select("day")).data).toHaveLength(1);
    const ny = (await b.c.rpc("start_lesson", { p_lesson_id: "l", p_warmup: [] })).data;
    expect([ny.run_number, ny.starter_seat]).toEqual([1, "b"]);
    sid = ny.id;
  });
});

describe("säkerhet", () => {
  const tabeller = ["profiles", "couples", "couple_members", "lesson_sessions", "phrase_ratings", "practice_days", "review_cards", "review_logs"];
  it("en annan inloggad person ser ingenting", async () => {
    for (const t of tabeller) {
      const { data, error } = await x.c.from(t).select("*");
      expect(error, t).toBeNull();
      expect(data!.filter((r) => r.id !== x.id), t).toEqual([]);
    }
    expect((await adv(x.c, sid, 0, 1)).error?.message).toContain("ingen_lektion");
    expect((await x.c.rpc("save_ratings", { p_session: sid, p_ratings: { f: "satt" } })).error?.message).toContain("ingen_lektion");
    await x.c.rpc("abandon_lesson", { p_session: sid });
    expect((await a.c.from("lesson_sessions").select("status").eq("id", sid).single()).data!.status).toBe("active");
  });
  it("utan inloggning går inget att läsa eller köra", async () => {
    const anon = createClient(URL, KEY, { auth: { persistSession: false } });
    for (const t of tabeller) expect((await anon.from(t).select("*")).error, t).not.toBeNull();
    for (const f of ["create_couple", "sync_state"]) expect((await anon.rpc(f)).error, f).not.toBeNull();
  });
  it("det går inte att skriva förbi funktionerna", async () => {
    expect((await a.c.from("lesson_sessions").update({ step: 50 }).eq("id", sid)).error).not.toBeNull();
    expect((await x.c.from("couple_members").insert({ couple_id: crypto.randomUUID(), user_id: x.id, seat: "b" })).error).not.toBeNull();
    await a.c.from("profiles").update({ name: "Hackad" }).eq("id", b.id);
    expect((await b.c.from("profiles").select("name").eq("id", b.id).single()).data!.name).toBe("Bo");
  });
  it("repetitionskorten är privata, även för partnern", async () => {
    const kort = { phrase_id: "f1", kind: "saga", due: new Date().toISOString(), card: { reps: 0 } };
    expect((await a.c.from("review_cards").insert(kort)).error).toBeNull();
    const ny = { p_phrase: "f1", p_kind: "saga", p_rating: "satt", p_due: "2030-01-01T00:00:00Z", p_card: { reps: 1 } };
    expect((await a.c.rpc("save_review", ny)).error).toBeNull();
    expect((await b.c.rpc("save_review", ny)).error?.message).toContain("inget_kort");
    expect((await b.c.from("review_cards").select("*")).data).toEqual([]);
    expect((await b.c.from("review_logs").select("*")).data).toEqual([]);
    expect((await b.c.from("review_cards").insert({ ...kort, user_id: a.id })).error).not.toBeNull();
    expect((await a.c.from("review_cards").select("card")).data).toEqual([{ card: { reps: 1 } }]);
    expect((await a.c.from("review_logs").select("rating")).data).toEqual([{ rating: "satt" }]);
  });
});
