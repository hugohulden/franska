// Ritar appikonen: två pratbubblor i era två färger. Kör: node tests/ikon.cjs
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  for (const [n, s] of [["icon-192", 192], ["icon-512", 512], ["apple-touch-icon", 180]]) {
    const p = await b.newPage({ viewport: { width: s, height: s } });
    await p.setContent(`<body style="margin:0"><svg width="${s}" height="${s}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f7f1e6"/><path d="M20 28a8 8 0 0 1 8-8h30a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8H38L26 64V54a6 6 0 0 1-6-6z" fill="#842f49"/><path d="M80 48a8 8 0 0 0-8-8H46a8 8 0 0 0-8 8v16a8 8 0 0 0 8 8h18l11 9v-9a6 6 0 0 0 5-6z" fill="#1d5661" stroke="#f7f1e6" stroke-width="3"/></svg>`);
    await p.screenshot({ path: `public/${n}.png` });
  }
  await b.close();
})();
