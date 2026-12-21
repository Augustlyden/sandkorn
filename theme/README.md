# Sandkorn

E-handel i Shopify med eget tema, Google Tag Manager/GA4 och ett eget batchverktyg
som ändrar produkter via Shopifys Admin API.

## Länkar

- Butik: https://sandkorn-maeb3pes.myshopify.com (butikslösenord: se inlämningen)
- Batchverktyg: https://sandkorn.vercel.app/ (inloggning: se inlämningen)
- Logg: https://sandkorn.vercel.app/logs

## Kravuppfyllnad

| Krav | Lösning |
|---|---|
| Produkter administreras i Shopify | 14 produkter i Shopify-adminen, uppdelade i collections Summer och Winter |
| Eget tema | `theme/` baserat på Shopify Skeleton: egna sektioner, två färgpaletter (sommar/vinter) som byts utifrån collection och produkttagg |
| Google Analytics via GTM | GTM-containern laddas via temat (ID i temainställningarna), GA4 konfigureras som tagg i GTM |
| Egen funktion via API/kod | Batchverktyget i `app/` (Node, TypeScript, Express) mot Admin GraphQL API |
| Deploy | Tema publicerat på Shopify, appen på Vercel med databas hos Neon |
| VG: loggning på egen url | Varje ändring loggas i Postgres och visas på `/logs` (med filter och sidor) |
| VG: batch där admin väljer vad och hur | Pris (procent), kategori (lägg till/ta bort/byt tagg, produkttyp) och lager (sätt/öka/minska) för produkter med en vald tagg |

## Struktur

```
theme/   Shopify-tema (Liquid, egna sektioner och snippets)
app/     Batchverktyget (Express, TypeScript)
```

## Tema

- Färger som temainställningar (`config/settings_schema.json`) och som CSS-variabler.
- Klasserna `theme-summer` och `theme-winter` sätts på `<body>` i `layout/theme.liquid`.
- Typsnitt: Special Elite (rubriker) och Inter (brödtext).

## Google Tag Manager och GA4

GTM-ID:t anges under *Temainställningar → Analytics* och skrivs ut av snippets
`gtm-head` och `gtm-body`. GA4-taggen (Google tag) körs på alla sidor och är
publicerad i GTM. Kassan ligger utanför temat och spåras inte.

## Batchverktyget

1. Admin väljer en tagg (summer/winter) och vad som ska ändras.
2. **Förhandsvisning** visar gammalt och nytt värde. Inget skickas än.
3. **Apply** räknar om planen mot aktuell data och skickar ändringarna till Shopify.
4. Varje ändring loggas (tid, körning, gammalt och nytt värde, status, fel).
5. På **Runs** kan en körning ångras. Ångra återställer bara det som appen ändrade,
   och hoppar över värden som ändrats i butiken utanför appen (`skipped`).

Skydd: inloggning (Basic Auth), formulärtoken mot CSRF, validering av indata,
spärr mot att tillämpa en förhandsvisning två gånger, och Shopifys egen kontroll
av förväntat lagersaldo vid lagerändringar.

## Teknik

TypeScript, Express, Postgres (Neon), Shopify Admin GraphQL API.
Appen autentiserar med client credentials från en app i Shopifys Dev Dashboard.

## Köra lokalt

```bash
cd app
cp .env.example .env     # fyll i värdena
npm install
npm run dev
```

Temat: `cd theme && shopify theme dev --store=sandkorn-maeb3pes.myshopify.com`

## Miljövariabler (app)

`SHOPIFY_STORE`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`,
`ADMIN_USER`, `ADMIN_PASSWORD`, `DATABASE_URL`

## Deploy

- Tema: `shopify theme push` från `theme/`, därefter publicering i adminen.
- App: Vercel med Root Directory `app` och miljövariablerna ovan.

## Begränsningar

- Gratisnivåer: Neon väcker databasen vid första anropet, och Vercel Hobby kan pausas om kvoten överskrids.
- Låset mot samtidig ångring finns bara i minnet per serverinstans.
- Spårning av köp (purchase) och samtyckeshantering (cookies) är inte implementerade.
- Förhandsvisningar loggas också, och markeras som `preview`.
