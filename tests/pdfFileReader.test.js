'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readStablePdfFile, getPdfFileSignature } = require('../src/core/pdfFileReader.js');

function stat(size, mtimeMs, ino = 7) {
    return { size, mtimeMs, dev: 1, ino };
}

test('accepts a PDF when metadata is stable during the read', async () => {
    const stats = [stat(100, 10), stat(100, 10)];
    const fakeFs = { stat: async () => stats.shift(), readFile: async () => Buffer.from('pdf') };
    const result = await readStablePdfFile(fakeFs, 'drawing.pdf', { retryDelayMs: 0 });
    assert.equal(result.buffer.toString(), 'pdf');
    assert.equal(result.signature, getPdfFileSignature(stat(100, 10)));
});

test('retries once when metadata changes during the first read', async () => {
    const stats = [stat(100, 10), stat(120, 11), stat(120, 11), stat(120, 11)];
    let reads = 0;
    const fakeFs = { stat: async () => stats.shift(), readFile: async () => { reads++; return Buffer.from(reads === 1 ? 'old' : 'new'); } };
    const result = await readStablePdfFile(fakeFs, 'drawing.pdf', { maxAttempts: 2, retryDelayMs: 0 });
    assert.equal(reads, 2);
    assert.equal(result.buffer.toString(), 'new');
});

test('fails safely when the PDF keeps changing across every attempt', async () => {
    let n = 0;
    const fakeFs = {
        stat: async () => { n++; return stat(100 + n, n); },
        readFile: async () => Buffer.from('changing'),
    };
    await assert.rejects(
        () => readStablePdfFile(fakeFs, 'drawing.pdf', { maxAttempts: 2, retryDelayMs: 0 }),
        error => error.code === 'PDF_FILE_UNSTABLE'
    );
});
