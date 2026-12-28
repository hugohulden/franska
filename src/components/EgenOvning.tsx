"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { db, felText } from "../lib/supabase";
import { hittaFras, hittaOvning, nodfraser } from "../lib/content";
import { MAX_SEKUNDER, repetera, uppdateraFranLektioner, valjPass, type Kort } from "../lib/repetition";
import type { Betyg } from "../lib/steps";
import { spela } from "../lib/audio";
import { BETYG, Fel, Franska, Knapp, Ljud, Marken, Skarm, Tur } from "./ui";

const NOD = nodfraser.map((f) => f.id);

/** Hämtar egna kort, lägger till det som hänt i lektionerna och väljer dagens pass. */
async function hamtaPass(userId: string): Promise<Kort[]> {
  const [k, b] = await Promise.all([
    db.from("review_cards").select("phrase_id,kind,due,card,rated_through"),
    db.from("phrase_ratings").select("phrase_id,rating,created_at").eq("user_id", userId),
  ]);
  if (k.error) throw k.error;
  if (b.error) throw b.error;
  const kort = k.data as Kort[];
  const nu = new Date();
  const nya = uppdateraFranLektioner(kort, b.data as { phrase_id: string; rating: Betyg; created_at: string }[], NOD, nu);
  if (nya.length > 0) {
    const { error } = await db.from("review_cards").upsert(nya.map((n) => ({ ...n, user_id: userId })), { onConflict: "user_id,phrase_id,kind" });
    if (error) throw error;
  }
  const alla = new Map([...kort, ...nya].map((x) => [`${x.phrase_id}|${x.kind}`, x]));
  return valjPass([...alla.values()], nu, (id) => !!hittaFras(id), NOD);
}

export function usePass(userId: string) {
  const [pass, setPass] = useState<Kort[] | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const ladda = useCallback(async () => {
    try {
      setPass(await hamtaPass(userId));
      setFel(null);
    } catch (e) {
      setFel(felText(e));
    }
  }, [userId]);
  useEffect(() => void ladda(), [ladda]);
  return { pass, fel };
}

export function EgenOvning({ pass, stang }: { pass: Kort[]; stang: () => void }) {
  // "igen" är kort du missade. De visas en gång till men ändrar inte schemat igen.
  const [ko, setKo] = useState(() => pass.map((kort) => ({ kort, igen: false })));
  const [visar, setVisar] = useState(false);
  const [ledtrad, setLedtrad] = useState(false);
  const [gjorda, setGjorda] = useState(0);
  const [satt, setSatt] = useState(0);
  const [fel, setFel] = useState<string | null>(null);
  const [sparar, setSparar] = useState(false);
  const start = useRef(0);
  useEffect(() => {
    start.current = Date.now();
  }, []);

  const nu = ko[0];
  const f = nu && hittaFras(nu.kort.phrase_id);
  if (!nu || !f)
    return (
      <Skarm knappar={<Knapp onClick={stang}>Till startsidan</Knapp>}>
        <div className="my-auto flex flex-col gap-5">
          <h1 lang="fr" className="font-fr text-6xl font-extrabold tracking-tight">Voilà !</h1>
          <p className="text-2xl leading-snug">Klart för i dag. {satt} av {gjorda} satt direkt.</p>
          <p className="text-xl text-dov">Resten kommer tillbaka snart. Det du kan väntar längre.</p>
        </div>
      </Skarm>
    );

  const svara = async (betyg: Betyg) => {
    setFel(null);
    if (!nu.igen) {
      const k = repetera(nu.kort, betyg, new Date());
      setSparar(true);
      const { error } = await db.rpc("save_review", { p_phrase: k.phrase_id, p_kind: k.kind, p_rating: betyg, p_due: k.due, p_card: k.card });
      setSparar(false);
      if (error) return setFel(felText(error));
      setGjorda((n) => n + 1);
      if (betyg === "satt") setSatt((n) => n + 1);
    }
    const tidSlut = Date.now() - start.current > MAX_SEKUNDER * 1000;
    const rest = ko.slice(1);
    if (betyg === "kunde_inte" && !nu.igen) rest.push({ kort: nu.kort, igen: true });
    setKo(tidSlut ? [] : rest);
    setVisar(false);
    setLedtrad(false);
  };

  const lyssna = nu.kort.kind === "lyssna";
  const visa = () => {
    setVisar(true);
    if (!lyssna) spela(f.fr, { ljud: f.ljud });
  };
  const forstaOrden = f.fr.split(" ").slice(0, f.fr.split(" ").length > 3 ? 2 : 1).join(" ");
  const topp = (
    <div className="flex min-h-12 items-center justify-between">
      <span className="text-lg font-semibold">Egen övning{nu.igen ? ", en gång till" : ""}</span>
      <span className="flex items-center gap-4 text-lg">
        {ko.length} kvar
        <button type="button" onClick={stang} className="min-h-12 font-semibold underline underline-offset-4">Avsluta</button>
      </span>
    </div>
  );
  return (
    <Skarm
      topp={topp}
      nyckel={`${nu.kort.phrase_id}-${nu.kort.kind}-${nu.igen}-${visar}`}
      knappar={visar
        ? BETYG.map((b) => <Knapp key={b.v} variant="egen" className={b.klass} disabled={sparar} onClick={() => svara(b.v)}>{b.text}</Knapp>)
        : <Knapp onClick={visa}>Visa svaret</Knapp>}
    >
      {!visar && lyssna && (
        <>
          <Tur>Lyssna</Tur>
          <p className="text-2xl leading-snug">Vad betyder det? Säg det på svenska.</p>
          <div className="my-auto"><Ljud text={f.fr} ljud={f.ljud} /></div>
        </>
      )}
      {!visar && !lyssna && (
        <>
          <Tur>Säg det högt</Tur>
          <p className="text-2xl leading-snug">{hittaOvning(f.id) ?? f.nar}</p>
          <p className="text-3xl leading-snug font-semibold text-balance">{f.sv}</p>
          <div className="mt-auto">
            {ledtrad ? <Franska stor={false}>{forstaOrden} …</Franska> : <Knapp variant="tyst" onClick={() => setLedtrad(true)}>Visa början</Knapp>}
          </div>
        </>
      )}
      {visar && (
        <>
          <Franska>{f.fr}</Franska>
          <p className="text-2xl leading-snug">{f.sv}</p>
          <Ljud text={f.fr} ljud={f.ljud} />
          <p className="text-lg"><strong>Uttal:</strong> {f.uttal}</p>
          <Marken fras={f} />
        </>
      )}
      <Fel text={fel} />
    </Skarm>
  );
}
