# PDFKommentar – arkitektur- og vedlikeholdsguide

## Arkitekturmål

PDFKommentar skal kunne utvides med nye funksjoner og verktøyknapper uten at
lagring, PDF-visning, OCR, navigasjon og brukergrensesnitt blir tett koblet.
Refaktorering skal være inkrementell og bakoverkompatibel. Fungerende funksjoner
skal ikke skrives om bare for å flytte kode.

## Nåværende modulgrenser

| Modul | Ansvar | Status |
| --- | --- | --- |
| `src/index.ts` | Joplin-integrasjon, notat-/PDF-tilstand, Markdown-lagring, panelopprettelse og meldingskobling | Eksisterende vert-/applikasjonskoordinator; bør deles videre |
| `src/core/pdfPathUtils.js` + `.d.ts` | Rene filsti-, URL-, filnavn- og dokument-ID-funksjoner | Frikoblet modul med Node-tester |
| `src/pdfViewer.js` | PDF-dokument, rendering, kommentarer, OCR, Math-OCR, søk, områdelenker, historikk, dialoger og verktøylinje | Fungerende, men fortsatt stor IIFE; neste hovedområde for refaktorering |
| `src/markdownPlugin.js` | Markdown-it-regler og beskyttet rendering av PDFKommentar-poster | Separat runtime-modul |
| `src/markdownPluginRuntime.js` | Samspill mellom valgte PDF-kommentarer og Markdown-panelet | Separat runtime-modul |
| `src/localization.js` | Språkvalg og oversettelse av brukergrensesnittet | Separat runtime-modul |
| `src/assets/` | Tredjeparts kjøretidsressurser (PDF.js, Tesseract, KaTeX og øvrige biblioteker) | Leverandørkode; skal ikke refaktoreres som applikasjonskode |

## Anbefalt målstruktur

Dette er målbildet for videre refaktorering. Modulene skal flyttes én gruppe om
gangen, ikke opprettes som tomme skall eller kobles inn før de har et reelt ansvar.

```text
src/
  core/
    pdfPathUtils.js
    pdfPathUtils.d.ts
    messageContracts.ts
    annotationTypes.ts
    annotationCodec.ts
  main/
    plugin.ts
    noteRepository.ts
    pdfRepository.ts
    panelController.ts
    messageRouter.ts
  viewer/
    viewerApp.js
    pdfDocument.js
    pageRenderer.js
    annotationController.js
    navigationController.js
    historyController.js
    ocrController.js
    searchController.js
    areaLinkController.js
    toolbarController.js
    dialogController.js
  markdown/
    markdownPlugin.js
    markdownPluginRuntime.js
  localization/
    localization.js
  assets/
tests/
  pdfPathUtils.test.js
  annotationCodec.test.js
  messageContracts.test.js
```

## Regler for modulgrenser

1. `core` skal være ren kode uten Joplin-API, DOM eller globale sideeffekter.
2. `main` eier Joplin-API, notatlagring, panel-livssyklus og kommunikasjon med viseren.
3. `viewer` eier DOM og PDF.js. Hver controller skal ha ett avgrenset ansvar og få avhengigheter eksplisitt gjennom konstruktør-/oppsettsparametere.
4. Meldinger mellom Joplin-prosessen og viseren skal ha sentrale typer, validerte payloads og dokumenterte svar. Ikke spre nye meldingsnavn som uformelle strenger.
5. Verktøylinjeknapper skal registreres via én kontrollert definisjon med stabil ID, oversettelsesnøkkel, ikon, gruppe, synlighets-/aktiveringsregel og handler. Ikke la hver funksjon bygge egne knapper uavhengig.
6. Event listeners, polling, tidsur og renderarbeid skal ha en tydelig eier og en eksplisitt oppryddingsfunksjon når dokument/panel byttes eller lukkes.
7. Asynkrone operasjoner skal beholde request-/generation-ID-er slik at sene svar ikke kan overskrive nyere dokumenttilstand.
8. Leverandørfiler under `src/assets/` skal holdes utenfor applikasjonsrefaktorering.

