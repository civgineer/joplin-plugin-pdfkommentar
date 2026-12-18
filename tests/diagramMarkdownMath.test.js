'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const plugin = require('../src/markdownPlugin').default;

function renderDiagram(diagram) {
    const markdownIt = {
        utils: { escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') },
        block: { ruler: { before() {} } },
        renderer: { rules: {} },
    };
    plugin({ contentScriptId: 'test-content-script' }).plugin(markdownIt);
    return markdownIt.renderer.rules.pdfkommentar_record([{ meta: { kind: 'diagram', id: 'diagram-1', documentId: 'doc-1', diagram, source: '<!--PDFG1|test-->' } }], 0, {}, {});
}

test('diagram Markdown preview renders bare LaTeX expressions through local KaTeX', () => {
    const expression = '\\omega = { \\frac { 1 } { 2 } } \\sin ^ { - 1 } r';
    const html = renderDiagram({ version: 1, nodes: [{ id: 'n1', type: 'process', x: 20, y: 20, w: 200, h: 80, text: expression }], edges: [] });
    assert.match(html, /<foreignObject/);
    assert.match(html, /class="katex"/);
    assert.doesNotMatch(html, /&bsol;omega/);
});

test('diagram Markdown preview renders dependency labels in editor-style rounded fields', () => {
    const diagram = {
        version: 1,
        nodes: [
            { id: 'n1', type: 'process', x: 20, y: 20, w: 150, h: 76, text: 'Start' },
            { id: 'n2', type: 'process', x: 300, y: 20, w: 150, h: 76, text: 'Neste' },
        ],
        edges: [{ id: 'e1', from: 'n1', to: 'n2', label: 'Hvis godkjent' }],
    };
    const html = renderDiagram(diagram);
    assert.match(html, /pdfkommentar-diagram-edge-label-box/);
    assert.match(html, /pdfkommentar-diagram-edge-label/);
    assert.match(html, /Hvis godkjent/);
    assert.match(html, /rx="4"/);
});

test('diagram Markdown preview preserves multi-line dependency labels safely', () => {
    const diagram = {
        version: 1,
        nodes: [
            { id: 'n1', type: 'process', x: 20, y: 20, w: 150, h: 76, text: 'Start' },
            { id: 'n2', type: 'process', x: 300, y: 20, w: 150, h: 76, text: 'Neste' },
        ],
        edges: [{ id: 'e1', from: 'n1', to: 'n2', label: 'Hvis < 10\nEllers' }],
    };
    const html = renderDiagram(diagram);
    assert.match(html, /Hvis &lt; 10/);
    assert.match(html, /Ellers/);
    assert.match(html, /height="40"/);
});
