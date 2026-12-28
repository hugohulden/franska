"use client";
import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { db, felText, type Profil } from "../lib/supabase";
import type { Form } from "../lib/form";
import { Fel, Knapp, Skarm } from "./ui";

function Falt({ etikett, ...p }: InputHTMLAttributes<HTMLInputElement> & { etikett: string }) {
  return (
    <label className="flex flex-col gap-2 text-lg font-medium">
      {etikett}
      <input {...p} className="min-h-14 rounded-xl border-2 border-linje bg-kort px-4 text-xl outline-none focus:border-black" />
    </label>
  );
}
const Rubrik = ({ children }: { children: ReactNode }) => <h1 className="font-fr text-4xl font-bold tracking-tight text-balance">{children}</h1>;

function useSkicka() {
  const [fel, setFel] = useState<string | null>(null);
  const [vantar, setVantar] = useState(false);
  const kor = async (f: () => PromiseLike<{ error: unknown }>) => {
    setFel(null);
    setVantar(true);
    try {
      const { error } = await f();
      if (error) setFel(felText(error));
      return !error;
    } catch (e) {
      setFel(felText(e));
      return false;
    } finally {
      setVantar(false);
    }
  };
  return { fel, vantar, kor };
}

export function LoggaIn() {
  const [ny, setNy] = useState(false);
  const { fel, vantar, kor } = useSkicka();
  const skicka = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim();
    const password = String(f.get("password"));
    void kor(async () => {
      if (!ny) return db.auth.signInWithPassword({ email, password });
      const r = await db.auth.signUp({ email, password });
      return !r.error && !r.data.session ? { error: { message: "email not confirmed" } } : r;
    });
  };
  return (
    <Skarm>
      <form onSubmit={skicka} className="my-auto flex flex-col gap-6">
        <div>
          <Rubrik>Franska för två</Rubrik>
          <p className="mt-3 text-xl text-dov">{ny ? "Skapa varsitt konto." : "Logga in och prata med varandra."}</p>
        </div>
        <Falt etikett="E-post" name="email" type="email" autoComplete="email" required />
        <Falt etikett="Lösenord" name="password" type="password" minLength={ny ? 8 : undefined} autoComplete={ny ? "new-password" : "current-password"} required />
        <Fel text={fel} />
        <Knapp type="submit" disabled={vantar}>{ny ? "Skapa konto" : "Logga in"}</Knapp>
        <button type="button" onClick={() => setNy(!ny)} className="min-h-12 text-lg font-semibold underline underline-offset-4">
          {ny ? "Jag har redan ett konto" : "Jag är ny här"}
        </button>
      </form>
    </Skarm>
  );
}

export function SkapaProfil({ userId, klar }: { userId: string; klar: (p: Profil) => void }) {
  const [form, setForm] = useState<Form | null>(null);
  const [namn, setNamn] = useState("");
  const { fel, vantar, kor } = useSkicka();
  const spara = async () => {
    if (!form) return;
    const p: Profil = { id: userId, name: namn.trim(), form };
    if (await kor(() => db.from("profiles").upsert(p))) klar(p);
  };
  return (
    <Skarm knappar={<Knapp disabled={!namn.trim() || !form || vantar} onClick={spara}>Fortsätt</Knapp>}>
      <Rubrik>Vem är du?</Rubrik>
      <Falt etikett="Förnamn" value={namn} maxLength={30} autoComplete="given-name" onChange={(e) => setNamn(e.target.value)} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-medium">På franska böjs vissa ord efter vem som pratar. Vilken form vill du använda om dig själv?</legend>
        {([["m", "Je suis content", "maskulin form"], ["f", "Je suis contente", "feminin form"]] as const).map(([v, fr, sv]) => (
          <button key={v} type="button" aria-pressed={form === v} onClick={() => setForm(v)}
            className={`min-h-16 rounded-2xl border-2 px-5 py-3 text-left ${form === v ? "border-black bg-black text-papper" : "border-linje bg-kort"}`}>
            <span lang="fr" className="block font-fr text-xl font-semibold">{fr}</span>
            <span className="text-base opacity-80">{sv}</span>
          </button>
        ))}
      </fieldset>
      <Fel text={fel} />
    </Skarm>
  );
}

export function ParaIhop({ synka }: { synka: () => Promise<void> }) {
  const [kod, setKod] = useState<string | null>(null);
  const [skriver, setSkriver] = useState(false);
  const [inmatad, setInmatad] = useState("");
  const { fel, vantar, kor } = useSkicka();
  useEffect(() => {
    if (!kod) return;
    const t = setInterval(() => void synka(), 2000);
    return () => clearInterval(t);
  }, [kod, synka]);

  const skapa = () =>
    kor(async () => {
      const r = await db.rpc("create_couple");
      if (r.data) setKod(r.data as string);
      return r;
    });
  const gaMed = async () => {
    if (await kor(() => db.rpc("join_couple", { p_code: inmatad }))) await synka();
  };
  const loggaUt = <button type="button" onClick={() => void db.auth.signOut()} className="min-h-12 text-lg underline underline-offset-4">Logga ut</button>;

  if (kod)
    return (
      <Skarm knappar={<Knapp variant="tyst" onClick={() => setKod(null)}>Tillbaka</Knapp>}>
        <Rubrik>Er kod</Rubrik>
        <p data-testid="kod" className="rounded-3xl bg-b py-10 text-center font-fr text-5xl font-bold tracking-[0.15em] text-white">{kod}</p>
        <p className="text-xl">Skriv in koden på den andra mobilen. Den gäller i 24 timmar.</p>
        <p className="text-lg text-dov" role="status">Väntar på att din partner går med …</p>
      </Skarm>
    );
  if (skriver)
    return (
      <Skarm knappar={<><Knapp disabled={inmatad.replace(/\W/g, "").length !== 6 || vantar} onClick={gaMed}>Gå med</Knapp><Knapp variant="tyst" onClick={() => setSkriver(false)}>Tillbaka</Knapp></>}>
        <Rubrik>Skriv in koden</Rubrik>
        <input aria-label="Kod" value={inmatad} onChange={(e) => setInmatad(e.target.value.toUpperCase())} maxLength={8} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false}
          className="w-full rounded-2xl border-2 border-linje bg-kort py-6 text-center font-fr text-4xl font-bold tracking-[0.15em] outline-none focus:border-black" />
        <Fel text={fel} />
      </Skarm>
    );
  return (
    <Skarm knappar={<><Knapp disabled={vantar} onClick={skapa}>Skapa en kod</Knapp><Knapp variant="tyst" onClick={() => setSkriver(true)}>Jag har en kod</Knapp>{loggaUt}</>}>
      <Rubrik>Koppla ihop era mobiler</Rubrik>
      <p className="text-xl">En av er skapar en kod. Den andra skriver in den. Det behövs bara en gång.</p>
      <Fel text={fel} />
    </Skarm>
  );
}
