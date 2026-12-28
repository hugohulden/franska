"use client";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Fras } from "../lib/schema";
import type { Betyg, Seat } from "../lib/steps";
import { spela } from "../lib/audio";

export const FARG: Record<Seat, { fylld: string; ljus: string; text: string }> = {
  a: { fylld: "bg-a text-white", ljus: "bg-a-ljus", text: "text-a" },
  b: { fylld: "bg-b text-white", ljus: "bg-b-ljus", text: "text-b" },
};

/** En hel skärm: innehåll som kan rulla och knappar som alltid nås med tummen. */
export function Skarm({ children, knappar, topp, klass = "", nyckel }: { children: ReactNode; knappar?: ReactNode; topp?: ReactNode; klass?: string; nyckel?: string | number }) {
  return (
    <main className={`flex h-dvh flex-col transition-colors duration-300 ${klass}`}>
      <div className="mx-auto w-full max-w-lg px-5 pt-[max(env(safe-area-inset-top),0.75rem)]">{topp}</div>
      <div key={nyckel} className="in mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 mask-b-from-[calc(100%-1.25rem)]">
        {children}
      </div>
      {knappar && (
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)]">{knappar}</div>
      )}
    </main>
  );
}

type KnappProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "fylld" | "ljus" | "tyst" | "egen" };
export function Knapp({ variant = "fylld", className = "", ...p }: KnappProps) {
  const v = {
    fylld: "bg-black text-papper",
    ljus: "bg-papper text-black",
    tyst: "border-2 border-current bg-transparent",
    egen: "",
  }[variant];
  return (
    <button
      type="button"
      className={`min-h-16 w-full rounded-2xl px-5 py-3 text-xl font-semibold transition-transform active:scale-[0.98] disabled:opacity-55 ${v} ${className}`}
      {...p}
    />
  );
}

export function Ljud({ text, ljud }: { text: string; ljud?: string }) {
  const k = "flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-current px-3 text-lg font-semibold active:scale-[0.98]";
  return (
    <div className="flex gap-3">
      <button type="button" className={k} aria-label={`Lyssna: ${text}`} onClick={() => spela(text, { ljud })}>
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden><path d="M7 4.5v15l13-7.5z" /></svg>
        Lyssna
      </button>
      <button type="button" className={k} aria-label={`Lyssna långsamt: ${text}`} onClick={() => spela(text, { ljud, langsam: true })}>
        Långsamt
      </button>
    </div>
  );
}

/** Liten uppläsningsknapp för rader i listor. */
export function LjudRad({ fr, sv, ljud }: { fr: string; sv?: string; ljud?: string }) {
  return (
    <button type="button" onClick={() => spela(fr, { ljud })} className="flex min-h-14 w-full items-center gap-3 border-b border-linje py-3 text-left last:border-0">
      <svg viewBox="0 0 24 24" className="size-6 shrink-0 fill-current opacity-60" aria-hidden><path d="M7 4.5v15l13-7.5z" /></svg>
      <span>
        <span lang="fr" className="block font-fr text-xl font-semibold">{fr}</span>
        {sv && <span className="block text-base text-dov">{sv}</span>}
      </span>
    </button>
  );
}

const TILLTAL = { tu: "tu – till varandra", vous: "vous – till främlingar", neutral: "funkar till alla" };
export function Marken({ fras }: { fras: Fras }) {
  const m = "rounded-full border border-current px-3 py-1 text-base font-medium";
  return (
    <div className="flex flex-wrap gap-2">
      {fras.sagsAv === "personal" && <span className={m}>personalen säger det</span>}
      <span className={m}>{TILLTAL[fras.tilltal]}</span>
      {fras.ton !== "neutral" && <span className={m}>{fras.ton}</span>}
    </div>
  );
}

export function Franska({ children, stor = true }: { children: ReactNode; stor?: boolean }) {
  return (
    <p lang="fr" className={`font-fr font-bold text-balance ${stor ? "text-[2.4rem] leading-[1.12] tracking-tight" : "text-[1.7rem] leading-snug"}`}>
      {children}
    </p>
  );
}

export function Ark({ titel, stang, children }: { titel: string; stang: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={stang}
      onClick={(e) => e.target === e.currentTarget && stang()}
      aria-label={titel}
      className="ark fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-kort px-5 pt-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] text-black backdrop:bg-black/50"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{titel}</h2>
        <button type="button" onClick={stang} className="min-h-12 px-2 text-lg font-semibold underline underline-offset-4">Stäng</button>
      </div>
      {children}
    </dialog>
  );
}

export const Tur = ({ children }: { children: ReactNode }) => <h1 className="font-fr text-5xl leading-none font-extrabold tracking-tight">{children}</h1>;

export const BETYG: { v: Betyg; text: string; klass: string }[] = [
  { v: "satt", text: "Den satt", klass: "bg-b text-white" },
  { v: "osaker", text: "Osäker", klass: "bg-b-ljus text-black" },
  { v: "kunde_inte", text: "Kunde inte", klass: "bg-a-ljus text-black" },
];

export const Fel = ({ text }: { text: string | null }) =>
  text ? <p role="alert" className="rounded-xl bg-a-ljus px-4 py-3 text-lg text-a">{text}</p> : null;
