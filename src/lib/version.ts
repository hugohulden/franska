"use client";
import { useEffect } from "react";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const min = process.env.NEXT_PUBLIC_VERSION ?? "";

/**
 * Hemskärmsappar kan ligga kvar med gammal kod länge. Båda mobilerna måste ha samma version
 * för att räkna fram samma steg, så startsidan laddar om sig själv när det finns en ny.
 */
export function useNyVersion() {
  useEffect(() => {
    if (!min) return;
    const kolla = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`${base}/version.txt?t=${Date.now()}`, { cache: "no-store" });
        const ny = r.ok ? (await r.text()).trim() : "";
        // Har vi redan försökt ladda just den versionen väntar vi, så att det aldrig blir en slinga.
        if (/^[0-9a-f]{7,40}$/.test(ny) && ny !== min && !location.search.includes(ny)) location.replace(`${base}/?v=${ny}`);
      } catch {
        // Inget nät just nu. Vi kollar igen nästa gång appen öppnas.
      }
    };
    void kolla();
    document.addEventListener("visibilitychange", kolla);
    return () => document.removeEventListener("visibilitychange", kolla);
  }, []);
}
