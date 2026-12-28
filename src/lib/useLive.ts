"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { db, type Session } from "./supabase";

type Synk = { server_now: string; members: number; partner_seen_at: string | null; session: Session | null };

/**
 * Håller den här mobilen i takt med databasen.
 * Realtid ger snabba ändringar. Var femte sekund, och när skärmen tänds igen,
 * hämtas dessutom hela läget, så att en tappad anslutning alltid läker sig själv.
 */
export function useLive(userId: string) {
  const [session, setSession] = useState<Session | null>(null);
  const [medlemmar, setMedlemmar] = useState<number | null>(null);
  const [partnerHar, setPartnerHar] = useState(false);
  const [uppkopplad, setUppkopplad] = useState(true);
  const [parId, setParId] = useState<string | null>(null);
  const offset = useRef(0);
  const nu = useRef<Session | null>(null);

  const taEmot = useCallback((s: Session) => {
    const f = nu.current;
    if (f && f.id === s.id && s.version <= f.version) return;
    // Ett sent svar om en gammal lektion får inte ersätta en ny.
    if (f && f.id !== s.id && s.status !== "active") return;
    nu.current = s;
    setSession(s);
  }, []);

  const synka = useCallback(async () => {
    const start = Date.now();
    const { data, error } = await db.rpc("sync_state");
    if (error) return setUppkopplad(false);
    const s = data as Synk;
    const slut = Date.now();
    setUppkopplad(true);
    offset.current = Date.parse(s.server_now) - (start + slut) / 2;
    setMedlemmar(s.members);
    setPartnerHar(!!s.partner_seen_at && Date.parse(s.server_now) - Date.parse(s.partner_seen_at) < 15_000);
    if (s.session) return taEmot(s.session);
    const f = nu.current;
    if (f?.status === "active") {
      const { data: rad } = await db.from("lesson_sessions").select("*").eq("id", f.id).maybeSingle();
      if (rad) taEmot(rad as Session);
    }
  }, [taEmot]);

  useEffect(() => {
    void synka();
    const t = setInterval(() => void synka(), 5000);
    const vakna = () => document.visibilityState === "visible" && void synka();
    document.addEventListener("visibilitychange", vakna);
    window.addEventListener("online", vakna);
    window.addEventListener("pageshow", vakna);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vakna);
      window.removeEventListener("online", vakna);
      window.removeEventListener("pageshow", vakna);
    };
  }, [synka, userId]);

  useEffect(() => {
    if (medlemmar !== 2) return;
    void db
      .from("couple_members")
      .select("couple_id")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => setParId(data?.couple_id ?? null));
  }, [medlemmar, userId]);

  useEffect(() => {
    if (!parId) return;
    const kanal = db
      .channel(`lektion-${parId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lesson_sessions", filter: `couple_id=eq.${parId}` },
        (p) => p.new && "id" in p.new && taEmot(p.new as Session),
      )
      .subscribe((status) => status === "SUBSCRIBED" && void synka());
    return () => void db.removeChannel(kanal);
  }, [parId, synka, taEmot]);

  const stang = useCallback(() => {
    nu.current = null;
    setSession(null);
  }, []);
  const serverNu = useCallback(() => Date.now() + offset.current, []);

  return { session, medlemmar, partnerHar, uppkopplad, taEmot, synka, stang, serverNu };
}

/** Håller skärmen tänd under lektionen, där telefonen stödjer det. */
export function useTandSkarm(aktiv: boolean) {
  useEffect(() => {
    if (!aktiv || !("wakeLock" in navigator)) return;
    let las: WakeLockSentinel | null = null;
    let slut = false;
    const ta = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (l) => (slut ? void l.release() : (las = l)),
        () => {},
      );
    };
    ta();
    document.addEventListener("visibilitychange", ta);
    return () => {
      slut = true;
      document.removeEventListener("visibilitychange", ta);
      void las?.release();
    };
  }, [aktiv]);
}
