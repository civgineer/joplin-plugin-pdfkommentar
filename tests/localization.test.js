'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadLocalization(initialText) {
    const textNode = { nodeType: 3, nodeValue: initialText };
    const root = {
        nodeType: 9,
        lang: 'no',
        querySelectorAll: () => [],
    };
    const document = {
        documentElement: root,
        createTreeWalker: () => {
            let visited = false;
            return {
                currentNode: root,
                nextNode() {
                    if (visited) return null;
                    visited = true;
                    this.currentNode = textNode;
                    return textNode;
                },
            };
        },
    };
    class MutationObserver {
        observe() {}
    }
    const window = {};
    const context = {
        document,
        window,
        NodeFilter: { SHOW_TEXT: 4 },
        MutationObserver,
        console: { info() {} },
    };
    const source = fs.readFileSync(path.join(__dirname, '../src/localization.js'), 'utf8');
    vm.runInNewContext(source, context, { filename: 'localization.js' });
    return { textNode, setLocale: window.PDFKOMMENTAR_SET_LOCALE, translate: window.PDFKOMMENTAR_TRANSLATE };
}

test('translates the dynamic OCR language label when the UI language changes', () => {
    const ui = loadLocalization('Språk: Norsk ▾');
    ui.setLocale('de');
    assert.equal(ui.textNode.nodeValue, 'Sprache: Norsk ▾');
});

test('translates dynamic status messages using their localized prefix', () => {
    const ui = loadLocalization('Kunne ikke vise PDF: Testfeil');
    ui.setLocale('en');
    assert.equal(ui.textNode.nodeValue, 'Could not display PDF: Testfeil');
});


test('translates the Change PDF dialog labels in German', () => {
    const ui = loadLocalization('PDF-lenker i nåværende notat');
    ui.setLocale('de');
    assert.equal(ui.textNode.nodeValue, 'PDF-Links in der aktuellen Notiz');
});

test('translates the Change PDF empty state in Ukrainian', () => {
    const ui = loadLocalization('Fant ingen PDF-lenker i dette notatet.');
    ui.setLocale('uk');
    assert.equal(ui.textNode.nodeValue, 'У цій нотатці не знайдено посилань на PDF.');
});

test('translates the missing-file state in French', () => {
    const ui = loadLocalization('mangler');
    ui.setLocale('fr');
    assert.equal(ui.textNode.nodeValue, 'manquant');
});

test('translates the Change PDF action button in Spanish', () => {
    const ui = loadLocalization('Bytt');
    ui.setLocale('es');
    assert.equal(ui.textNode.nodeValue, 'Reemplazar');
});

test('translates file validation errors in German', () => {
    const ui = loadLocalization('Den valgte filen er ikke en PDF.');
    ui.setLocale('de');
    assert.equal(ui.textNode.nodeValue, 'Die ausgewählte Datei ist keine PDF-Datei.');
});


test('translates diagram editor controls into German', () => {
    const ui = loadLocalization('Diagrameditor');
    ui.setLocale('de');
    assert.equal(ui.translate('Koble figurer'), 'Formen verbinden');
    assert.equal(ui.translate('Lagre diagram'), 'Diagramm speichern');
    assert.equal(ui.translate('Zoom inn'), 'Vergrößern');
});

test('translates diagram editor prompts and status messages into Ukrainian', () => {
    const ui = loadLocalization('Diagrameditor');
    ui.setLocale('uk');
    assert.equal(ui.translate('Tekst i figur:'), 'Текст у фігурі:');
    assert.equal(ui.translate('Kunne ikke lagre: Kunne ikke lagre diagrammet'), 'Не вдалося зберегти: Kunne ikke lagre diagrammet');
});

test('translates diagram editor controls into French', () => {
    const ui = loadLocalization('Diagrameditor');
    ui.setLocale('fr');
    assert.equal(ui.translate('Figurer'), 'Formes');
    assert.equal(ui.translate('Tilpass'), 'Ajuster');
});

