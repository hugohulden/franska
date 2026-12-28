"use client";
import { useState, type ReactNode } from "react";
import type { Personalroll, Rad, Roll, Rond, Vara } from "../lib/schema";
import type { Seat } from "../lib/steps";
import type { Profil } from "../lib/supabase";
import { nodfraser, siffror } from "../lib/content";
import { resolveForm } from "../lib/form";
import { lista, summera, type Antal } from "../lib/order";
import { spela } from "../lib/audio";
import { Ark, FARG, Franska, Knapp, Ljud, LjudRad, Skarm, Tur } from "./ui";

export type UppdragProps = {
  rond: Rond; gast: Roll; personal: Personalroll; arGast: boolean;
  /** Mycket hjälp: färdiga meningar hela vägen. */ mycket: boolean;
  /** Svensk översättning av menyn. */ oversatt: boolean;
  jag: Profil; partner: Profil; seat: Seat; klar: () => void; skickar: boolean; topp: ReactNode;
  notan: Antal; setNotan: (a: Antal) => void;
};
const euro = (n: number) => {
  const ord = siffror.find((s) => s.tal === n)?.fr;
  return ord && `${ord} ${n === 1 ? "euro" : "euros"}`;
};
const stor = (s: string) => s[0].toUpperCase() + s.slice(1);

