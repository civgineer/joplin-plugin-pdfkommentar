'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pathUtils = require('../src/core/pdfPathUtils.js');

test('normalizes Windows and POSIX separators consistently', () => {
    assert.equal(pathUtils.normalizeFilePath('C:/Projects/PDF/Test.PDF'), 'c:\\projects\\pdf\\test.pdf');
    assert.equal(pathUtils.normalizeFilePath('C:\\Projects\\PDF\\Test.PDF'), 'c:\\projects\\pdf\\test.pdf');
});

test('stable document identity is deterministic and path-normalization aware', () => {
    const first = pathUtils.stableDocumentId('C:/Projects/PDF/Test.PDF');
    assert.equal(first, pathUtils.stableDocumentId('c:\\projects\\pdf\\test.pdf'));
    assert.match(first, /^pdf_[a-z0-9]+_[a-z0-9]+$/);
    // Golden value protects persisted PDFD1/PDFK1 document identity compatibility.
    assert.equal(first, 'pdf_h7w5cs_1xm7ohq');
    assert.notEqual(first, pathUtils.stableDocumentId('C:/Projects/PDF/Other.PDF'));
});

test('extracts file names from Windows and POSIX paths', () => {
    assert.equal(pathUtils.getFileName('C:\\folder\\drawing.pdf'), 'drawing.pdf');
    assert.equal(pathUtils.getFileName('/folder/drawing.pdf'), 'drawing.pdf');
});

test('converts Windows paths to file URLs and back', () => {
    const url = pathUtils.toFileUrl('C:\\Prosjekt mappe\\tegning #1.pdf');
    assert.equal(url, 'file:///C:/Prosjekt%20mappe/tegning%20%231.pdf');
    assert.equal(pathUtils.convertFileUrlToPath(url), 'C:\\Prosjekt mappe\\tegning #1.pdf');
});

test('converts POSIX paths to file URLs and back', () => {
    const url = pathUtils.toFileUrl('/home/user/PDF files/drawing.pdf');
    assert.equal(url, 'file:///home/user/PDF%20files/drawing.pdf');
    assert.equal(pathUtils.convertFileUrlToPath(url), '\\home\\user\\PDF files\\drawing.pdf');
});

test('rejects non-file and malformed URLs with a stable error', () => {
    assert.throws(() => pathUtils.convertFileUrlToPath('https://example.com/a.pdf'), /Ugyldig filadresse/);
    assert.throws(() => pathUtils.convertFileUrlToPath('not a url'), /Ugyldig filadresse/);
});
