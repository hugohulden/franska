"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { db, felText, type Betygsrad, type Profil, type Session } from "../lib/supabase";
import { hittaFras, hittaLektion, nodfraser, siffror } from "../lib/content";
import { FASNAMN, FASTID, andra, byggSteg, kraverBada, type Betyg, type Fas, type Seat, type Steg } from "../lib/steps";
import { resolveForm } from "../lib/form";
import { bedom, losningar, summera, type Antal, type Svar } from "../lib/order";
import type { Lektion, Roll, Rond } from "../lib/schema";
import { useTandSkarm, type useLive } from "../lib/useLive";
import { spela } from "../lib/audio";
import { hamtaStreak } from "./App";
import { Ark, FARG, Fel, Franska, Knapp, Ljud, LjudRad, Marken, Skarm } from "./ui";

type Live = ReturnType<typeof useLive>;
type Props = { session: Session; live: Live; jag: Profil; partner: Profil; seat: Seat };

function Klocka({ session, live }: { session: Session; live: Live }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const total = FASTID[session.phase as Fas];
  if (!total) return null;
  const till = session.paused_at ? Date.parse(session.paused_at) : live.serverNu();
  const kvar = Math.min(total, Math.ceil(total - (till - Date.parse(session.phase_started_at)) / 1000));
  if (kvar <= 0) return <span className="text-lg font-semibold">Avrunda</span>;
  return <span role="timer" className="text-xl font-semibold tabular-nums">{Math.floor(kvar / 60)}:{String(kvar % 60).padStart(2, "0")}</span>;
}

