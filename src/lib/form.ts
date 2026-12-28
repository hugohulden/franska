export type Form = "m" | "f";
/** "{Désolé|Désolée}, …" → rätt form för den som pratar. */
export const resolveForm = (text: string, form: Form) =>
  text.replace(/\{([^|}]*)\|([^}]*)\}/g, (_, m: string, f: string) => (form === "f" ? f : m));