export function Uppdrag(p: UppdragProps) {
  const { rond, arGast, mycket, oversatt, jag, partner, seat, klar, skickar, topp } = p;
  const roll = arGast ? p.gast : p.personal;
  const [ark, setArk] = useState<"hjalp" | "nod" | "siffror" | null>(null);
  const flik = "min-h-14 flex-1 rounded-2xl border-2 border-black px-1 text-lg font-semibold active:scale-[0.98]";
  return (
    <Skarm topp={topp} knappar={
      <>
        <button type="button" onClick={() => setArk("nod")} aria-label="Nödfraser" className="flex min-h-12 items-center justify-between rounded-2xl bg-kort px-4 text-base font-semibold whitespace-nowrap active:scale-[0.98]">
          <span lang="fr">Tu peux répéter ?</span><span lang="fr">Comment on dit… ?</span>
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current stroke-[2.5]" aria-hidden><path d="M6 15l6-6 6 6" /></svg>
        </button>
        <div className="flex gap-2">
          <button type="button" className={`${flik} ${FARG[seat].fylld} border-transparent!`} onClick={() => setArk("hjalp")}>Hjälp</button>
          <button type="button" className={flik} onClick={() => setArk("siffror")}>Siffror</button>
          {arGast && <button type="button" className={`${flik} bg-black text-papper`} disabled={skickar} onClick={klar}>Vi är klara</button>}
        </div>
      </>
    }>
      <div className="flex items-end justify-between gap-3">
        {arGast && mycket ? <h1 className="text-lg font-semibold">{roll.titel}, högst {rond.budget} €</h1> : <Tur>{roll.titel}</Tur>}
        <span className="text-lg text-dov">{arGast ? `${partner.name} hälsar först` : "Du hälsar först"}</span>
      </div>
      {arGast
        ? mycket ? <GastGuide {...p} /> : <GastFri rond={rond} seat={seat} />
        : <Meny {...p} oversatt={oversatt || mycket} />}
      {ark === "hjalp" && <Hjalp roll={roll} kanHora={arGast ? undefined : p.personal.guide.kanHora} jag={jag} stang={() => setArk(null)} />}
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

const unika = (rond: Rond) => rond.onskemal.filter((o, i, a) => a.findIndex((x) => x.sv === o.sv) === i);

function GastFri({ rond, seat }: { rond: Rond; seat: Seat }) {
  return (
    <>
      <p className="text-xl">{rond.plats}</p>
      <div className={`rounded-3xl p-5 ${FARG[seat].ljus}`}>
        <p className="mb-3 text-2xl">Högst <strong>{rond.budget} €</strong> för allt</p>
        <p className="border-t border-black/15 pt-3 text-lg">Ni vill ha</p>
        <ul className="mt-2 flex flex-col gap-3 text-2xl leading-snug font-semibold">
          {unika(rond).map((o) => <li key={o.sv}>{o.sv}</li>)}
        </ul>
      </div>
    </>
  );
}

const Pil = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-[2.5]" aria-hidden><path d={d} /></svg>;

/** En färdig mening i taget: hälsa, ett önskemål i taget, betala. */
function GastGuide({ rond, seat, gast }: UppdragProps) {
  const [nr, setNr] = useState(0);
  const g = gast.guide;
  const rader: (Rad & { mal: string })[] = [
    { ...g.start, mal: "Hälsa tillbaka" },
    ...unika(rond).map((o) => ({ ...o.fraga, mal: o.sv })),
    ...g.slut.map((r, i) => ({ ...r, mal: i === 0 ? "Be att få betala" : "Betala och säg hej då" })),
  ];
  const r = rader[nr];
  const pil = "flex h-12 w-16 items-center justify-center rounded-2xl border-2 border-current disabled:opacity-30";
  return (
    <>
      <div className={`-mt-2 flex flex-col gap-2.5 rounded-3xl p-4 ${FARG[seat].ljus}`}>
        <div className="flex items-center justify-between gap-3">
          <button type="button" aria-label="Förra" className={pil} disabled={nr === 0} onClick={() => setNr(nr - 1)}><Pil d="M15 5l-7 7 7 7" /></button>
          <span className="text-lg font-semibold">Säg nu, {nr + 1} av {rader.length}</span>
          <button type="button" aria-label="Nästa" className={pil} disabled={nr === rader.length - 1} onClick={() => setNr(nr + 1)}><Pil d="M9 5l7 7-7 7" /></button>
        </div>
        <p className="text-xl font-semibold">{r.mal}</p>
        <Franska stor={false}>{r.fr}</Franska>
        <p className="text-lg text-dov">{r.sv}</p>
        <Ljud text={r.fr} />
      </div>
      <div>
        <p className="text-lg text-dov">Bra svar till servitören</p>
        {g.snabba.map((x) => <LjudRad key={x.fr} fr={x.fr} sv={x.sv} />)}
      </div>
      <p className="text-lg text-dov">{rond.plats}</p>
    </>
  );
}

function Meny({ rond, mycket, oversatt, partner, personal, jag, notan, setNotan }: UppdragProps) {
  const [vald, setVald] = useState<Vara | null>(null);
  const summa = summera(lista(rond, notan));
  const rad = (v: Vara) => (
    <>
      <span>
        <span lang="fr" className={`font-fr text-xl font-semibold ${v.slut ? "line-through" : ""}`}>{v.fr}</span>
        {!!notan[v.id] && <span className="ml-2 text-lg font-semibold">× {notan[v.id]}</span>}
        {oversatt && <span className="block text-base text-dov">{v.sv}</span>}
        {v.kategori === "dryck" && v.egenskaper.includes("mjolk") && <span className="block text-base font-semibold">innehåller mjölk</span>}
        {v.slut && <span className="block text-base font-semibold text-a">slut i dag</span>}
      </span>
      <span className="text-xl font-semibold whitespace-nowrap tabular-nums">{v.pris} €</span>
    </>
  );
  const klass = "flex w-full items-baseline justify-between gap-3 border-b border-linje py-2.5 text-left";
  return (
    <div>
      {mycket && (
        <>
          <LjudRad fr={personal.guide.start.fr} sv={personal.guide.start.sv} />
          <p className="pt-3 pb-1 text-lg text-dov">Tryck på det gästen vill ha, så får du meningar att säga. Förstår du inte? Tryck Hjälp.</p>
        </>
      )}
      <ul>
        {rond.meny.map((v) => (
          <li key={v.id}>{mycket ? <button type="button" className={klass} onClick={() => setVald(v)}>{rad(v)}</button> : <div className={klass}>{rad(v)}</div>}</li>
        ))}
      </ul>
      {mycket && summa > 0 && (
        <div className="mt-4 rounded-3xl bg-kort p-5">
          <p className="text-xl font-semibold">Notan: {summa} €</p>
          {euro(summa) && <LjudRad fr={`Ça fait ${euro(summa)}, s'il vous plaît.`} sv={`Det blir ${summa} euro, tack.`} />}
          {personal.guide.slut.map((r) => <LjudRad key={r.fr} fr={r.fr} sv={r.sv} />)}
        </div>
      )}
      <p className="pt-4 text-lg text-dov">{partner.name} trycker när ni är klara.</p>
      {vald && (
        <Ark titel={stor(vald.sv)} stang={() => setVald(null)}>
          {vald.slut ? (
            <LjudRad fr={resolveForm("{Désolé|Désolée}, il n'y en a plus.", jag.form)} sv="Tyvärr, det är slut." />
          ) : (
            <>
              <LjudRad fr={`${stor(vald.fr)} ? C'est ${euro(vald.pris)}.`} sv={`${stor(vald.sv)}? Det kostar ${vald.pris} euro.`} />
              {vald.kategori === "dryck" && (vald.egenskaper.includes("mjolk")
                ? <LjudRad fr="Oui, il y a du lait dedans." sv="Ja, det är mjölk i." />
                : <LjudRad fr="Non, il n'y a pas de lait." sv="Nej, det är ingen mjölk i." />)}
              {personal.guide.snabba.map((r) => <LjudRad key={r.fr} fr={r.fr} sv={r.sv} />)}
              <div className="mt-4 flex flex-col gap-3">
                <Knapp onClick={() => { setNotan({ ...notan, [vald.id]: Math.min(4, (notan[vald.id] ?? 0) + 1) }); setVald(null); }}>Skriv upp på notan</Knapp>
                {!!notan[vald.id] && <Knapp variant="tyst" onClick={() => { setNotan({ ...notan, [vald.id]: notan[vald.id] - 1 }); setVald(null); }}>Ta bort en</Knapp>}
              </div>
            </>
          )}
        </Ark>
      )}
    </div>
  );
}

/** Tre steg: svensk ledtråd → början av meningen → hela meningen med ljud. */
function Hjalp({ roll, kanHora, jag, stang }: { roll: Roll; kanHora?: Rad[]; jag: Profil; stang: () => void }) {
  const [val, setVal] = useState<number | null>(null);
  const [niva, setNiva] = useState(1);
  if (val === null)
    return (
      <Ark titel="Vad vill du säga?" stang={stang}>
        {roll.repliker.map((r, i) => (
          <button key={r.ledtrad} type="button" onClick={() => { setVal(i); setNiva(1); }} className="block min-h-14 w-full border-b border-linje py-3 text-left text-xl last:border-0">{r.ledtrad}</button>
        ))}
        {kanHora && (
          <>
            <h3 className="mt-6 text-2xl font-bold">Det här kan gästen säga</h3>
            {kanHora.map((r) => <LjudRad key={r.fr} fr={r.fr} sv={r.sv} />)}
          </>
        )}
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