export function Lektionsvy(props: Props) {
  const { session, live, partner, seat } = props;
  const [fel, setFel] = useState<string | null>(null);
  const [skickar, setSkickar] = useState(false);
  useTandSkarm(!session.paused_at);

  const lektion = hittaLektion(session.lesson_id);
  const steg = useMemo(
    () => (lektion ? byggSteg(lektion, session.starter_seat, session.warmup) : []),
    [lektion, session.starter_seat, session.warmup],
  );
  const s = steg[session.step];

  const rpc = async (namn: string, args: Record<string, unknown>) => {
    setFel(null);
    setSkickar(true);
    // Säkert att försöka igen: databasen struntar i tryck som gäller ett gammalt steg.
    for (let i = 0; ; i++) {
      const { data, error } = await db.rpc(namn, args);
      if (!error) {
        if (data) live.taEmot(data as Session);
        break;
      }
      if (i === 2) {
        setFel(felText(error));
        break;
      }
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
    setSkickar(false);
  };
  const ga = (riktning: 1 | -1, svar?: unknown) => {
    const mal = session.step + riktning;
    return rpc("advance_step", {
      p_session: session.id, p_step: session.step, p_target: mal,
      p_next_phase: steg[mal]?.fas ?? "avslut",
      p_need_both: kraverBada(s), p_answer: svar ?? null, p_finish: mal === steg.length,
    });
  };

  if (!lektion || !s)
    return <Skarm knappar={<Knapp onClick={() => rpc("abandon_lesson", { p_session: session.id }).then(live.synka)}>Avbryt lektionen</Knapp>}><p className="text-xl">Den här lektionen finns inte i din version av appen. Stäng appen och öppna den igen.</p></Skarm>;

  if (session.paused_at)
    return <Paus session={session} live={live} fel={fel} skickar={skickar} rpc={rpc} partner={partner} />;

  const jagKlar = session.ready.includes(seat);
  const topp = (farg: boolean) => (
    <>
      <div className="flex min-h-12 items-center justify-between gap-3">
        <span className="text-lg font-semibold">{FASNAMN[s.fas]}</span>
        <span className="flex items-center gap-4">
          <Klocka session={session} live={live} />
          <button type="button" aria-label="Pausa" onClick={() => rpc("set_paused", { p_session: session.id, p_paused: true })} className="flex size-12 items-center justify-center rounded-full border-2 border-current">
            <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>
          </button>
        </span>
      </div>
      <div className={`mt-2 h-1.5 overflow-hidden rounded-full ${farg ? "bg-white/25" : "bg-linje"}`} aria-hidden>
        <div className="h-full rounded-full bg-current transition-[width]" style={{ width: `${(session.step / steg.length) * 100}%` }} />
      </div>
      {!live.uppkopplad ? (
        <p role="status" className="mt-3 rounded-xl bg-kort px-4 py-2 text-lg text-black">Ingen kontakt. Vi fortsätter där ni var så fort nätet är tillbaka.</p>
      ) : !live.partnerHar ? (
        <p role="status" className="mt-3 rounded-xl bg-kort px-4 py-2 text-lg text-black">{partner.name} är borta just nu. Lektionen väntar.</p>
      ) : null}
      {fel && <div className="mt-3"><Fel text={fel} /></div>}
    </>
  );
  return <StegVy key={`${session.id}-${session.step}`} {...props} s={s} lektion={lektion} ga={ga} jagKlar={jagKlar} skickar={skickar} topp={topp} />;
}

function Paus({ session, live, fel, skickar, rpc, partner }: { session: Session; live: Live; fel: string | null; skickar: boolean; partner: Profil; rpc: (n: string, a: Record<string, unknown>) => Promise<void> }) {
  const [saker, setSaker] = useState(false);
  const fortsatt = () => rpc("set_paused", { p_session: session.id, p_paused: false });
  const tillbaka = async () => {
    const lektion = hittaLektion(session.lesson_id)!;
    const steg = byggSteg(lektion, session.starter_seat, session.warmup);
    await fortsatt();
    await rpc("advance_step", { p_session: session.id, p_step: session.step, p_target: session.step - 1, p_next_phase: steg[session.step - 1].fas });
  };
  return (
    <Skarm
      knappar={saker ? (
        <><Knapp disabled={skickar} onClick={() => rpc("abandon_lesson", { p_session: session.id }).then(live.synka)}>Ja, avbryt lektionen</Knapp><Knapp variant="tyst" onClick={() => setSaker(false)}>Nej, behåll den</Knapp></>
      ) : (
        <><Knapp disabled={skickar} onClick={fortsatt}>Fortsätt lektionen</Knapp>
          {session.step > 0 && <Knapp variant="tyst" disabled={skickar} onClick={tillbaka}>Gå tillbaka ett steg</Knapp>}
          <button type="button" className="min-h-12 text-lg underline underline-offset-4" onClick={() => setSaker(true)}>Avbryt lektionen</button></>
      )}>
      <div className="my-auto flex flex-col gap-4">
        <h1 className="font-fr text-5xl font-bold tracking-tight">{saker ? "Avbryta?" : "Paus"}</h1>
        <p className="text-xl">{saker ? "Då börjar ni om från början nästa gång." : "Klockan står still på båda mobilerna. Ni kan stänga appen och fortsätta senare."}</p>
        {!saker && <p className="text-lg text-dov">{live.partnerHar ? `${partner.name} är här.` : `${partner.name} är borta just nu.`}</p>}
        <Fel text={fel} />
      </div>
    </Skarm>
  );
}

type VyProps = Props & { s: Steg; lektion: Lektion; ga: (r: 1 | -1, svar?: unknown) => Promise<void>; jagKlar: boolean; skickar: boolean; topp: (farg: boolean) => ReactNode };

const Tur = ({ children }: { children: ReactNode }) => <h1 className="font-fr text-5xl leading-none font-extrabold tracking-tight">{children}</h1>;

function StegVy(p: VyProps) {
  const { s, lektion, seat, partner, jag, session, ga, jagKlar, skickar, topp } = p;
  const [visa, setVisa] = useState(false);
  const min = FARG[seat];
  const deras = FARG[andra(seat)];
  const vanta = `Väntar på ${partner.name} …`;
  const bada = (text: string) => <Knapp disabled={jagKlar || skickar} onClick={() => ga(1)}>{jagKlar ? vanta : text}</Knapp>;

  switch (s.typ) {
    case "redo":
      return (
        <Skarm topp={topp(false)} knappar={bada("Jag är redo")}>
          <div className="my-auto flex flex-col gap-6">
            <Tur>Sätt er mitt emot varandra</Tur>
            <p className="text-xl">Titta på varandra, inte på skärmen. När skärmen fylls av din färg är det du som pratar.</p>
            <div className="flex gap-3 text-lg font-semibold">
              <span className={`flex-1 rounded-2xl px-4 py-4 ${min.fylld}`}>Du</span>
              <span className={`flex-1 rounded-2xl px-4 py-4 ${deras.fylld}`}>{partner.name}</span>
            </div>
            <Knapp variant="tyst" onClick={() => spela("Bonjour ! On y va ?")}>Testa ljudet</Knapp>
            <p className="text-lg text-dov">Hör du inget? Höj volymen och slå av ljudlöst läge.</p>
          </div>
        </Skarm>
      );

    case "forhor": {
      const f = hittaFras(s.frasId);
      if (!f) return <Skarm topp={topp(false)} knappar={<Knapp onClick={() => ga(1)}>Nästa</Knapp>}><p>Frasen finns inte längre.</p></Skarm>;
      if (s.fragar === seat)
        return (
          <Skarm topp={topp(false)} knappar={<Knapp disabled={skickar} onClick={() => ga(1)}>Klart, nästa</Knapp>}>
            <Tur>Du förhör</Tur>
            <p className="text-xl">Fråga {partner.name}: ”Hur säger man …”</p>
            <p className="text-3xl leading-snug font-semibold text-balance">{f.sv}</p>
            <div className={`mt-2 flex flex-col gap-4 rounded-3xl p-5 ${min.ljus}`}>
              <p className="text-lg">Rätt svar, bara du ser det:</p>
              <Franska stor={false}>{f.fr}</Franska>
              <Ljud text={f.fr} ljud={f.ljud} />
            </div>
            <p className="text-lg text-dov">Går det trögt? Säg första ordet.</p>
          </Skarm>
        );
      return (
        <Skarm topp={topp(true)} klass={min.fylld} knappar={<p className="pb-2 text-center text-lg">{partner.name} går vidare när du har sagt det.</p>}>
          <div className="my-auto flex flex-col gap-5">
            <Tur>Du svarar</Tur>
            <p className="text-2xl leading-snug">Lyssna på {partner.name} och säg frasen på franska.</p>
          </div>
        </Skarm>
      );
    }

    case "tips":
      return (
        <Skarm topp={topp(false)} knappar={bada("Vi har provat")}>
          <p className="text-lg text-dov">Dagens uttalstips</p>
          <Tur>{lektion.uttalstips.rubrik}</Tur>
          <p className="text-xl">{lektion.uttalstips.text}</p>
          <div>
            {lektion.uttalstips.exempel.map((e) => <LjudRad key={e.fr} fr={e.fr} sv={e.ljud} />)}
          </div>
        </Skarm>
      );

    case "lyssna": {
      const f = lektion.fraser[s.index];
      return (
        <Skarm topp={topp(false)} knappar={bada("Jag har sagt den högt")}>
          <p className="text-lg text-dov">Fras {s.index + 1} av {lektion.fraser.length}. Lyssna och säg högt.</p>
          <Franska>{f.fr}</Franska>
          <p className="text-2xl leading-snug">{f.sv}</p>
          <Ljud text={f.fr} ljud={f.ljud} />
          <p className="text-lg"><strong>Uttal:</strong> {f.uttal}</p>
          <p className="text-lg text-dov">{f.nar}</p>
          <Marken fras={f} />
          {f.monster && (
            <div className="rounded-3xl bg-kort p-5">
              <p className="mb-1 text-lg">Byt ut sista delen: <strong lang="fr" className="font-fr">{f.monster.mall}</strong></p>
              {f.monster.delar.map((d) => <LjudRad key={d.fr} fr={d.fr} sv={d.sv} />)}
            </div>
          )}
        </Skarm>
      );
    }

    case "anvand": {
      const f = lektion.fraser[s.index];
      if (s.talar === seat)
        return (
          <Skarm topp={topp(true)} klass={min.fylld} knappar={<p className="pb-2 text-center text-lg">{partner.name} trycker när hen har förstått dig.</p>}>
            <Tur>Du pratar</Tur>
            <p className="text-2xl leading-snug font-medium text-balance">{f.ovning[s.ovning]}</p>
            {s.ovning === 0 || visa ? (
              <div className="mt-auto flex flex-col gap-4">
                <Franska stor={false}>{f.fr}</Franska>
                <Ljud text={f.fr} ljud={f.ljud} />
              </div>
            ) : (
              <Knapp variant="tyst" className="mt-auto" onClick={() => setVisa(true)}>Visa frasen</Knapp>
            )}
          </Skarm>
        );
      return (
        <Skarm topp={topp(false)} knappar={<Knapp disabled={skickar} onClick={() => ga(1)}>Jag förstod dig</Knapp>}>
          <Tur>Du lyssnar</Tur>
          <p className="text-2xl leading-snug">Titta på {partner.name}. Svara sedan:</p>
          <Franska>{f.svar.fr}</Franska>
          <p className="text-xl text-dov">{f.svar.sv}</p>
          <Ljud text={f.svar.fr} />
          <p className="mt-auto text-lg text-dov">Förstod du inte? Säg <span lang="fr" className="font-semibold text-black">Tu peux répéter ?</span></p>
        </Skarm>
      );
    }
  }

  if (s.typ === "betyg") return <Betygsatt {...p} />;
  const varianter = lektion.uppdrag.varianter;
  const rond = varianter[session.run_number % varianter.length].ronder[s.rond];
  const arGast = s.gast === seat;
  const roll = arGast ? lektion.uppdrag.gast : lektion.uppdrag.personal;

  switch (s.typ) {
    case "roll":
      return (
        <Skarm topp={topp(true)} klass={min.fylld} knappar={<Knapp variant="ljus" disabled={jagKlar || skickar} onClick={() => ga(1)}>{jagKlar ? vanta : "Jag förstår min roll"}</Knapp>}>
          <div className="my-auto flex flex-col gap-5">
            <p className="text-xl">{s.rond === 0 ? "Du är" : "Nu är du"}</p>
            <Tur>{roll.titel}</Tur>
            <p className="text-2xl leading-snug">{roll.uppgift}</p>
            <p className="text-xl">{partner.name} är {arGast ? lektion.uppdrag.personal.titel.toLowerCase() : lektion.uppdrag.gast.titel.toLowerCase()}. Visa inte din skärm.</p>
            {s.rond === 1 && <p className="text-xl">Den här gången är tiden kortare och ni får mindre översättning.</p>}
          </div>
        </Skarm>
      );
    case "uppdrag":
      return <Uppdrag rond={rond} roll={roll} arGast={arGast} stod={s.rond === 0} jag={jag} partner={partner} klar={() => ga(1)} skickar={skickar} topp={topp(false)} seat={seat} />;
    case "svar":
      return <SvarVy rond={rond} arGast={arGast} klar={(x) => ga(1, x)} jagKlar={jagKlar} skickar={skickar} vanta={vanta} topp={topp(false)} />;
    case "resultat": {
      const svar = session.answers[String(session.step - 1)] ?? {};
      return <ResultatVy rond={rond} gast={svar[s.gast] as Svar | undefined} personal={svar[andra(s.gast)] as Svar | undefined} knapp={<Knapp disabled={skickar} onClick={() => ga(1)}>{s.rond === 0 ? "Byt roller" : "Till avslutet"}</Knapp>} topp={topp(false)} />;
    }
  }
}

function Uppdrag({ rond, roll, arGast, stod, jag, partner, klar, skickar, topp, seat }: { rond: Rond; roll: Roll; arGast: boolean; stod: boolean; jag: Profil; partner: Profil; klar: () => void; skickar: boolean; topp: ReactNode; seat: Seat }) {
  const [ark, setArk] = useState<"hjalp" | "nod" | "siffror" | null>(null);
  const flik = "min-h-14 flex-1 rounded-2xl border-2 border-black px-1 text-lg font-semibold active:scale-[0.98]";
  return (
    <Skarm topp={topp} knappar={
      <>
        <button type="button" onClick={() => setArk("nod")} aria-label="Nödfraser" className="flex min-h-12 items-center justify-between rounded-2xl bg-kort px-4 text-base font-semibold whitespace-nowrap active:scale-[0.98]">
          <span lang="fr">Tu peux répéter ?</span><span lang="fr">Comment on dit… ?</span><svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current stroke-[2.5]" aria-hidden><path d="M6 15l6-6 6 6" /></svg>
        </button>
        <div className="flex gap-2">
          <button type="button" className={`${flik} ${FARG[seat].fylld} border-transparent!`} onClick={() => setArk("hjalp")}>Hjälp</button>
          <button type="button" className={flik} onClick={() => setArk("siffror")}>Siffror</button>
          {arGast && <button type="button" className={`${flik} bg-black text-papper`} disabled={skickar} onClick={klar}>Vi är klara</button>}
        </div>
      </>
    }>
      <div className="flex items-end justify-between gap-3">
        <Tur>{roll.titel}</Tur>
        <span className="text-lg text-dov">{arGast ? `${partner.name} hälsar först` : "Du hälsar först"}</span>
      </div>
      {arGast ? (
        <>
          <p className="text-xl">{rond.plats}</p>
          <div className={`rounded-3xl p-5 ${FARG[seat].ljus}`}>
            <p className="mb-3 text-2xl">Högst <strong>{rond.budget} €</strong> för allt</p>
            <p className="border-t border-black/15 pt-3 text-lg">Ni vill ha</p>
            <ul className="mt-2 flex flex-col gap-3 text-2xl leading-snug font-semibold">
              {[...new Set(rond.onskemal.map((o) => o.sv))].map((t) => <li key={t}>{t}</li>)}
            </ul>
          </div>
        </>
      ) : (
        <ul>
          {rond.meny.map((v) => (
            <li key={v.id} className="flex items-baseline justify-between gap-3 border-b border-linje py-2.5 last:border-0">
              <span>
                <span lang="fr" className={`font-fr text-xl font-semibold ${v.slut ? "line-through" : ""}`}>{v.fr}</span>
                {stod && <span className="block text-base text-dov">{v.sv}</span>}
                {v.kategori === "dryck" && v.egenskaper.includes("mjolk") && <span className="block text-base font-semibold">innehåller mjölk</span>}
                {v.slut && <span className="block text-base font-semibold text-a">slut i dag</span>}
              </span>
              <span className="text-xl font-semibold whitespace-nowrap tabular-nums">{v.pris} €</span>
            </li>
          ))}
          <li className="pt-4 text-lg text-dov">{partner.name} trycker när ni är klara.</li>
        </ul>
      )}
      {ark === "hjalp" && <Hjalp roll={roll} jag={jag} stang={() => setArk(null)} />}
      {ark === "nod" && <Ark titel="Nödfraser" stang={() => setArk(null)}>{nodfraser.map((f) => <LjudRad key={f.id} fr={f.fr} sv={f.sv} ljud={f.ljud} />)}</Ark>}
      {ark === "siffror" && (
        <Ark titel="Siffror" stang={() => setArk(null)}>
          <div className="grid grid-cols-2 gap-x-5">
            {siffror.map((t) => (
              <button key={t.tal} type="button" onClick={() => spela(t.fr)} className="flex min-h-12 items-center gap-3 border-b border-linje text-left text-xl">
                <span className="w-7 text-right tabular-nums text-dov">{t.tal}</span><span lang="fr" className="font-fr font-semibold">{t.fr}</span>
              </button>
            ))}
          </div>
        </Ark>
      )}
    </Skarm>
  );
}

/** Tre steg: svensk ledtråd → början av meningen → hela meningen med ljud. */
function Hjalp({ roll, jag, stang }: { roll: Roll; jag: Profil; stang: () => void }) {
  const [val, setVal] = useState<number | null>(null);
  const [niva, setNiva] = useState(1);
  if (val === null)
    return (
      <Ark titel="Vad vill du säga?" stang={stang}>
        {roll.repliker.map((r, i) => (
          <button key={r.ledtrad} type="button" onClick={() => { setVal(i); setNiva(1); }} className="block min-h-14 w-full border-b border-linje py-3 text-left text-xl last:border-0">{r.ledtrad}</button>
        ))}
      </Ark>
    );
  const r = roll.repliker[val];
  const hel = resolveForm(r.fr, jag.form);
  return (
    <Ark titel="Hjälp" stang={stang}>
      <div className="flex flex-col gap-5" aria-live="polite">
        <p className="text-2xl leading-snug">{r.ledtrad}</p>
        {niva === 2 && <Franska>{resolveForm(r.borjan, jag.form)}</Franska>}
        {niva === 3 && <><Franska>{hel}</Franska><Ljud text={hel} /></>}
        {niva < 3 && <Knapp onClick={() => setNiva(niva + 1)}>{niva === 1 ? "Visa början" : "Visa hela meningen"}</Knapp>}
        <Knapp variant="tyst" onClick={() => setVal(null)}>Något annat</Knapp>
      </div>
    </Ark>
  );
}

function SvarVy({ rond, arGast, klar, jagKlar, skickar, vanta, topp }: { rond: Rond; arGast: boolean; klar: (s: Svar) => void; jagKlar: boolean; skickar: boolean; vanta: string; topp: ReactNode }) {
  const [antal, setAntal] = useState<Antal>({});
  const [summa, setSumma] = useState("");
  const andraAntal = (id: string, d: number) => setAntal((a) => ({ ...a, [id]: Math.min(4, Math.max(0, (a[id] ?? 0) + d)) }));
  const tomt = Object.values(antal).every((n) => n === 0);
  const k = "flex size-12 items-center justify-center rounded-full border-2 border-black text-2xl font-semibold disabled:opacity-25";
  if (jagKlar)
    return <Skarm topp={topp}><p role="status" className="my-auto text-center text-2xl">{vanta}</p></Skarm>;
  return (
    <Skarm topp={topp} knappar={<Knapp disabled={tomt || !summa || skickar} onClick={() => klar({ antal, summa: Number(summa) })}>Klar</Knapp>}>
      <Tur>Vad blev det?</Tur>
      <p className="text-xl">{arGast ? "Fyll i vad du beställde." : "Fyll i vad gästen beställde."} Jämför inte skärmarna än.</p>
      <ul>
        {rond.meny.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 border-b border-linje py-2 last:border-0">
            <span lang="fr" className="font-fr text-xl font-semibold">{v.fr}</span>
            <span className="flex items-center gap-3">
              <button type="button" className={k} aria-label={`Färre: ${v.fr}`} disabled={!antal[v.id]} onClick={() => andraAntal(v.id, -1)}>−</button>
              <span className="w-5 text-center text-2xl font-semibold tabular-nums">{antal[v.id] ?? 0}</span>
              <button type="button" className={k} aria-label={`Fler: ${v.fr}`} onClick={() => andraAntal(v.id, 1)}>+</button>
            </span>
          </li>
        ))}
      </ul>
      <label className="flex items-center justify-between gap-4 text-xl font-semibold">
        Summa i euro
        <input value={summa} onChange={(e) => setSumma(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" className="min-h-14 w-28 rounded-xl border-2 border-black bg-kort px-4 text-right text-2xl" />
      </label>
    </Skarm>
  );
}

function ResultatVy({ rond, gast, personal, knapp, topp }: { rond: Rond; gast?: Svar; personal?: Svar; knapp: ReactNode; topp: ReactNode }) {
  if (!gast || !personal) return <Skarm topp={topp} knappar={knapp}><p className="text-xl">Svaren saknas. Gå vidare.</p></Skarm>;
  const r = bedom(rond, gast, personal);
  const rad = (ok: boolean, ja: string, nej: string) => (
    <li className="flex gap-3 border-b border-linje py-3 text-xl last:border-0"><span aria-hidden className={`font-bold ${ok ? "text-b" : "text-a"}`}>{ok ? "✓" : "✗"}</span><span>{ok ? ja : nej}</span></li>
  );
  const facit = losningar(rond)[0];
  return (
    <Skarm topp={topp} knappar={knapp}>
      <Tur>{r.klarat ? <span lang="fr">Parfait !</span> : "Nästan!"}</Tur>
      <p className="text-xl">{r.klarat ? "Ni förstod varandra hela vägen." : "Se vad som skilde sig, och prata om varför."}</p>
      <ul>
        {rad(r.sammaSvar, "Ni uppfattade samma beställning", "Ni uppfattade beställningen olika")}
        {rad(r.allaOnskemal, "Alla önskemål uppfyllda", "Något önskemål saknas")}
        {rad(r.slutVaror.length === 0, "Allt fanns inne", `Slut i dag: ${r.slutVaror.map((v) => v.fr).join(", ")}`)}
        {rad(r.inomBudget, `Budgeten höll: ${r.summa} av ${rond.budget} €`, `Över budget: ${r.summa} av ${rond.budget} €`)}
        {rad(r.summaRatt, "Ni hade samma, rätta summa", `Rätt summa var ${r.summa} €. Gästen skrev ${gast.summa} och servitören ${personal.summa}.`)}
      </ul>
      {!r.klarat && <p className="rounded-3xl bg-kort p-5 text-lg">En lösning: <span lang="fr" className="font-semibold">{facit.map((v) => v.fr).join(", ")}</span>, {summera(facit)} €</p>}
    </Skarm>
  );
}

const BETYG: { v: Betyg; text: string; klass: string }[] = [
  { v: "satt", text: "Den satt", klass: "bg-b text-white" },
  { v: "osaker", text: "Osäker", klass: "bg-b-ljus text-black" },
  { v: "kunde_inte", text: "Kunde inte", klass: "bg-a-ljus text-black" },
];

function Betygsatt({ lektion, session, ga, jagKlar, partner, topp, skickar }: VyProps) {
  const [svar, setSvar] = useState<Record<string, Betyg>>({});
  const [fel, setFel] = useState<string | null>(null);
  const nr = Object.keys(svar).length;
  const f = lektion.fraser[nr];
  const spara = async (alla: Record<string, Betyg>) => {
    setFel(null);
    const { error } = await db.rpc("save_ratings", { p_session: session.id, p_ratings: alla });
    if (error) setFel(felText(error));
    else await ga(1);
  };
  const valj = (v: Betyg) => {
    const alla = { ...svar, [f.id]: v };
    setSvar(alla);
    if (Object.keys(alla).length === lektion.fraser.length) void spara(alla);
  };
  if (!f || jagKlar)
    return (
      <Skarm topp={topp(false)} knappar={!jagKlar && fel ? <Knapp disabled={skickar} onClick={() => spara(svar)}>Försök igen</Knapp> : undefined}>
        <p role="status" className="my-auto text-center text-2xl">{jagKlar ? `Väntar på ${partner.name} …` : "Sparar …"}</p>
        <Fel text={fel} />
      </Skarm>
    );
  return (
    <Skarm topp={topp(false)} nyckel={f.id} knappar={BETYG.map((b) => <Knapp key={b.v} variant="egen" className={b.klass} onClick={() => valj(b.v)}>{b.text}</Knapp>)}>
      <p className="text-lg text-dov">Hur gick det för dig? {nr + 1} av {lektion.fraser.length}</p>
      <div className="my-auto flex flex-col gap-4">
        <Franska>{f.fr}</Franska>
        <p className="text-2xl leading-snug">{f.sv}</p>
      </div>
    </Skarm>
  );
}

export function Klart({ session, userId, partner, stang }: { session: Session; userId: string; partner: Profil; stang: () => void }) {
  const [streak, setStreak] = useState<number | null>(null);
  const [ova, setOva] = useState<Betygsrad[]>([]);
  useEffect(() => {
    void hamtaStreak().then(setStreak);
    void db.from("phrase_ratings").select("*").eq("session_id", session.id).eq("user_id", userId).neq("rating", "satt").then(({ data }) => setOva((data ?? []) as Betygsrad[]));
  }, [session.id, userId]);
  return (
    <Skarm knappar={<Knapp onClick={stang}>Till startsidan</Knapp>}>
      <div className="my-auto flex flex-col gap-6">
        <h1 lang="fr" className="font-fr text-6xl font-extrabold tracking-tight">Bravo !</h1>
        <p className="text-2xl leading-snug">Du och {partner.name} är klara för i dag.{streak ? ` ${streak}\u00a0${streak === 1 ? "dag" : "dagar"} tillsammans.` : ""}</p>
        {ova.length > 0 && (
          <div>
            <p className="mb-1 text-lg text-dov">De här kommer tillbaka i nästa uppvärmning:</p>
            {ova.map((o) => { const f = hittaFras(o.phrase_id); return f && <LjudRad key={f.id} fr={f.fr} sv={f.sv} ljud={f.ljud} />; })}
          </div>
        )}
      </div>
    </Skarm>
  );
}
