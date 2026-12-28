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
  const [par, setPar] = useState<{ partner: Profil; seat: Seat } | null>(null);

  useEffect(() => {
    if (jag) return;
    const hamta = async () => {
      const { data, error } = await db.from("profiles").select("id,name,form").eq("id", userId).maybeSingle();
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
        db.from("profiles").select("id,name,form").neq("id", userId),
      ]);
      const min = m.data?.find((x) => x.user_id === userId);
      const partner = p.data?.[0] as Profil | undefined;
      if (min && partner) setPar({ seat: min.seat as Seat, partner });
    };
    void hamta();
    const t = setInterval(hamta, 3000);
    return () => clearInterval(t);
  }, [live.medlemmar, par, userId]);

  if (jag === undefined) return <Laddar />;
  if (jag === null) return <SkapaProfil userId={userId} klar={setJag} />;
  if (live.medlemmar === null) return <Laddar text={live.uppkopplad ? "Laddar …" : "Ingen kontakt med servern. Försöker igen …"} />;
  if (live.medlemmar < 2) return <ParaIhop synka={live.synka} />;
  if (!par) return <Laddar text="Hämtar din partner …" />;
  const s = live.session;
  if (s?.status === "active") return <Lektionsvy session={s} live={live} jag={jag} partner={par.partner} seat={par.seat} />;
  if (s?.status === "completed") return <Klart session={s} userId={userId} partner={par.partner} stang={live.stang} />;
  return <Hem jag={jag} partner={par.partner} live={live} avbruten={s?.status === "abandoned"} />;
}

export async function hamtaStreak() {
  const { data } = await db.from("practice_days").select("day");
  return raknaStreak((data ?? []).map((d) => d.day as string), idagISverige());
}

function Hem({ jag, partner, live, avbruten }: { jag: Profil; partner: Profil; live: ReturnType<typeof useLive>; avbruten: boolean }) {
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

  const lektion = lektioner[0];
  const gjorda = ganger[lektion.id] ?? 0;
  return (
    <Skarm knappar={<Knapp disabled={startar} onClick={() => starta(lektion.id)}>Starta lektionen</Knapp>}>
      <header className="flex items-start justify-between gap-4">
        <h1 className="font-fr text-4xl font-bold tracking-tight"><span lang="fr">Salut</span> {jag.name}&nbsp;!</h1>
        <button type="button" className="min-h-12 text-base underline underline-offset-4" onClick={() => void db.auth.signOut()}>Logga ut</button>
      </header>
      <p className="text-xl text-dov" role="status">{live.partnerHar ? `${partner.name} är också här.` : `${partner.name} har inte öppnat appen just nu.`}</p>
      {avbruten && <p className="text-lg text-dov">Den förra lektionen avbröts.</p>}
      <section className="my-auto rounded-3xl bg-b p-6 text-white">
        <p className="text-lg opacity-85">Lektion {lektion.nummer} · 15 min</p>
        <h2 className="mt-1 font-fr text-4xl font-bold tracking-tight">{lektion.titel}</h2>
        <p className="mt-3 text-xl">{lektion.beskrivning}</p>
        <p className="mt-6 text-lg opacity-85">
          {gjorda === 0 ? "Ni har inte kört den än. Kör den gärna 2–3 gånger, uppdraget ändras varje gång." : `Ni har kört den ${gjorda} ${gjorda === 1 ? "gång" : "gånger"}. Nästa uppdrag har nya detaljer.`}
        </p>
      </section>
      {streak !== null && (
        <p className="text-xl">
          {streak === 0 ? "I dag kan bli er första dag tillsammans." : <><strong className="font-fr text-3xl">{streak}</strong> {streak === 1 ? "dag" : "dagar"} tillsammans. En missad dag gör inget.</>}
        </p>
      )}
      <Fel text={fel} />
    </Skarm>
  );
}
