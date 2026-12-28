"use client";
import { useCallback, useEffect, useState } from "react";
import { db, konfigurerad, type Betygsrad, type Profil } from "../lib/supabase";
import { hittaFras, lektioner, nodfraser } from "../lib/content";
import { idagISverige, raknaStreak } from "../lib/streak";
import { valjUppvarmning, type Seat } from "../lib/steps";
import { useLive } from "../lib/useLive";
import { felText, type Session } from "../lib/supabase";
import { LoggaIn, ParaIhop, SkapaProfil } from "./Start";
import { Klart, Lektionsvy } from "./Lektionsvy";
import { EgenOvning, usePass } from "./EgenOvning";
import type { Stod } from "../lib/supabase";
import type { Kort } from "../lib/repetition";
import { useNyVersion } from "../lib/version";
import { Fel, Knapp, Skarm } from "./ui";

const Laddar = ({ text = "Laddar …" }) => (
  <Skarm><p className="my-auto text-center text-xl text-dov" role="status">{text}</p></Skarm>
);

export function App() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, s) => setUserId(s?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!konfigurerad) return <Laddar text="Appen är inte kopplad till Supabase än. Följ KOM-IGANG.md." />;
  if (userId === undefined) return <Laddar />;
  if (userId === null) return <LoggaIn />;
  return <Inloggad key={userId} userId={userId} />;
}

function Inloggad({ userId }: { userId: string }) {
  const live = useLive(userId);
  const [jag, setJag] = useState<Profil | null | undefined>(undefined);
  const [ovar, setOvar] = useState<Kort[] | null>(null);
  const [par, setPar] = useState<{ partner: Profil; seat: Seat } | null>(null);

  useEffect(() => {
    if (jag) return;
    const hamta = async () => {
      const { data, error } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (!error) setJag(data as Profil | null);
    };
    void hamta();
    if (jag === null) return;
    const t = setInterval(hamta, 3000); // försök igen om nätet saknades vid start
    return () => clearInterval(t);
  }, [jag, userId]);

  // Partnern kan ha gått med innan namnet är sparat, så vi frågar tills det finns.
  useEffect(() => {
    if (live.medlemmar !== 2 || par) return;
    const hamta = async () => {
      const [m, p] = await Promise.all([
        db.from("couple_members").select("user_id,seat"),
        db.from("profiles").select("*").neq("id", userId),
      ]);
      const min = m.data?.find((x) => x.user_id === userId);
      const partner = p.data?.[0] as Profil | undefined;
      if (min && partner) setPar({ seat: min.seat as Seat, partner });
    };
    void hamta();
    const t = setInterval(hamta, 3000);
    return () => clearInterval(t);
  }, [live.medlemmar, par, userId]);

  // Startar partnern en lektion mitt i den egna övningen avslutas övningen. Svaren är redan sparade.
  const lektionPagar = live.session?.status === "active";
  useEffect(() => {
    if (lektionPagar) setOvar(null);
  }, [lektionPagar]);

  if (jag === undefined) return <Laddar />;
  if (jag === null) return <SkapaProfil userId={userId} klar={setJag} />;
  if (live.medlemmar === null) return <Laddar text={live.uppkopplad ? "Laddar …" : "Ingen kontakt med servern. Försöker igen …"} />;
  if (live.medlemmar < 2) return <ParaIhop synka={live.synka} />;
  if (!par) return <Laddar text="Hämtar din partner …" />;
  const s = live.session;
  if (s?.status === "active") return <Lektionsvy session={s} live={live} jag={jag} partner={par.partner} seat={par.seat} />;
  if (s?.status === "completed") return <Klart session={s} userId={userId} partner={par.partner} stang={live.stang} />;
  if (ovar) return <EgenOvning pass={ovar} stang={() => setOvar(null)} />;
  return <Hem jag={jag} setJag={setJag} ova={setOvar} partner={par.partner} live={live} avbruten={s?.status === "abandoned"} />;
}

export async function hamtaStreak() {
  const { data } = await db.from("practice_days").select("day");
  return raknaStreak((data ?? []).map((d) => d.day as string), idagISverige());
}