test('diagram editor has a complete English fallback for additional UI languages', () => {
    const ui = loadLocalization('Diagrameditor');
    ui.setLocale('cs');
    assert.equal(ui.translate('Diagrameditor'), 'Diagram editor');
    assert.equal(ui.translate('Eksport'), 'Export');
    assert.equal(ui.translate('Kopier eksport'), 'Copy export');
});

test('diagram editor export labels are translated in supported languages', () => {
    const ui = loadLocalization('Eksport av diagram');
    ui.setLocale('de');
    assert.equal(ui.translate('Eksport av diagram'), 'Diagrammexport');
    assert.equal(ui.translate('Kopier eksport'), 'Export kopieren');
});

test('translates the new shape text editor and remove-connections controls', () => {
    const ui = loadLocalization('Diagrameditor');
    ui.setLocale('de');
    assert.equal(ui.translate('Fjern piler'), 'Pfeile entfernen');
    assert.equal(ui.translate('Avhengighet'), 'Abhängigkeit');
    assert.equal(ui.translate('Rediger figurtekst'), 'Formtext bearbeiten');
    assert.equal(ui.translate('Bruk tekst'), 'Text übernehmen');
    ui.setLocale('uk');
    assert.equal(ui.translate('Fjern piler'), 'Видалити стрілки');
    assert.equal(ui.translate('Avhengighet'), 'Залежність');
    assert.equal(ui.translate('Rediger figurtekst'), 'Редагувати текст фігури');
});

test('new diagram controls have an English fallback for additional languages', () => {
    const ui = loadLocalization('Diagrameditor');
    ui.setLocale('cs');
    assert.equal(ui.translate('Fjern piler'), 'Remove arrows');
    assert.equal(ui.translate('Avhengighet'), 'Dependency');
    assert.equal(ui.translate('Rediger figurtekst'), 'Edit shape text');
});

test('cross-link controls and messages are translated in every selectable language', () => {
    const ui = loadLocalization('Krysslenke');
    const languages = ['en', 'de', 'fr', 'es', 'it', 'da', 'sv', 'fi', 'nl', 'pl', 'pt', 'uk'];
    const keys = [
        'Krysslenke', 'Marker 1', 'Marker 2',
        'Opprett lenke til et område i et annet Joplin-notat',
        'Marker kildeområdet i dette dokumentet',
        'Åpne et annet notat og marker målområdet',
        'Velg kildeområde', 'Velg målområde i annet notat',
        'Marker kildeområdet i dette dokumentet.',
        'Åpne et annet Joplin-notat og marker målområdet.',
        'Krysslenke deaktivert.', 'Krysslenke kunne ikke startes: ',
        'Krysslenke opprettet.', 'Krysslenke kunne ikke opprettes: ',
        'Lenkemodus deaktivert.', 'Marker kildeområdet, deretter målområdet.'
    ];
    for (const language of languages) {
        ui.setLocale(language);
        for (const key of keys) {
            const translated = ui.translate(key);
            assert.ok(translated && translated !== key, `${language} is missing translation for: ${key}`);
        }
    }
});

test('cross-link button keeps dark text in both themes and shares toolbar button palette', () => {
    const source = fs.readFileSync(path.join(__dirname, '../src/pdfViewer.js'), 'utf8');
    assert.match(source, /#toolbar #crossPdfLinkButton,[\s\S]*?color:\s*#26313b\s*!important/);
    assert.match(source, /--pdfk-button-bg:\s*#e8ebef/);
    assert.match(source, /#toolbar button\.active,[\s\S]*?--pdfk-button-active-bg/);
});

test('translates the Diagram toolbar button in every selectable language', () => {
    const ui = loadLocalization('Diagram');
    const expected = {
        en: 'Diagram', de: 'Diagramm', fr: 'Diagramme', es: 'Diagrama', it: 'Diagramma',
        da: 'Diagram', sv: 'Diagram', fi: 'Kaavio', nl: 'Diagram', pl: 'Diagram',
        pt: 'Diagrama', uk: 'Діаграма'
    };
    for (const [language, label] of Object.entries(expected)) {
        ui.setLocale(language);
        assert.equal(ui.translate('Diagram'), label, `language ${language}`);
    }
});
