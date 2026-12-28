import { createClient } from "@supabase/supabase-js";
import type { Seat, Betyg } from "./steps";
import type { Form } from "./form";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "";
export const konfigurerad = url !== "" && key !== "";
export const db = createClient(url || "http://saknas.invalid", key || "saknas");

/** Hur mycket hjälp personen vill ha i lektionen. */
export type Stod = "mycket" | "mindre";
export type Profil = { id: string; name: string; form: Form; stod?: Stod };
export type Session = {
  id: string;
  couple_id: string;
  lesson_id: string;
  run_number: number;
  starter_seat: Seat;
  warmup: string[];
  step: number;
  phase: string;
  phase_started_at: string;
  paused_at: string | null;
  ready: Seat[];
  answers: Record<string, Partial<Record<Seat, unknown>>>;
  version: number;
  status: "active" | "completed" | "abandoned";
  completed_at: string | null;
};
export type Betygsrad = { phrase_id: string; rating: Betyg; created_at: string; user_id: string; session_id: string };

const FEL: [RegExp, string][] = [
  [/invalid login credentials/i, "Fel e-post eller lösenord."],
  [/already registered|already exists/i, "Det finns redan ett konto med den e-posten. Välj Logga in."],
  [/signups? not allowed|signup.*disabled/i, "Nya konton är avstängda i Supabase."],
  [/password.*(at least|weak|short)/i, "Lösenordet är för kort. Använd minst 8 tecken."],
  [/not confirmed/i, "E-posten är inte bekräftad. Stäng av ”Confirm email” i Supabase, eller tryck på länken i mejlet."],
  [/valid.*email|email.*invalid/i, "E-postadressen ser inte rätt ut."],
  [/rate limit|too many/i, "För många försök. Vänta en stund och försök igen."],
  [/review_cards|save_review|'stod'|"stod"/, "Databasen behöver uppdateras. Kör filen 20261229000000_egen_ovning.sql i Supabase."],
  [/fel_kod/, "Koden stämmer inte, eller så har den gått ut."],
  [/egen_kod/, "Det där är din egen kod. Skriv in den på den andra mobilen."],
  [/redan_ihopkopplad/, "Du är redan ihopkopplad med någon."],
  [/inget_par/, "Ni är inte ihopkopplade än."],
  [/fetch|network|load failed/i, "Ingen kontakt med servern. Kontrollera nätet och försök igen."],
];
export function felText(e: unknown): string {
  const m = e && typeof e === "object" && "message" in e ? String(e.message) : String(e);
  return FEL.find(([r]) => r.test(m))?.[1] ?? `Något gick fel: ${m}`;
}
