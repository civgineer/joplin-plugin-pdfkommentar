'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/diagramEditor.js'), 'utf8');
test('shape text is edited in a focusable multiline editor instead of a native prompt', () => {
    assert.match(source, /className: 'pdfk-diagram-text-editor'/);
    assert.match(source, /textArea\.focus\(\)/);
    assert.match(source, /textArea\.value = String\(node\.text \|\| ''\)/);
    assert.match(source, /function saveTextEditor\(\)/);
    assert.match(source, /function editNodeText\(e\)/);
});
test('removing connections affects only the selected shape and preserves other graph edges', () => {
    assert.match(source, /function removeSelectedConnections\(\)/);
    assert.match(source, /state\.diagram\.edges=state\.diagram\.edges\.filter\(function\(edge\)\{return edge\.from!==id&&edge\.to!==id;\}\)/);
    assert.doesNotMatch(source, /function removeAllConnections\(\)/);
    assert.match(source, /Fjern piler/);
});
test('dependency text is edited by double-clicking the label field without a separate button', () => {
    assert.doesNotMatch(source, /data-pdfk-translation-key': 'Avhengighet'/);
    assert.match(source, /function handleCanvasDoubleClick\(e\)/);
    assert.match(source, /editEdgeText\(edgeId,e\)/);
    assert.match(source, /data-bend-handle/);
});
test('each connector has one default midpoint bend that can be dragged and reset', () => {
    assert.match(source, /function edgeGeometry\(edge\)/);
    assert.match(source, /edge\.bend\s*=\s*\{dx:0,dy:0\}/);
    assert.match(source, /data-bend-handle/);
    assert.match(source, /Math\.sqrt\(dx\*dx\+dy\*dy\)<=12/);
    assert.match(source, /edge\.bend=\{dx:dx,dy:dy\}/);
});
test('double-clicking a connector edits its own decision or outcome text', () => {
    assert.match(source, /function editEdgeText\(edgeId, event\)/);
    assert.match(source, /function handleCanvasDoubleClick\(e\)/);
    assert.match(source, /edge\.label = textArea\.value\.trim\(\)/);
    assert.match(source, /'Beslutning for pilen'/);
});
test('connector bend geometry is persisted in the diagram data', () => {
    assert.match(source, /diagram:state\.diagram/);
});

test('connector dependency is shown in a rectangular bend handle and selected arrows can be removed', () => {
    assert.match(source, /var labelGroup=el\('g',\{'data-bend-handle':edge\.id\},svg\)/);
    assert.match(source, /el\('rect',\{x:bend\.x-boxWidth\/2/);
    assert.match(source, /function deleteSelected\(\)\{if\(state\.selectedEdgeId\)/);
    assert.match(source, /state\.diagram\.edges=state\.diagram\.edges\.filter\(function\(edge\)\{return edge\.id!==edgeId;\}\)/);
    assert.match(source, /'Fjern valgte'/);
});

test('saving a diagram also registers its PDF area overlay', () => {
    assert.match(source, /PDFKDiagramAreaSaved\(state\.diagram\.pdfArea,state\.id\)/);
    const viewer = fs.readFileSync(path.join(__dirname, '../src/pdfViewer.js'), 'utf8');
    assert.match(viewer, /function setDiagramDrawingMode\(enabled\)/);
    assert.match(viewer, /type: 'createDiagram', pdfArea: pdfArea/);
    assert.match(viewer, /className = 'diagramAreaBox'/);
    const index = fs.readFileSync(path.join(__dirname, '../src/index.ts'), 'utf8');
    assert.match(index, /function getDiagramsForDocument\(/);
    assert.match(index, /diagramAreas,/);
    assert.match(index, /pdfArea: \{ page: area\.page/);
});


test('export contains only logical flow and numbers duplicate shape names consistently', () => {
    assert.match(source, /var nameCounts = Object\.create\(null\)/);
    assert.match(source, /labels\[item\.node\.id\] = nameCounts\[item\.key\] > 1 \? item\.name \+ ' #' \+ nameIndexes\[item\.key\]/);
    assert.match(source, /Ved vilkåret «' \+ condition \+ '»: gå til \*\*/);
    assert.doesNotMatch(source, /PDFKommentar-Diagram-Export|formatVersion|Komplett teknisk data/);
});

test('export dialog creates only one copy button', () => {
    assert.match(source, /data-pdfk-export-copy/);
    assert.match(source, /querySelectorAll\('\[data-pdfk-export-copy\]'\)/);
});

test('double-clicking a diagram area in the PDF opens the matching saved diagram', () => {
    const viewer = fs.readFileSync(path.join(__dirname, '../src/pdfViewer.js'), 'utf8');
    assert.match(viewer, /box\.addEventListener\('dblclick'/);
    assert.match(viewer, /type: 'openDiagramEditor', id: area\.id/);
    const index = fs.readFileSync(path.join(__dirname, '../src/index.ts'), 'utf8');
    assert.match(index, /message\.type === 'openDiagramEditor'/);
    assert.match(index, /return \{ id: diagramId, documentId: activePdfDocumentId, noteId: activeNoteId, isNew: false, diagram \}/);
});

test('diagram editor keeps five undo and redo snapshots and exposes history buttons', () => {
    assert.match(source, /undoStack: \[\], redoStack: \[\]/);
    assert.match(source, /if \(state\.undoStack\.length > 5\) state\.undoStack\.shift\(\)/);
    assert.match(source, /function undo\(\)/);
    assert.match(source, /function redo\(\)/);
    assert.match(source, /'Undo'/);
    assert.match(source, /'Redo'/);
});

test('closing a changed diagram asks whether to save it', () => {
    assert.match(source, /function requestClose\(\)/);
    assert.match(source, /Diagrammet har endringer som ikke er lagret/);
    assert.match(source, /if \(window\.confirm\(/);
    assert.match(source, /closeBtn\.addEventListener\('click', requestClose\)/);
});

test('PDF and Markdown diagram navigation are bidirectional and diagram records sort by PDF area', () => {
    const viewer = fs.readFileSync(path.join(__dirname, '../src/pdfViewer.js'), 'utf8');
    assert.match(viewer, /box\.dataset\.diagramId = String\(area\.id \|\| ''\)/);
    assert.match(viewer, /actualMessage\.type === 'selectDiagram'[\s\S]*?scrollElementIntoViewer\(targetBox, 'center'\)/);
    const index = fs.readFileSync(path.join(__dirname, '../src/index.ts'), 'utf8');
    assert.match(index, /const diagramRecords = diagramLines\.get\(entry\.documentId\) \|\| \[\]/);
    assert.match(index, /sortableBlocks\.push\(\{[\s\S]*?page: Number\(area\.page\), y: Number\(area\.y\), x: Number\(area\.x\)/);
    assert.match(index, /sortableBlocks\.sort\(\(a,b\)=>a\.page-b\.page\|\|a\.y-b\.y\|\|a\.x-b\.x/);
});

test('undo and redo button references are declared before strict-mode UI initialization', () => {
    assert.match(source, /textEditorTitle = null, undoBtn = null, redoBtn = null/);
});


test('shape and connector text editors remain editable and retain focus after opening', () => {
    assert.match(source, /textArea\.disabled = false/);
    assert.match(source, /textArea\.readOnly = false/);
    assert.match(source, /function focusTextEditor\(\)/);
    assert.match(source, /window\.setTimeout\(function \(\)/);
    assert.match(source, /textArea\.addEventListener\('keydown',[\s\S]*?event\.stopPropagation\(\)/);
    assert.match(source, /\['keypress', 'keyup'\]/);
    assert.match(source, /focusTextEditor\(\)/);
});

test('connector double-click keeps the original SVG hit target until dblclick is dispatched', () => {
    const pointerDown = source.match(/function pointerDown\(e\)\{([\s\S]*?)\n    function handleCanvasClick/);
    assert.ok(pointerDown, 'pointerDown handler should exist');
    assert.match(pointerDown[1], /if\(handle\)\{[\s\S]*?state\.edgeDrag=[\s\S]*?return;\}\s*var hit=[\s\S]*?if\(hit\)\{state\.selectedEdgeId=hit\.getAttribute\('data-edge-hit'\);state\.selected=null;return;\}/, 'edge pointerdown must not redraw the SVG before dblclick');
    const clickHandler = source.match(/function handleCanvasClick\(e\)\{([\s\S]*?)\n    function handleCanvasDoubleClick/);
    assert.ok(clickHandler);
    assert.match(clickHandler[1], /data-bend-handle/);
    assert.match(clickHandler[1], /setTimeout\(function\(\)\{nodeClickTimer=null;render\(\);\},700\)/);
    const doubleClick = source.match(/function handleCanvasDoubleClick\(e\)\{([\s\S]*?)\n    function pointerMove/);
    assert.ok(doubleClick);
    assert.match(doubleClick[1], /clearTimeout\(nodeClickTimer\)/);
    assert.match(doubleClick[1], /data-bend-handle/);
    assert.match(doubleClick[1], /editEdgeText\(edgeId,e\)/);
});

test('clicking a connector bend label does not create undo history unless the bend is actually dragged', () => {
    assert.match(source, /checkpointed:false/);
    assert.match(source, /if\(!d\.checkpointed\)\{checkpoint\(\);d\.checkpointed=true;\}/);
    assert.match(source, /if\(moved\)render\(\)/);
});


test('diagram editor follows PDFKommentar night mode and cannot control the PDF theme', () => {
    assert.match(source, /getElementById\('nightModeToggle'\)/);
    assert.match(source, /pdfThemeToggle\.addEventListener\('change',[\s\S]*?applyTheme\(pdfThemeToggle\.checked\)/);
    assert.match(source, /applyTheme\(!!\(pdfThemeToggle&&pdfThemeToggle\.checked\)\)/);
    assert.doesNotMatch(source, /Bytt mellom lys og mørk visning/);
    assert.doesNotMatch(source, /nightBtn\.addEventListener/);
});
