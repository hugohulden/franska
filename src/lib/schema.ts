import { z } from "zod";

/** "Désolé(e)"-former skrivs {maskulin|feminin} och löses upp med resolveForm. */
const fr = z.string().min(2);
const sv = z.string().min(2);
const granskad = z.enum(["ja", "nej"]);

const fras = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  fr,
  sv,
  nar: sv,
  tilltal: z.enum(["tu", "vous", "neutral"]),
  ton: z.enum(["vardaglig", "artig", "neutral"]),
  sagsAv: z.enum(["vi", "personal"]),
  svar: z.strictObject({ fr, sv }),
  uttal: sv,
  /** Sökväg under public/, t.ex. "ljud/x.mp3". Saknas den används telefonens röst. */
  ljud: z.string().optional(),
  monster: z
    .strictObject({ mall: fr, delar: z.array(z.strictObject({ fr, sv })).min(2) })
    .optional(),
});

const lektionsfras = fras.extend({ ovning: z.tuple([sv, sv]) });

const egenskap = z.enum(["varm", "kall", "kaffe", "mjolk", "sott", "mattande"]);
const kategori = z.enum(["dryck", "mat"]);

const vara = z.strictObject({
  id: z.string(),
  fr,
  sv,
  pris: z.number().int().positive(),
  kategori,
  egenskaper: z.array(egenskap),
  slut: z.boolean(),
});

const rad = z.strictObject({ fr, sv });

const onskemal = z.strictObject({
  sv,
  /** Färdig mening för den som har Mycket hjälp. */
  fraga: rad,
  vara: z.string().optional(),
  kategori: kategori.optional(),
  har: z.array(egenskap).optional(),
  inte: z.array(egenskap).optional(),
});

const rond = z.strictObject({
  plats: sv,
  // Siffrorna i appen går till 20, så budgeten får inte vara högre.
  budget: z.number().int().positive().max(20),
  onskemal: z.array(onskemal).min(2),
  meny: z.array(vara).min(4),
});

const replik = z.strictObject({ ledtrad: sv, borjan: fr, fr });
const guide = z.strictObject({ start: rad, slut: z.array(rad).min(1), snabba: z.array(rad).min(1) });
const roll = z.strictObject({ titel: sv, uppgift: sv, repliker: z.array(replik).min(3), guide });
const personalroll = roll.extend({ guide: guide.extend({ kanHora: z.array(rad).min(1) }) });

export const lektionSchema = z.strictObject({
  id: z.string().regex(/^\d{2}-[a-z0-9-]+$/),
  nummer: z.number().int().min(1),
  titel: sv,
  titelFr: fr,
  granskad,
  beskrivning: sv,
  fraser: z.array(lektionsfras).min(5).max(6),
  /** Vilka fraser som är nya första och andra gången. Tredje gången tränas alla. */
  omgangar: z.tuple([z.array(z.string()).min(2).max(3), z.array(z.string()).min(2).max(3)]),
  uttalstips: z.strictObject({
    rubrik: sv,
    text: sv,
    exempel: z.array(z.strictObject({ fr, ljud: sv })).min(1),
  }),
  uppdrag: z.strictObject({
    typ: z.literal("bestallning"),
    gast: roll,
    personal: personalroll,
    dialog: z.array(rad.extend({ vem: z.enum(["gast", "personal"]) })).min(4),
    varianter: z.array(z.strictObject({ id: z.string(), ronder: z.tuple([rond, rond]) })).min(2),
  }),
});

export const nodfraserSchema = z.strictObject({ granskad, fraser: z.array(fras).min(4) });
export const siffrorSchema = z.array(z.strictObject({ tal: z.number().int(), fr: z.string() }));

export type Fras = z.infer<typeof fras>;
export type Lektionsfras = z.infer<typeof lektionsfras>;
export type Lektion = z.infer<typeof lektionSchema>;
export type Rond = z.infer<typeof rond>;
export type Vara = z.infer<typeof vara>;
export type Onskemal = z.infer<typeof onskemal>;
export type Roll = z.infer<typeof roll>;
export type Personalroll = z.infer<typeof personalroll>;
export type Rad = z.infer<typeof rad>;
export type Replik = z.infer<typeof replik>;
