# Refaktoreringsnotater – 2026-11-29

## Denne revisjonen

- Flyttet rene filsti-/URL-/dokument-ID-hjelpere fra TypeScript-kilde til
  `src/core/pdfPathUtils.js`, med tilhørende `pdfPathUtils.d.ts`.
- Beholdt funksjonsnavn, argumenter, returverdier, normaliseringsregler og
  dokument-ID-hash uendret. Ingen lagringsmarkører eller Joplin-data migreres.
- La til Node-tester for Windows-/POSIX-stier, URL-koding, filnavn, ugyldige
  URL-er og stabil dokumentidentitet.
- La til golden-value-test for dokument-ID. Dette beskytter eksisterende
  `PDFD1`/`PDFK1`-tilknytninger mot utilsiktet endring av hashfunksjonen.
- La til `npm run verify` og koblet verifikasjonen inn før `npm run dist`.
- Oppdaterte TypeScript `lib` til ES2020 + DOM, samtidig som target fortsatt er
  ES2015.

## Bevisst ikke endret

- Joplin-plugin-ID, manifest, versjon og byggoppsett utover verifikasjonsskript.
- `PDFD1`, `PDFK1`, `PDFH1` og `PDFL1`-formatene.
- `stableDocumentId()`-algoritmen og filstisemantikken.
- PDF-viserens brukerflyt, DOM, hendelsesbehandling, PDF.js/Tesseract/KaTeX,
  OCR, Math-OCR, søk, historikk, områdelenker, import og PDF-bytte.
- Eksisterende språkvalg, inkludert ukrainsk.

## Verifikasjon i arbeidsmiljøet

- `node --test tests/*.test.js`: bestått (6 tester).
- `node scripts/check-duplicate-functions.js`: bestått.
- Full `npm ci` / Webpack-bygg ble ikke verifisert i dette arbeidsmiljøet fordi
  installasjonen av avhengigheter ikke fullførte innen tilgjengelig kjøretid.
  Kjør derfor `npm ci`, `npm run verify` og `npm run dist` lokalt før installasjon
  i Joplin.

## Neste anbefalte arbeid

Del først `pdfViewer.js` i kontrollerne som er beskrevet i `ARCHITECTURE.md`.
Ikke flytt flere grupper samtidig. Etabler tester for meldingskontrakter og
kommentarserialisering før disse delene flyttes fra `index.ts`.

## 2026-11-30 – Stabilized PDF file reads

- Added `src/core/pdfFileReader.js` with a bounded retry when file size, modification time, or filesystem identity changes during a read.
- Added `src/core/pdfFileReader.d.ts` for the TypeScript/Joplin host boundary.
- Updated `src/index.ts` to use the stable reader when opening a PDF. A transient metadata change now triggers up to two short retries rather than immediately failing the first open.
- Stale open requests are checked before returning a file-instability message, preventing an older request from displaying a misleading error after a newer PDF selection has superseded it.
- Persistent file changes still fail safely; annotation writes remain disabled until a stable PDF buffer has been loaded.
- Added three deterministic tests for stable reads, transient changes, and persistent changes.
