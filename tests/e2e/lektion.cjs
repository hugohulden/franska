// Två iPhone-fönster kör hela lektionen som två personer. Kräver lokal Supabase och ett bygge i out/.
// Kör: node tests/e2e/lektion.cjs   (skärmbilder: SKARM=mapp node …)
const { chromium, devices } = require("playwright");
const { execFileSync } = require("child_process");
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const BAS = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SKARM = process.env.SKARM;
const lektion = JSON.parse(fs.readFileSync(path.join(__dirname, "../../content/lektioner/03-bestalla-pa-cafe.json")));
const typer = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
let version = "aaaaaaa"; // samma som NEXT_PUBLIC_VERSION i bygget
const server = http.createServer((q, r) => {
  let u = q.url.split("?")[0];
  if (u === `${BAS}/version.txt`) return r.writeHead(200).end(version);
  if (!u.startsWith(BAS)) return r.writeHead(404).end();
  u = u.slice(BAS.length);
  if (u === "" || u.endsWith("/")) u += "/index.html";
  const f = path.join(__dirname, "../../out", u);
  if (!fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": typer[path.extname(f)] ?? "text/plain" }).end(fs.readFileSync(f));
});
const logg = (t) => console.log("✓", t);

/** Billigaste sättet att uppfylla önskemålen med det som finns inne. */
function facitFor(rond) {
  const ok = (v, o) =>
    !v.slut && (!o.vara || o.vara === v.id) && (!o.kategori || o.kategori === v.kategori) &&
    (o.har ?? []).every((e) => v.egenskaper.includes(e)) && !(o.inte ?? []).some((e) => v.egenskaper.includes(e));
  return rond.onskemal.map((o) => rond.meny.filter((v) => ok(v, o)).sort((a, b) => a.pris - b.pris)[0]);
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${server.address().port}${BAS}/`;
  const webb = await chromium.launch();
  const fel = [];
  let n = 0;
  const bild = async (p, namn) => {
    const bredd = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert(bredd[0] <= bredd[1], `För brett: ${namn}`);
    if (!SKARM) return;
    await p.waitForTimeout(320);
    await p.screenshot({ path: path.join(SKARM, `${String(++n).padStart(2, "0")}-${namn}.png`) });
  };
  const ny = async (namn) => {
    const { defaultBrowserType, ...mobil } = devices["iPhone 13"];
    const c = await webb.newContext(mobil);
    await c.addInitScript(() => {
      window.sagt = [];
      const o = speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak = (u) => { window.sagt.push([u.text, u.lang, u.rate]); o(u); };
    });
    c.on("page", (p) => { p.on("pageerror", (e) => fel.push(`${namn}: ${e}`)); p.setDefaultTimeout(9000); });
    const p = await c.newPage();
    await p.goto(url);
    return { c, p, namn };
  };
  const knapp = (p, t) => p.getByRole("button", { name: t, exact: true });
  const tryck = (p, t) => knapp(p, t).click();
  const rubrik = (p, t) => p.getByRole("heading", { name: t, exact: true });

  const A = await ny("Hugo"), B = await ny("Elin");
  const id = Date.now();
  await bild(A.p, "logga-in");
  for (const [m, form] of [[A, "maskulin"], [B, "feminin"]]) {
    await tryck(m.p, "Jag är ny här");
    await m.p.getByLabel("E-post").fill(`${m.namn}-${id}@example.com`.toLowerCase());
    await m.p.getByLabel("Lösenord").fill("hemligt123");
    await tryck(m.p, "Skapa konto");
    await m.p.getByLabel("Förnamn").fill(m.namn);
    await m.p.getByRole("button", { name: form }).click();
    if (m === A) await bild(A.p, "profil");
    await tryck(m.p, "Fortsätt");
  }
  await tryck(A.p, "Skapa en kod");
  const kod = await A.p.getByTestId("kod").innerText();
  await bild(A.p, "kod");
  await tryck(B.p, "Jag har en kod");
  await B.p.getByLabel("Kod").fill(kod);
  await tryck(B.p, "Gå med");
  await A.p.getByText("Elin är också här.").waitFor();
  await B.p.getByText("Hugo är också här.").waitFor();
  await tryck(B.p, "Mindre hjälp"); // Hugo kör med mycket hjälp, som är förvalt
  await B.p.locator("[aria-pressed=true]", { hasText: "Mindre hjälp" }).waitFor();
  assert.equal(await A.p.getByText("Öva själv").count(), 0); // inget att öva på än
  { const v = await knapp(A.p, "Mycket hjälp").boundingBox(), n = await knapp(A.p, "Starta lektionen").boundingBox(); assert(v.y + v.height <= n.y, "hjälpvalet syns inte"); }
  await bild(A.p, "hem");
  logg("konton, profiler och ihopparning");

  const uppvarmning = async (X, Y, stor) => {
    for (let i = 0; i < 4; i++) {
      const [f, s] = i % 2 ? [Y, X] : [X, Y];
      await rubrik(f.p, "Du förhör").waitFor();
      await rubrik(s.p, "Du svarar").waitFor();
      if (stor && i === 0) { await bild(f.p, "forhor-fragar"); await bild(s.p, "forhor-svarar"); }
      // Tre tryck i samma ögonblick får bara gå ett steg.
      if (stor && i === 1) await knapp(f.p, "Klart, nästa").evaluate((b) => { b.click(); b.click(); b.click(); });
      else await tryck(f.p, "Klart, nästa");
    }
  };
  const bada = (t) => Promise.all([tryck(A.p, t), tryck(B.p, t)]);

  // ---- Första gången: Hugo börjar ----
  await tryck(A.p, "Starta lektionen");
  await knapp(B.p, "Jag är redo").waitFor(); // Elins mobil öppnar lektionen själv
  await bild(A.p, "redo");
  await tryck(A.p, "Testa ljudet");
  assert.equal((await A.p.evaluate(() => window.sagt))[0][1], "fr-FR");
  await tryck(A.p, "Jag är redo");
  await A.p.getByText("Väntar på Elin …").first().waitFor();
  await tryck(B.p, "Jag är redo");
  await uppvarmning(A, B, true);
  logg("uppvärmning med turbyte, trippeltryck gick ett steg");
  await A.p.getByText("Dagens uttalstips").waitFor();
  await bild(A.p, "tips");
  await bada("Vi har provat");

  for (let i = 0; i < 3; i++) {
    await A.p.getByText(`Fras ${i + 1} av 3`).waitFor();
    await B.p.getByText(`Fras ${i + 1} av 3`).waitFor();
    if (i === 0) {
      await bild(A.p, "lyssna");
      await A.p.getByRole("button", { name: /^Lyssna långsamt: Bonjour/ }).click();
      const s = await A.p.evaluate(() => window.sagt.at(-1));
      assert(s[2] < 0.7 && s[0].startsWith("Bonjour, je voudrais"));
      await B.p.close(); // Elin stänger appen helt mitt i lektionen
      await tryck(A.p, "Jag har sagt den högt");
      await A.p.getByText("Elin är borta just nu").waitFor({ timeout: 25000 });
      await bild(A.p, "partner-borta");
      B.p = await B.c.newPage();
      await B.p.goto(url);
      await B.p.getByText("Fras 1 av 3").waitFor();
      await A.p.getByText("Elin är borta just nu").waitFor({ state: "detached" });
      await tryck(B.p, "Jag har sagt den högt");
      logg("Elin stängde appen och kom tillbaka till samma fras");
    } else await bada("Jag har sagt den högt");
    for (const o of [0, 1]) {
      const [t, l] = (i + o) % 2 ? [B, A] : [A, B];
      await rubrik(t.p, "Du pratar").waitFor();
      await rubrik(l.p, "Du lyssnar").waitFor();
      assert.equal(await knapp(t.p, "Visa frasen").count(), t === B ? o : 0); // frasen göms andra gången, men inte med mycket hjälp
      if (i === 0) { await bild(t.p, "pratar"); await bild(l.p, "lyssnar"); }
      if (i === 2 && o === 0) {
        await t.c.setOffline(true); // nätet försvinner medan den andra går vidare
        await tryck(l.p, "Jag förstod dig");
        await rubrik(l.p, "Du pratar").waitFor();
        await t.p.getByText("Ingen kontakt.").waitFor({ timeout: 15000 });
        await t.c.setOffline(false);
        await rubrik(t.p, "Du lyssnar").waitFor({ timeout: 12000 });
        logg("tappat nät: mobilen kom ikapp av sig själv");
      } else await tryck(l.p, "Jag förstod dig");
    }
  }
  logg("tre fraser, båda sa varje fras");
  await rubrik(A.p, "Läs tillsammans").waitFor();
  await rubrik(B.p, "Läs tillsammans").waitFor();
  await bild(A.p, "dialog");
  await bada("Vi har läst den");

  const tid = async (p) => {
    const [m, s] = (await p.getByRole("timer").innerText()).split(":").map(Number);
    return m * 60 + s;
  };
  for (const r of [0, 1]) {
    const [G, S] = r ? [B, A] : [A, B];
    const rond = lektion.uppdrag.varianter[0].ronder[r];
    await rubrik(G.p, "Gäst").waitFor(); // rollkortet
    await rubrik(S.p, "Servitör").waitFor();
    await bild(G.p, `roll-${r}`);
    await bada("Jag förstår min roll");
    await S.p.getByText("Du hälsar först").waitFor();
    await G.p.getByText("hälsar först").waitFor();
    // Gästen ser inte menyn. Servitören ser varken budget eller önskemål.
    const gt = await G.p.locator("main").innerText(), st = await S.p.locator("main").innerText();
    assert(gt.includes(`${rond.budget} €`) && !gt.includes("slut i dag") && gt.match(/\d+ €/g).length === 1);
    assert(st.includes("slut i dag") && !st.includes("Högst") && !st.includes(rond.onskemal[0].sv));
    assert(st.includes(rond.meny[0].sv)); // översatt i omgång ett, och alltid med mycket hjälp
    const ruta = await G.p.getByText(`${rond.budget} €`).boundingBox();
    assert(ruta.y + ruta.height < 480, "budgeten syns inte utan att rulla");
    await bild(G.p, `gast-${r}`);
    await bild(S.p, `servitor-${r}`);
    if (r === 0) {
      // Steg för steg: hälsa, varje önskemål, betala.
      const rader = 3 + new Set(rond.onskemal.map((o) => o.sv)).size;
      for (let i = 1; i < rader; i++) {
        await G.p.getByText(`Säg nu, ${i} av ${rader}`).waitFor();
        await tryck(G.p, "Nästa");
        if (i === 2) { await G.p.getByText("Qu'est-ce que vous avez comme boisson chaude sans lait ?").waitFor(); const r = await G.p.getByRole("button", { name: /^Lyssna långsamt/ }).boundingBox(), n = await knapp(G.p, "Nödfraser").boundingBox(); assert(r.y + r.height <= n.y, "hela meningen med ljud syns inte"); await bild(G.p, "guide-gast"); }
      }
      assert(await knapp(G.p, "Nästa").isDisabled());
      await tryck(G.p, "Hjälp");
      await G.p.getByText("Fråga om det är mjölk i.").click();
      await tryck(G.p, "Visa början");
      await G.p.getByText("Il y a…").waitFor();
      await tryck(G.p, "Visa hela meningen");
      await G.p.getByText("Il y a du lait dedans ?").waitFor();
      await bild(G.p, "hjalp-3");
      await tryck(G.p, "Stäng");
      await tryck(S.p, "Nödfraser");
      await S.p.getByRole("dialog").getByText("Tu peux répéter ?").waitFor();
      await bild(S.p, "nodfraser");
      await tryck(S.p, "Stäng");
      await tryck(S.p, "Siffror");
      await bild(S.p, "siffror");
      await tryck(S.p, "Stäng");
      const [ta, tb] = await Promise.all([tid(A.p), tid(B.p)]);
      assert(Math.abs(ta - tb) <= 1 && ta > 240, `klockor ${ta} ${tb}`);
      const fore = await tid(A.p);
      await tryck(A.p, "Pausa");
      await rubrik(B.p, "Paus").waitFor();
      await bild(B.p, "paus");
      await B.p.waitForTimeout(3500);
      await B.p.reload();
      await tryck(B.p, "Fortsätt lektionen");
      await A.p.getByRole("timer").waitFor();
      const efter = await tid(A.p);
      assert(fore - efter <= 2, `pausen åt tid: ${fore} till ${efter}`);
      logg("samma klocka på båda mobilerna, och den stod still i pausen");
    } else {
      const slut = rond.meny.find((v) => v.slut);
      await S.p.getByRole("listitem").filter({ hasText: slut.fr }).getByRole("button").click();
      await S.p.getByText("Désolé, il n'y en a plus.").waitFor();
      assert.equal(await knapp(S.p, "Skriv upp på notan").count(), 0);
      await tryck(S.p, "Stäng");
      const val = facitFor(rond);
      for (const v of val) {
        await S.p.getByRole("listitem").filter({ hasText: v.sv }).getByRole("button").click();
        if (v === val[0]) await bild(S.p, "guide-servitor");
        await tryck(S.p, "Skriv upp på notan");
      }
      await S.p.getByText(`Notan: ${val.reduce((x, v) => x + v.pris, 0)} €`).scrollIntoViewIfNeeded();
      await S.p.getByText("Ça fait onze euros, s'il vous plaît.").waitFor();
      await bild(S.p, "notan");
      await tryck(S.p, "Hjälp");
      await S.p.getByText("Det här kan gästen säga").waitFor();
      await S.p.getByText("Säg att något är slut.").click();
      await tryck(S.p, "Visa början");
      await tryck(S.p, "Visa hela meningen");
      await S.p.getByText("Désolé, il n'y en a plus.").waitFor(); // Hugo valde maskulin form
      await tryck(S.p, "Stäng");
    }
    await tryck(G.p, "Vi är klara");
    const facit = facitFor(rond);
    const summa = facit.reduce((x, v) => x + v.pris, 0);
    for (const m of [G, S]) {
      await rubrik(m.p, "Vad blev det?").waitFor();
      // Servitören med mycket hjälp har redan skrivit upp beställningen.
      if (!(r === 1 && m === S)) for (const v of facit) await m.p.getByRole("button", { name: `Fler: ${v.fr}`, exact: true }).click();
      await m.p.getByLabel("Summa i euro").fill(String(summa + (r === 1 && m === S ? 1 : 0)));
      if (r === 0 && m === G) await bild(m.p, "svar");
      await tryck(m.p, "Klar");
    }
    for (const m of [G, S]) await rubrik(m.p, r ? "Nästan!" : "Parfait !").waitFor();
    await bild(G.p, `resultat-${r}`);
    await tryck(G.p, r ? "Till avslutet" : "Byt roller");
    logg(r ? "omgång 2 med bytta roller, fel summa upptäcktes" : "omgång 1 löst");
  }
  await A.p.getByText("Hur gick det för dig?").waitFor();
  await bild(A.p, "betyg");
  for (const m of [A, B])
    for (let i = 0; i < 3; i++) {
      await m.p.getByText(`Hur gick det för dig? ${i + 1} av 3`).waitFor();
      await tryck(m.p, m === A && i === 2 ? "Kunde inte" : "Den satt");
    }
  for (const m of [A, B]) await m.p.getByText("1 dag tillsammans.").waitFor();
  await A.p.getByText("Ça fait combien ?").waitFor();
  await bild(A.p, "klart");
  for (const m of [A, B]) { await tryck(m.p, "Till startsidan"); await m.p.getByText("Ni har kört den 1 gång.").waitFor(); }
  logg("hela lektionen klar, svar och streak sparade");

  // ---- Egen övning: Hugo övar, Elins kort påverkas inte ----
  { const v = await knapp(A.p, "Mycket hjälp").boundingBox(), n = await knapp(A.p, "Starta lektionen").boundingBox(); assert(v.y + v.height <= n.y, "hjälpvalet syns inte"); }
  await bild(A.p, "hem-efter");
  await tryck(A.p, "Öva själv, 4 kort");
  for (let i = 0; i < 5; i++) {
    await A.p.getByText(`${i === 0 ? 4 : 5 - i} kvar`).waitFor();
    await rubrik(A.p, "Lyssna").waitFor();
    if (i === 0) await bild(A.p, "ova-lyssna");
    if (i === 4) await A.p.getByText("en gång till").waitFor(); // det missade kortet kommer igen
    await tryck(A.p, "Visa svaret");
    if (i === 0) await bild(A.p, "ova-svar");
    await tryck(A.p, i === 0 ? "Kunde inte" : "Den satt");
  }
  await A.p.getByText("3 av 4 satt direkt.").waitFor();
  await tryck(A.p, "Till startsidan");
  await A.p.getByText("Du har övat klart själv för i dag.").waitFor();
  await B.p.reload();
  await knapp(B.p, "Öva själv, 4 kort").waitFor();
  logg("egen övning: missat kort kom igen, separata scheman");
  // Låtsas att fyra dagar har gått genom att flytta Hugos kort bakåt i tiden.
  execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-qc",
    `update review_cards set due = due - interval '4 days', card = jsonb_set(card, '{last_review}', to_jsonb(coalesce((card->>'last_review')::timestamptz, now()) - interval '4 days')) where user_id = (select id from auth.users where email = 'hugo-${id}@example.com')`]);
  await A.p.reload();
  await A.p.getByRole("button", { name: /^Öva själv/ }).click();
  let sager = 0;
  while (!(await rubrik(A.p, "Voilà !").isVisible())) {
    if (await rubrik(A.p, "Säg det högt").isVisible()) {
      if (sager++ === 0) { await tryck(A.p, "Visa början"); await bild(A.p, "ova-saga"); }
    }
    await tryck(A.p, "Visa svaret");
    await tryck(A.p, "Den satt");
    await A.p.waitForFunction(() => !document.querySelector("main").innerText.includes("Osäker"));
  }
  assert(sager >= 1, "inga säga-kort kom tillbaka");
  await tryck(A.p, "Till startsidan");
  logg("efter fyra dagar kom frasen tillbaka, nu för att sägas högt");

  // ---- Andra gången: Elin börjar, och frasen Hugo missade kommer först ----
  await tryck(B.p, "Starta lektionen");
  await knapp(A.p, "Jag är redo").waitFor();
  await bada("Jag är redo");
  await rubrik(B.p, "Du förhör").waitFor();
  await B.p.getByText("Ça fait combien ?").waitFor();
  await uppvarmning(B, A, false);
  logg("andra gången: Elin börjar, missad fras kommer först");

  await tryck(A.p, "Pausa");
  await tryck(B.p, "Avbryt lektionen");
  await tryck(B.p, "Ja, avbryt lektionen");
  for (const m of [A, B]) await knapp(m.p, "Starta lektionen").waitFor();
  await A.p.reload();
  await knapp(A.p, "Starta lektionen").waitFor();
  logg("avbryta fungerar, och Hugo är fortfarande inloggad efter omladdning");
  version = "bbbbbbb";
  await A.p.reload();
  await A.p.waitForURL("**/?v=bbbbbbb");
  await knapp(A.p, "Starta lektionen").waitFor();
  await A.p.waitForTimeout(800);
  assert(A.p.url().endsWith("?v=bbbbbbb"));
  logg("ny version laddas en gång, utan slinga");
  assert.deepEqual(fel, []);
  await webb.close();
  server.close();
  console.log("KLART");
})().catch((e) => { console.error(e); process.exit(1); });