## Lagrings- og kompatibilitetsinvarianter

- `PDFD1`, `PDFK1`, `PDFH1` og `PDFL1` er vedvarende lagringskontrakter. Formatendringer krever eksplisitt migrering og bakoverkompatibel parser.
- `stableDocumentId()` må returnere samme ID for samme normaliserte filsti. Hash-algoritmen er beskyttet av en golden-value-test og skal ikke endres uten migreringsplan.
- Filstier normaliseres med eksisterende Windows-separator- og småbokstavsemantikk.
- `markdownPlugin.js` beskytter pluginposter ved Rich Text-rundtur. Dette må testes i både Markdown- og Rich Text-modus.
- PDF-/OCR-/mattebibliotekene skal lastes i samme rekkefølge og med samme runtime-eierskap.
- PDF-posisjonshistorikk, `restorePdfPosition()`, OCR-språk, Math-OCR, søk, områdelenker, PDF-bytte/import og kommentarnavigasjon skal beholde dagens oppførsel.

## Refaktoreringsrekkefølge

### Trinn 1 – grunnmur (gjennomført i denne revisjonen)

- Frikoble filsti-/identitetsfunksjonene til en ren JavaScript-modul med TypeScript-deklarasjoner.
- Legge til Node-baserte regresjonstester, inkludert golden value for stabil dokument-ID.
- Gjøre tester og duplikatkontroll til obligatorisk verifikasjon før Webpack-bygg.
- Oppdatere TypeScript-biblioteket slik at ES2015-målet også får typene for nyere standardmetoder som allerede brukes i koden.

### Trinn 2 – PDF-viseren

- Etablere tester for meldingskontrakter og lagringsserialisering før flytting.
- Dele `pdfViewer.js` i dokument-/rendering-, kommentar-, navigasjons-/historikk-, OCR-, søke-, områdelenke- og dialog-/verktøylinjekontrollere.
- Beholde `pdfViewer.js` som en liten oppstartsmodul som oppretter og kobler kontrollerne sammen.
- Flytte én funksjonsgruppe per revisjon og kjøre Joplin-regresjonstest etter hver flytting.

### Trinn 3 – Joplin-integrasjonen

- Dele `index.ts` i plugin-oppstart, notatrepository, PDF-repository, lagringskodek, panelkontroller og meldingsruter.
- Samle meldingskontrakter og validering i `core`.
- Innføre sentral verktøylinjeregistrering for fremtidige knapper og funksjoner.

## Utviklerkontroller

Kjør i prosjektroten:

```bash
npm ci
npm run verify
npm run dist
```

`npm run verify` kjører automatiske enhetstester og kontroll av dupliserte funksjonsdeklarasjoner. `npm run dist` kjører verifikasjonen på nytt før Webpack-bygg.

## Manuell Joplin-regresjonstest etter endringer i viewer/main

- åpning av ett og flere PDF-dokumenter fra samme notat
- oppretting, redigering, sletting og navigering til kommentarer
- Markdown/Rich Text-rundtur uten tap av PDFD1/PDFK1/PDFH1/PDFL1-poster
- tekstuttrekk, OCR med valgt språk og Math-OCR
- områdelenker, PDF-listeoppdatering, PDF-bytte/import og navigasjonshistorikk
- søk, nattmodus, zoom, sidetilpasning og side-/kommentarnavigasjon
- horisontal og vertikal rulling, inkludert gjenoppretting av PDF-posisjon

### Stable PDF file reads

PDF file loading is handled by `src/core/pdfFileReader.js`. It verifies that file size, modification time, and filesystem identity remain stable across a read. Brief transient changes are retried a bounded number of times. Persistent changes fail closed, and annotation saving is not enabled until the read succeeds. Request-generation checks remain authoritative: a newer PDF open request supersedes an older one.
