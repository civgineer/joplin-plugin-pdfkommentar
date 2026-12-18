'use strict';

/**
 * Lightweight guard against accidentally reintroducing duplicate named
 * function declarations in first-party application source. Vendor assets are
 * deliberately excluded: PDF.js/Tesseract contain independent upstream code.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const sourceFiles = [
    'src/index.ts',
    'src/markdownPlugin.js',
    'src/markdownPluginRuntime.js',
    'src/pdfViewer.js',
    'src/localization.js',
    'src/core/pdfPathUtils.js',
];

let failed = false;
for (const relativePath of sourceFiles) {
    const absolutePath = path.join(root, relativePath);
    const source = fs.readFileSync(absolutePath, 'utf8');
    const names = source.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g);
    const seen = new Set();
    const duplicates = new Set();

    for (const match of names) {
        if (seen.has(match[1])) duplicates.add(match[1]);
        seen.add(match[1]);
    }

    if (duplicates.size) {
        failed = true;
        process.stderr.write(`${relativePath}: duplicate function declaration(s): ${[...duplicates].join(', ')}\n`);
    }
}

if (failed) process.exit(1);
process.stdout.write('Duplicate-function check passed for first-party source files.\n');
