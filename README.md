# Franska för två

Webbapp där två svenskar lär sig franska genom att prata med varandra. Hittills finns lektion 3, Beställa på café, och egen övning med FSRS.

- **Sätta upp appen:** [KOM-IGANG.md](KOM-IGANG.md)
- **Franska att granska:** [GRANSKA.md](GRANSKA.md)
- **Lektionerna:** `content/`, valideras av `src/lib/schema.ts`

Next.js som statiska filer på GitHub Pages. Supabase sköter inloggning, databas och realtid.

## Utveckling
```bash
npm install
npx supabase start      # kräver Docker
cp .env.example .env.local   # fyll i adress och publishable key från raden ovan
npm run dev
```
Tester: `npm test` (innehåll och regler), `npm run test:db` (databas och säkerhet), `npm run test:e2e` (två mobiler kör hela lektionen).

Lektionens läge är en rad i `lesson_sessions`. Mobilerna räknar fram samma steglista (`src/lib/steps.ts`), och funktionen `advance_step` ser till att den bara går ett steg i taget.
