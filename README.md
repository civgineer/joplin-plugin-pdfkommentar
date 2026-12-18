# PDFKommentar – Joplin-plugin

PDFKommentar lar deg knytte kommentarer, tekstuttrekk, formler og områdelenker til
PDF-dokumenter som er lenket fra Joplin-notater.

## Utvikling

Krav: Node.js og npm. Installer avhengighetene og kjør kontrollene før bygging:

```bash
npm ci
npm run verify
npm run dist
```

`npm run verify` kjører enhetstester for felles kjernelogikk og kontroll av
utilsiktede dupliserte funksjonsdeklarasjoner. `npm run dist` kjører de samme
kontrollene før pluginen bygges.

Se [ARCHITECTURE.md](./ARCHITECTURE.md) for modulansvar, lagringskontrakter,
kompatibilitetskrav og plan for videre refaktorering. Endringer i PDFD1/PDFK1/
PDFH1/PDFL1 eller stabil dokumentidentitet krever særskilt kompatibilitets- og
migreringsvurdering.
