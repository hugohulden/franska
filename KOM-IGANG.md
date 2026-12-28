# Kom igång

Gör stegen i ordning, helst på en dator. Knapparna kan ha bytt namn sedan guiden skrevs. Fråga i chatten om något inte stämmer.

## 1. Skapa databasen i Supabase
1. Gå till **supabase.com** och välj **Start your project**. Logga in med GitHub.
2. Välj **New project**.
   - **Name:** `franska`
   - **Database password:** välj **Generate a password** och spara lösenordet på ett säkert ställe. Appen behöver det inte.
   - **Region:** Stockholm, annars en annan plats i Europa.
3. Välj **Create new project** och vänta tills det är klart.

## 2. Skapa tabellerna
1. Öppna filen `supabase/migrations/20261228000000_start.sql` här på GitHub. Tryck på kopieringsknappen uppe till höger.
2. Välj **SQL Editor** i Supabase och sedan en ny fråga.
3. Klistra in allt och tryck **Run**. Det ska stå *Success. No rows returned*.
   Om Supabase varnar för att köra frågan beror det på att den skapar säkerhetsregler. Fortsätt.
   Kör filen bara en gång.
4. Gör likadant med `supabase/migrations/20261229000000_egen_ovning.sql`.

## 3. Stäng av bekräftelsemejl
1. Gå till **Authentication**, sedan **Sign In / Providers**, och öppna **Email**.
2. Stäng av **Confirm email** och spara.

## 4. Skicka två värden i chatten
1. **Project URL**, som ser ut som `https://abcdefgh.supabase.co`. Den finns under **Connect** högst upp.
2. **Publishable key**, som börjar med `sb_publishable_`. Den finns under **Project Settings → API Keys**.

De två värdena är gjorda för att synas i webbläsaren. **Skicka aldrig** något som heter *secret* eller *service_role*, och inte heller databaslösenordet.

## 5. Slå på publiceringen
1. Öppna projektet på GitHub och gå till **Settings → Pages**.
2. Välj **GitHub Actions** under **Source**.

## 6. Lägg appen på hemskärmen (båda mobilerna)
1. Öppna appens adress i **Safari**.
2. Tryck på **dela-knappen** (fyrkant med pil uppåt) och välj **Lägg till på hemskärmen**.
3. Om det finns ett val som heter **Öppna som webbapp** ska det vara på. Tryck **Lägg till**.
4. Öppna appen **från hemskärmen** och skapa ditt konto där. Inloggningen i Safari följer inte med.

## 7. Koppla ihop er
1. Den ena trycker **Skapa en kod**.
2. Den andra trycker **Jag har en kod** och skriver in den.

## 8. Stäng dörren för andra
När båda har skapat konto: gå till **Authentication → Sign In / Providers** i Supabase, stäng av **Allow new users to sign up** och spara.

## Om något krånglar
- **Inget ljud:** höj volymen och slå av ljudlöst läge.
- **Rösten låter konstig:** gå till **Inställningar → Hjälpmedel → Uppläst innehåll → Röster → Franska** och ladda ner en röst med bättre kvalitet. Det är inte säkert att webbappar får använda den, så prova.
- **”Ingen kontakt med servern”** efter ett längre uppehåll: gratisprojekt i Supabase kan pausas. Logga in på supabase.com och välj **Restore project**.
