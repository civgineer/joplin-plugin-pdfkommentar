'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/pdfViewer.js'), 'utf8');

function functionBody(name) {
    const start = source.indexOf('function ' + name + '(');
    assert.notEqual(start, -1, 'missing ' + name);
    const next = source.indexOf('\n    function ', start + 1);
    return source.slice(start, next === -1 ? source.length : next);
}

test('all drawing tools deactivate every other active comment tool', () => {
    const expected = {
        setDrawingMode: ['setDiagramDrawingMode(false)', 'setLinkMode(false)', 'setTextSelectionMode(false)', 'setMathMode(false)'],
        setTextSelectionMode: ['setDiagramDrawingMode(false)', 'setLinkMode(false)', 'setDrawingMode(false)', 'setMathMode(false)'],
        setMathMode: ['setDiagramDrawingMode(false)', 'setLinkMode(false)', 'setDrawingMode(false)', 'setTextSelectionMode(false)'],
        setLinkMode: ['setDiagramDrawingMode(false)', 'setDrawingMode(false)', 'setTextSelectionMode(false)', 'setMathMode(false)'],
        setDiagramDrawingMode: ['setLinkMode(false)', 'setDrawingMode(false)', 'setTextSelectionMode(false)', 'setMathMode(false)'],
    };
    for (const [name, calls] of Object.entries(expected)) {
        const body = functionBody(name);
        for (const call of calls) assert.ok(body.includes(call), name + ' must deactivate ' + call);
    }
});

test('each drawing tool button toggles its own active mode off on a second click', () => {
    assert.match(source, /setDrawingMode\(!drawingMode\)/);
    assert.match(source, /setTextSelectionMode\(!textSelectionMode\)/);
    assert.match(source, /setMathMode\(false\)/);
    assert.match(source, /setDiagramDrawingMode\(!diagramDrawingMode\)/);
    assert.match(source, /setLinkMode\(!linkMode\)/);
});

test('diagram mode clears its drawing cursor when cancelled without disturbing another mode', () => {
    const body = functionBody('setDiagramDrawingMode');
    assert.match(body, /classList\.toggle\('drawing', drawingMode \|\| \(linkMode && !linkEditId\)\)/);
    assert.match(body, /diagramButton\.classList\.remove\('active'\)/);
});
