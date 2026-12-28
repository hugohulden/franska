/** Ljudfil om den finns, annars telefonens franska röst. Får bara anropas från ett tryck (krav i iOS). */
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
let spelare: HTMLAudioElement | null = null;
let aktuell: SpeechSynthesisUtterance | null = null; // iOS slutar annars prata mitt i

const KVALITET = [/premium/i, /enhanced|förbättrad/i, /audrey|aurélie|thomas|marie|google/i];
function franskRost(): SpeechSynthesisVoice | undefined {
  const roster = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase() === "fr-fr");
  for (const k of KVALITET) {
    const r = roster.find((v) => k.test(v.name));
    if (r) return r;
  }
  return roster[0];
}

export const harRost = () => typeof window !== "undefined" && "speechSynthesis" in window;

function lasUpp(text: string, langsam: boolean) {
  if (!harRost()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/…/g, " "));
  u.lang = "fr-FR";
  const rost = franskRost();
  if (rost) u.voice = rost;
  u.rate = langsam ? 0.55 : 0.92;
  aktuell = u;
  speechSynthesis.speak(aktuell);
}

export function spela(text: string, opt: { langsam?: boolean; ljud?: string } = {}) {
  spelare?.pause();
  if (!opt.ljud) return lasUpp(text, !!opt.langsam);
  if (harRost()) speechSynthesis.cancel();
  spelare = new Audio(`${base}/${opt.ljud}`);
  spelare.playbackRate = opt.langsam ? 0.7 : 1;
  spelare.play().catch(() => lasUpp(text, !!opt.langsam));
}
