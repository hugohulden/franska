import cafe from "../../content/lektioner/03-bestalla-pa-cafe.json";
import nod from "../../content/nodfraser.json";
import tal from "../../content/siffror.json";
import { lektionSchema, nodfraserSchema, siffrorSchema, type Fras, type Lektion } from "./schema";

// Filerna valideras när appen byggs och startar. En trasig lektion stoppar bygget.
export const lektioner: Lektion[] = [cafe].map((l) => lektionSchema.parse(l));
export const nodfraser = nodfraserSchema.parse(nod).fraser;
export const siffror = siffrorSchema.parse(tal);

export const hittaLektion = (id: string) => lektioner.find((l) => l.id === id);

const allaFraser = new Map<string, Fras>(
  [...nodfraser, ...lektioner.flatMap((l) => l.fraser)].map((f) => [f.id, f]),
);
export const hittaFras = (id: string) => allaFraser.get(id);