function Hem({ jag, setJag, ova, partner, live, avbruten }: { jag: Profil; setJag: (p: Profil) => void; ova: (k: Kort[]) => void; partner: Profil; live: ReturnType<typeof useLive>; avbruten: boolean }) {
  const { pass, fel: passFel } = usePass(jag.id);
  useNyVersion();
  const [streak, setStreak] = useState<number | null>(null);
  const [ganger, setGanger] = useState<Record<string, number>>({});
  const [fel, setFel] = useState<string | null>(null);
  const [startar, setStartar] = useState(false);
  useEffect(() => {
    void hamtaStreak().then(setStreak);
    void db.from("lesson_sessions").select("lesson_id").eq("status", "completed").then(({ data }) => {
      const g: Record<string, number> = {};
      for (const r of data ?? []) g[r.lesson_id] = (g[r.lesson_id] ?? 0) + 1;
      setGanger(g);
    });
  }, []);

  const starta = useCallback(async (id: string) => {
    setFel(null);
    setStartar(true);
    const { data: betyg } = await db.from("phrase_ratings").select("*").order("created_at", { ascending: false }).limit(500);
    const warmup = valjUppvarmning((betyg ?? []) as Betygsrad[], nodfraser.map((f) => f.id), (x) => !!hittaFras(x));
    const { data, error } = await db.rpc("start_lesson", { p_lesson_id: id, p_warmup: warmup });
    setStartar(false);
    if (error) setFel(felText(error));
    else live.taEmot(data as Session);
  }, [live]);

  const valjStod = async (stod: Stod) => {
    setFel(null);
    const { error } = await db.from("profiles").update({ stod }).eq("id", jag.id);
    if (error) setFel(felText(error));
    else setJag({ ...jag, stod });
  };

  const lektion = lektioner[0];
  const gjorda = ganger[lektion.id] ?? 0;
  return (
    <Skarm knappar={
      <>
        <Knapp disabled={startar} onClick={() => starta(lektion.id)}>Starta lektionen</Knapp>
        {pass && pass.length > 0 && <Knapp variant="tyst" onClick={() => ova(pass)}>Öva själv, {pass.length} kort</Knapp>}
        {pass?.length === 0 && gjorda > 0 && <p className="text-center text-lg text-dov">Du har övat klart själv för i dag.</p>}
      </>
    }>
      <header className="flex items-start justify-between gap-4">
        <h1 className="font-fr text-4xl font-bold tracking-tight"><span lang="fr">Salut</span> {jag.name}&nbsp;!</h1>
        <button type="button" className="min-h-12 text-base underline underline-offset-4" onClick={() => void db.auth.signOut()}>Logga ut</button>
      </header>
      <p className="text-xl text-dov" role="status">{live.partnerHar ? `${partner.name} är också här.` : `${partner.name} har inte öppnat appen just nu.`}</p>
      {avbruten && <p className="text-lg text-dov">Den förra lektionen avbröts.</p>}
      <section className="rounded-3xl bg-b p-5 text-white">
        <p className="text-lg opacity-85">Lektion {lektion.nummer} · 15 min tillsammans</p>
        <h2 className="mt-1 font-fr text-4xl font-bold tracking-tight">{lektion.titel}</h2>
                <p className="mt-3 text-lg opacity-85">
          {gjorda === 0 ? "Kör den gärna 2–3 gånger. Uppdraget ändras varje gång." : `Ni har kört den ${gjorda} ${gjorda === 1 ? "gång" : "gånger"}. Nästa uppdrag har nya detaljer.`}
        </p>
      </section>
      <fieldset>
        <legend className="mb-2 text-lg text-dov">Hjälp för dig i lektionen</legend>
        <div className="flex gap-2">
          {([["mycket", "Mycket hjälp"], ["mindre", "Mindre hjälp"]] as const).map(([v, t]) => (
            <button key={v} type="button" aria-pressed={(jag.stod ?? "mycket") === v} onClick={() => valjStod(v)}
              className={`min-h-14 flex-1 rounded-2xl border-2 px-2 text-lg font-semibold ${(jag.stod ?? "mycket") === v ? "border-black bg-black text-papper" : "border-linje bg-kort"}`}>{t}</button>
          ))}
        </div>
      </fieldset>
      {streak !== null && (
        <p className="text-xl">
          {streak === 0 ? "I dag kan bli er första dag tillsammans." : <><strong className="font-fr text-3xl">{streak}</strong> {streak === 1 ? "dag" : "dagar"} tillsammans. En missad dag gör inget.</>}
        </p>
      )}
      <Fel text={fel ?? passFel} />
    </Skarm>
  );
}
