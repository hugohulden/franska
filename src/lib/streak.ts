const DAG = 86_400_000;
const dagnr = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAG);

/** En eller två missade dagar gör ingenting. Vid längre uppehåll halveras streaken. */
export function raknaStreak(dagar: string[], idag: string): number {
  const nr = [...new Set(dagar)].map(dagnr).sort((a, b) => a - b);
  let streak = 0;
  let forra: number | null = null;
  for (const d of nr) {
    if (forra !== null && d - forra > 3) streak = Math.floor(streak / 2);
    streak += 1;
    forra = d;
  }
  if (forra !== null && dagnr(idag) - forra > 3) streak = Math.floor(streak / 2);
  return streak;
}
export const idagISverige = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(new Date());
