/* PDFKommentar – selvstendig, lokal diagrameditor. Ingen eksterne tjenester. */
(function () {
    'use strict';
    if (window.PDFKDiagramEditor) return;

    var state = { id: '', documentId: '', noteId: '', isNew: false, originalDiagram: null, diagram: null, selected: null, selectedEdgeId: null, connect: false, connectFrom: null, drag: null, pendingClickNodeId: null, darkMode: false, zoom: 1, canvasWidth: 1200, canvasHeight: 800, undoStack: [], redoStack: [] };
    var overlay = null, svg = null, status = null, zoomLabel = null, canvas = null, exportDialog = null, exportTextArea = null, textDialog = null, textArea = null, nodeClickTimer = null, editingNodeId = null, editingEdgeId = null, textEditorTitle = null, undoBtn = null, redoBtn = null;
    function tr(value) { return window.PDFKOMMENTAR_TRANSLATE ? window.PDFKOMMENTAR_TRANSLATE(value) : value; }
    var NS = 'http://www.w3.org/2000/svg';
    var COLORS = { line: '#75658f', fill: '#f0eafb', selected: '#b49ad9', text: '#30263e' };
    function applyTheme(dark) {
        state.darkMode = !!dark;
        COLORS.line = dark ? '#b9a5d8' : '#75658f';
        COLORS.fill = dark ? '#40364f' : '#f0eafb';
        COLORS.selected = dark ? '#d0b6f5' : '#b49ad9';
        COLORS.text = dark ? '#f2edf8' : '#30263e';
        if (overlay) overlay.classList.toggle('pdfk-diagram-dark', state.darkMode);
        var arrow = document.querySelector('#pdfkArrow path');
        if (arrow) arrow.setAttribute('fill', COLORS.line);
        render();
    }

    function uid(prefix) { return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9); }
    function clone(value) { return JSON.parse(JSON.stringify(value)); }
    function defaultDiagram() { return { version: 1, nodes: [], edges: [] }; }
    function el(tag, attrs, parent) {
        var node = document.createElementNS(NS, tag);
        Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, String(attrs[key])); });
        if (parent) parent.appendChild(node);
        return node;
    }
    function html(tag, attrs, parent, text) {
        var node = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (key) { if (key === 'className') node.className = attrs[key]; else node.setAttribute(key, attrs[key]); });
        if (text !== undefined) { node.dataset.pdfkTranslationKey = text; node.textContent = tr(text); }
        if (parent) parent.appendChild(node);
        return node;
    }
    function ensureUi() {
        if (overlay) return;
        var style = html('style', {}, document.head);
        style.textContent = [
            '#pdfkDiagramOverlay{position:fixed;inset:0;z-index:100000;background:rgba(20,18,25,.72);display:none;padding:18px;font:13px sans-serif;color:var(--panel-text,#222)}',
            '#pdfkDiagramWindow{height:100%;width:100%;background:var(--panel-background,#fff);border:1px solid #a995c8;border-radius:9px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 12px 40px #0006}',
            '#pdfkDiagramTop{display:flex;align-items:center;gap:8px;padding:9px 12px;background:#eee8f7;border-bottom:1px solid #c8b8df;color:#30263e;flex-wrap:wrap}',
            '#pdfkDiagramTop strong{font-size:14px;margin-right:auto}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark{background:rgba(0,0,0,.82);color:#eee}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramWindow{background:#24212a;border-color:#75618f;color:#eee}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramTop{background:#342b40;border-color:#574766;color:#f2edf8}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramTop button,#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramBottom button,#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramPalette button{background:#40364f;border-color:#75618f;color:#f2edf8}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramTop button:hover,#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramBottom button:hover,#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramPalette button:hover{background:#514365}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramCanvas{background-color:#211e27;background-image:radial-gradient(#51475d 1px,transparent 1px)}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramPalette{border-color:#51475d}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramBottom{border-color:#51475d}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramStatus{color:#ddd}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark #pdfkDiagramBottom .primary{background:#57436f;border-color:#9d83c1;color:#fff}',
            '#pdfkDiagramTop button,#pdfkDiagramBottom button,#pdfkDiagramPalette button{border:1px solid #b7a6d1;border-radius:5px;padding:6px 9px;background:#f7f3fc;color:#30263e;cursor:pointer}',
            '#pdfkDiagramTop button:hover,#pdfkDiagramBottom button:hover,#pdfkDiagramPalette button:hover{background:#e4d9f2}',
            '#pdfkDiagramBody{display:flex;flex:1;min-height:0}',
            '#pdfkDiagramPalette{width:150px;flex:0 0 150px;padding:9px;display:flex;flex-direction:column;gap:6px;border-right:1px solid var(--panel-border,#ccc);overflow:auto}',
            '#pdfkDiagramPalette button{text-align:left}',
            '#pdfkDiagramCanvas{flex:1;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;background-color:#faf9fc;background-image:radial-gradient(#ddd5e9 1px,transparent 1px);background-size:18px 18px}',
            '#pdfkDiagramSvg{display:block;min-width:0;min-height:0;touch-action:none;max-width:none;max-height:none}',
            '#pdfkDiagramZoomLabel{min-width:48px;text-align:center;font-variant-numeric:tabular-nums;font-weight:600}',
            '#pdfkDiagramBottom{display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--panel-border,#ccc)}',
            '#pdfkDiagramStatus{margin-right:auto;color:var(--panel-text,#555)}',
            '#pdfkDiagramBottom .primary{background:#e9def7;border-color:#9d83c1;font-weight:600}',
            '#pdfkDiagramOverlay .pdfk-diagram-math{display:flex;align-items:center;justify-content:center;width:100%;height:100%;overflow:hidden;color:inherit;font-size:12px;line-height:1.1}',
            '#pdfkDiagramOverlay .pdfk-diagram-math .katex{color:inherit;white-space:nowrap}',
            '#pdfkDiagramOverlay .pdfk-diagram-export{position:absolute;inset:7%;z-index:3;background:var(--panel-background,#fff);color:var(--panel-text,#222);border:1px solid #a995c8;border-radius:8px;box-shadow:0 12px 40px #0009;display:flex;flex-direction:column;padding:12px;gap:8px}',
            '#pdfkDiagramOverlay .pdfk-diagram-text-editor{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,85%);background:var(--panel-background,#fff);color:var(--panel-text,#222);border:1px solid #a995c8;border-radius:8px;box-shadow:0 12px 40px #0009;padding:14px;display:flex;flex-direction:column;gap:9px}',
            '#pdfkDiagramOverlay .pdfk-diagram-text-editor textarea{width:100%;min-height:110px;resize:vertical;box-sizing:border-box;font:14px/1.4 sans-serif;padding:8px}',
            '#pdfkDiagramSvg [data-edge-hit]{cursor:pointer}',
            '#pdfkDiagramSvg [data-bend-handle]{cursor:move}',
            '#pdfkDiagramOverlay .pdfk-diagram-text-actions{display:flex;justify-content:flex-end;gap:8px}',
            '#pdfkDiagramOverlay .pdfk-diagram-export textarea{flex:1;min-height:0;width:100%;resize:none;font:12px/1.45 monospace;white-space:pre;tab-size:2}',
            '#pdfkDiagramOverlay .pdfk-diagram-export-actions{display:flex;gap:8px;justify-content:flex-end}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark .pdfk-diagram-export{background:#24212a;color:#eee;border-color:#75618f}',
            '#pdfkDiagramOverlay.pdfk-diagram-dark .pdfk-diagram-export textarea{background:#19171e;color:#eee;border:1px solid #75618f}',
            '@media(max-width:650px){#pdfkDiagramOverlay{padding:4px}#pdfkDiagramPalette{width:112px;flex-basis:112px;padding:5px}#pdfkDiagramPalette button{font-size:11px;padding:5px}}'
        ].join('\n');
        overlay = html('div', { id: 'pdfkDiagramOverlay' }, document.body);
        var win = html('div', { id: 'pdfkDiagramWindow' }, overlay);
        var top = html('div', { id: 'pdfkDiagramTop' }, win);
        html('strong', {}, top, 'Diagrameditor');
        // Diagrameditoren følger alltid PDFKommentar sin nattmodus.
        // Den har ingen egen temabryter, slik at editoren aldri kan endre PDF-visningen.
        var pdfThemeToggle = document.getElementById('nightModeToggle');
        if (pdfThemeToggle) {
            pdfThemeToggle.addEventListener('change', function () {
                applyTheme(pdfThemeToggle.checked);
            });
            applyTheme(pdfThemeToggle.checked);
        } else {
            applyTheme(false);
        }
        var zoomOutBtn = html('button', { type: 'button', title: 'Zoom ut' }, top, '−');
        zoomOutBtn.addEventListener('click', function () { setZoom(state.zoom - 0.1); });
        zoomLabel = html('span', { id: 'pdfkDiagramZoomLabel' }, top, '100%');
        var zoomInBtn = html('button', { type: 'button', title: 'Zoom inn' }, top, '+');
        zoomInBtn.addEventListener('click', function () { setZoom(state.zoom + 0.1); });
        var fitBtn = html('button', { type: 'button', title: 'Tilpass diagrammet til vinduet' }, top, 'Tilpass');
        fitBtn.addEventListener('click', fitDiagram);
        undoBtn = html('button', { type: 'button', title: 'Angre siste endring' }, top, 'Undo'); undoBtn.addEventListener('click', undo);
        redoBtn = html('button', { type: 'button', title: 'Gjenopprett siste angrede endring' }, top, 'Redo'); redoBtn.addEventListener('click', redo);
        var exportBtn = html('button', { type: 'button', title: 'Eksporter diagram med alle figurer og koblinger' }, top, 'Eksport');
        exportBtn.addEventListener('click', openExportDialog);
        var connectBtn = html('button', { type: 'button', 'data-pdfk-translation-key': 'Koble figurer' }, top, 'Koble figurer');
        connectBtn.addEventListener('click', function () { state.connect = !state.connect; state.connectFrom = null; connectBtn.style.background = state.connect ? '#d8c8ed' : ''; setStatus(state.connect ? 'Velg først startfigur og deretter målfigur.' : 'Koblingsmodus avsluttet.'); });
        var clearEdgesBtn = html('button', { type: 'button', 'data-pdfk-translation-key': 'Fjern piler', title: 'Fjern piler som er knyttet til valgt figur' }, top, 'Fjern piler');
        clearEdgesBtn.addEventListener('click', removeSelectedConnections);
        var deleteBtn = html('button', { type: 'button', 'data-pdfk-translation-key': 'Fjern valgte' }, top, 'Fjern valgte');
        deleteBtn.addEventListener('click', deleteSelected);
        var closeBtn = html('button', { type: 'button' }, top, 'Lukk');
        closeBtn.addEventListener('click', requestClose);
        var body = html('div', { id: 'pdfkDiagramBody' }, win);
        var palette = html('div', { id: 'pdfkDiagramPalette' }, body);
        html('strong', {}, palette, 'Figurer');
        [
            ['process', 'Prosess'], ['rounded', 'Avrundet prosess'], ['decision', 'Beslutning'],
            ['terminator', 'Start / slutt'], ['parallelogram', 'Parallellogram'], ['document', 'Dokument'],
            ['database', 'Database'], ['cylinder', 'Lagring'], ['manual', 'Manuell operasjon'],
            ['cloud', 'Sky'], ['text', 'Tekstfelt']
        ].forEach(function (item) { var b = html('button', { type: 'button', 'data-shape': item[0] }, palette, item[1]); b.textContent = '+ ' + tr(item[1]); b.dataset.pdfkTranslationPrefix = '+'; b.addEventListener('click', function () { addNode(item[0]); }); });
        canvas = html('div', { id: 'pdfkDiagramCanvas' }, body);
        svg = el('svg', { id: 'pdfkDiagramSvg', xmlns: NS, width: 1200, height: 800, viewBox: '0 0 1200 800' }, canvas);
        var defs = el('defs', {}, svg); var marker = el('marker', { id: 'pdfkArrow', markerWidth: 10, markerHeight: 8, refX: 9, refY: 4, orient: 'auto', markerUnits: 'strokeWidth' }, defs); el('path', { d: 'M0,0 L10,4 L0,8 z', fill: COLORS.line }, marker);
        var bottom = html('div', { id: 'pdfkDiagramBottom' }, win);
        status = html('span', { id: 'pdfkDiagramStatus' }, bottom, 'Velg en figur for å legge den til.');
        var cancel = html('button', { type: 'button' }, bottom, 'Avbryt'); cancel.addEventListener('click', requestClose);
        var save = html('button', { type: 'button', className: 'primary' }, bottom, 'Lagre diagram'); save.addEventListener('click', saveDiagram);
        svg.addEventListener('pointerdown', pointerDown);
        svg.addEventListener('pointermove', pointerMove);
        svg.addEventListener('pointerup', pointerUp);
        svg.addEventListener('pointercancel', pointerUp);
        svg.addEventListener('click', handleCanvasClick);
        svg.addEventListener('dblclick', handleCanvasDoubleClick);
        document.addEventListener('wheel', function (event) {
            if (overlay && overlay.style.display === 'block' && canvas && canvas.contains(event.target)) handleCanvasWheel(event);
        }, { passive: false, capture: true });
    }
    function checkpoint() { if (!state.diagram) return; state.undoStack.push(clone(state.diagram)); if (state.undoStack.length > 5) state.undoStack.shift(); state.redoStack = []; updateHistoryButtons(); }
    function updateHistoryButtons() { if (undoBtn) undoBtn.disabled = !state.undoStack.length; if (redoBtn) redoBtn.disabled = !state.redoStack.length; }
    function undo() { if (!state.undoStack.length) return; state.redoStack.push(clone(state.diagram)); state.diagram = state.undoStack.pop(); updateHistoryButtons(); render(); setStatus('Siste endring angret.'); }
    function redo() { if (!state.redoStack.length) return; state.undoStack.push(clone(state.diagram)); if (state.undoStack.length > 5) state.undoStack.shift(); state.diagram = state.redoStack.pop(); updateHistoryButtons(); render(); setStatus('Endring gjenopprettet.'); }
    function setStatus(value) { if (status) { status.dataset.pdfkTranslationKey = value; status.textContent = tr(value); } }
    function refreshLocale() {
        if (!overlay) return;
        overlay.querySelectorAll('[data-pdfk-translation-key]').forEach(function (node) {
            var key = node.dataset.pdfkTranslationKey || '';
            var prefix = node.dataset.pdfkTranslationPrefix;
            node.textContent = (prefix ? prefix + ' ' : '') + tr(key);
        });
        if (exportDialog && exportDialog.style.display !== 'none') updateExportDialogLabels();
    }
    function handleNodeClick(e) {
        var g = e.target.closest && e.target.closest('[data-node-id]');
        if ((!g && !state.pendingClickNodeId) || state.connect) return;
        var id = (g && g.getAttribute('data-node-id')) || state.pendingClickNodeId;
        state.pendingClickNodeId = null;
        if (!id) return;
        state.selected = id;
        if (nodeClickTimer) clearTimeout(nodeClickTimer);
        // Vent til dblclick-hendelsen har rukket å komme før SVG-en bygges på nytt.
        nodeClickTimer = setTimeout(function () { nodeClickTimer = null; render(); }, 700);
    }
    function handleCanvasWheel(e) {
        if (!e.ctrlKey || !state.diagram) return;
        e.preventDefault(); e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        var rect = canvas.getBoundingClientRect();
        var oldZoom = state.zoom || 1;
        var factor = Math.exp(-e.deltaY * 0.002);
        var next = Math.max(0.25, Math.min(2.5, oldZoom * factor));
        if (Math.abs(next - oldZoom) < 0.001) return;
        var anchorX = (canvas.scrollLeft + e.clientX - rect.left) / oldZoom;
        var anchorY = (canvas.scrollTop + e.clientY - rect.top) / oldZoom;
        setZoom(next, false);
        canvas.scrollLeft = Math.max(0, anchorX * next - (e.clientX - rect.left));
        canvas.scrollTop = Math.max(0, anchorY * next - (e.clientY - rect.top));
    }
    function setZoom(value, preserveCenter) {
        var next = Math.max(0.25, Math.min(2.5, Math.round(value * 20) / 20));
        if (!canvas || !svg) { state.zoom = next; return; }
        var oldZoom = state.zoom || 1;
        var centerX = (canvas.scrollLeft + canvas.clientWidth / 2) / oldZoom;
        var centerY = (canvas.scrollTop + canvas.clientHeight / 2) / oldZoom;
        state.zoom = next;
        updateCanvasSize();
        if (zoomLabel) zoomLabel.textContent = Math.round(next * 100) + '%';
        if (preserveCenter !== false) {
            canvas.scrollLeft = Math.max(0, centerX * next - canvas.clientWidth / 2);
            canvas.scrollTop = Math.max(0, centerY * next - canvas.clientHeight / 2);
        }
    }
    function updateCanvasSize() {
        if (!svg) return;
        svg.setAttribute('width', Math.round(state.canvasWidth * state.zoom));
        svg.setAttribute('height', Math.round(state.canvasHeight * state.zoom));
        svg.setAttribute('viewBox', '0 0 ' + state.canvasWidth + ' ' + state.canvasHeight);
    }
    function fitDiagram() {
        if (!canvas || !state.diagram) return;
        var maxX = 900, maxY = 600;
        state.diagram.nodes.forEach(function (n) { maxX = Math.max(maxX, n.x + n.w + 80); maxY = Math.max(maxY, n.y + n.h + 80); });
        var fit = Math.min((canvas.clientWidth - 24) / maxX, (canvas.clientHeight - 24) / maxY, 1);
        setZoom(Math.max(0.25, Math.min(2.5, fit)), false);
        canvas.scrollLeft = 0; canvas.scrollTop = 0;
    }
    function addNode(type) {
        var node = { id: uid('n'), type: type, x: 100 + (state.diagram.nodes.length % 5) * 190, y: 90 + Math.floor(state.diagram.nodes.length / 5) * 130, w: type === 'terminator' ? 140 : 150, h: type === 'decision' ? 100 : 76, text: tr(({process:'Prosess',rounded:'Prosess',decision:'Beslutning',terminator:'Start / slutt',parallelogram:'Input / output',document:'Dokument',database:'Database',cylinder:'Lagring',manual:'Manuell operasjon',cloud:'Sky',text:'Tekst'})[type] || 'Figur') };
        checkpoint(); state.diagram.nodes.push(node); state.selected = node.id; render(); setStatus('Figur lagt til. Dra for å flytte, dobbeltklikk for å endre tekst.');
    }
    function nodeById(id) { return state.diagram.nodes.find(function (n) { return n.id === id; }); }
    function extractMathExpression(value) {
        var text = String(value || '').trim();
        if (!text) return '';
        var wrapped = text.match(/^\$\$([\s\S]+)\$\$$/) || text.match(/^\$([\s\S]+)\$$/) || text.match(/^\\\(([\s\S]+)\\\)$/) || text.match(/^\\\[([\s\S]+)\\\]$/);
        if (wrapped) return wrapped[1].trim();
        // Treat recognizable TeX commands as math even when the user pasted a bare expression.
        return /\\(?:omega|alpha|beta|gamma|theta|lambda|mu|pi|frac|sqrt|sin|cos|tan|log|ln|sum|int|left|right|cdot|times|pm|leq|geq|infty|mathrm|mathbf|overline|text)\b/.test(text) ? text : '';
    }

    function drawShape(n, group) {
        var x=n.x,y=n.y,w=n.w,h=n.h, fill=COLORS.fill, stroke=n.id===state.selected?'#7654a8':COLORS.line;
        var common={fill:fill,stroke:stroke,'stroke-width':n.id===state.selected?3:2};
        if(n.type==='decision') el('polygon',Object.assign({points:(x+w/2)+','+y+' '+(x+w)+','+(y+h/2)+' '+(x+w/2)+','+(y+h)+' '+x+','+(y+h/2)},common),group);
        else if(n.type==='terminator') el('rect',Object.assign({x:x,y:y,width:w,height:h,rx:h/2,ry:h/2},common),group);
        else if(n.type==='rounded') el('rect',Object.assign({x:x,y:y,width:w,height:h,rx:14,ry:14},common),group);
        else if(n.type==='parallelogram') el('polygon',Object.assign({points:(x+22)+','+y+' '+(x+w)+','+y+' '+(x+w-22)+','+(y+h)+' '+x+','+(y+h)},common),group);
        else if(n.type==='document') { el('path',Object.assign({d:'M'+x+' '+y+' h'+w+' v'+(h-12)+' q-18 20 -36 0 q-18 -18 -36 0 q-18 18 -36 0 v-'+(h-12)+' z'},common),group); }
        else if(n.type==='database'||n.type==='cylinder') { el('path',Object.assign({d:'M'+x+' '+(y+12)+' v'+(h-24)+' c0 18 '+w+' 18 '+w+' 0 v-'+(h-24),fill:'none',stroke:stroke,'stroke-width':2},{}),group); el('ellipse',Object.assign({cx:x+w/2,cy:y+12,rx:w/2,ry:12},common),group); el('path',{d:'M'+x+' '+(y+h-12)+' a'+(w/2)+' 12 0 0 0 '+w+' 0',fill:'none',stroke:stroke,'stroke-width':2},group); }
        else if(n.type==='manual') el('polygon',Object.assign({points:(x+15)+','+y+' '+(x+w-15)+','+y+' '+(x+w)+','+(y+h)+' '+x+','+(y+h)},common),group);
        else if(n.type==='cloud') el('path',Object.assign({d:'M'+(x+30)+' '+(y+h*.72)+' C'+(x-5)+' '+(y+h*.72)+' '+(x-5)+' '+(y+h*.3)+' '+(x+30)+' '+(y+h*.3)+' C'+(x+35)+' '+(y-5)+' '+(x+w*.65)+' '+(y-5)+' '+(x+w*.7)+' '+(y+h*.25)+' C'+(x+w+15)+' '+(y+h*.18)+' '+(x+w+15)+' '+(y+h*.75)+' '+(x+w*.72)+' '+(y+h*.78)+' Z'},common),group);
        else if(n.type==='text') { el('rect',{x:x,y:y,width:w,height:h,fill:'transparent',stroke:stroke,'stroke-dasharray':'5 4'},group); }
        else el('rect',Object.assign({x:x,y:y,width:w,height:h},common),group);
        var rawText = String(n.text || '');
        var mathText = extractMathExpression(rawText);
        if (mathText && window.katex && typeof window.katex.renderToString === 'function') {
            var fo = el('foreignObject', { x: x + 5, y: y + 4, width: Math.max(1, w - 10), height: Math.max(1, h - 8) }, group);
            var mathBox = document.createElement('div');
            mathBox.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
            mathBox.className = 'pdfk-diagram-math';
            mathBox.style.pointerEvents = 'none';
            try { mathBox.innerHTML = window.katex.renderToString(mathText, { throwOnError: false, strict: 'ignore', trust: false, displayMode: false, output: 'htmlAndMathml' }); }
            catch (_) { mathBox.textContent = rawText; }
            fo.appendChild(mathBox);
        } else {
            var lines=rawText.split('\n'), lineHeight=17, startY=y+h/2-(lines.length-1)*lineHeight/2+5;
            lines.forEach(function(line,i){el('text',{x:x+w/2,y:startY+i*lineHeight,'text-anchor':'middle','font-size':14,fill:COLORS.text,'pointer-events':'none'},group).textContent=line;});
        }
    }
    function edgePointToward(node, tx, ty) {
        var cx=node.x+node.w/2, cy=node.y+node.h/2, dx=tx-cx, dy=ty-cy;
        if(node.type==='decision') { var denom=Math.abs(dx)/(node.w/2||1)+Math.abs(dy)/(node.h/2||1); var scale=denom?1/denom:0; return {x:cx+dx*scale,y:cy+dy*scale}; }
        var sx=Math.abs(dx)>0?(node.w/2)/Math.abs(dx):Infinity, sy=Math.abs(dy)>0?(node.h/2)/Math.abs(dy):Infinity, k=Math.min(sx,sy);
        return {x:cx+dx*k,y:cy+dy*k};
    }
    function edgeGeometry(edge) {
        var a=nodeById(edge.from), b=nodeById(edge.to); if(!a||!b)return null;
        var ac={x:a.x+a.w/2,y:a.y+a.h/2}, bc={x:b.x+b.w/2,y:b.y+b.h/2};
        var midpoint={x:(ac.x+bc.x)/2,y:(ac.y+bc.y)/2};
        var bend=edge.bend&&isFinite(edge.bend.dx)&&isFinite(edge.bend.dy)?{x:midpoint.x+edge.bend.dx,y:midpoint.y+edge.bend.dy}:midpoint;
        var p1=edgePointToward(a,bend.x,bend.y), p2=edgePointToward(b,bend.x,bend.y);
        return {p1:p1,p2:p2,midpoint:midpoint,bend:bend};
    }
    function render() {
        if(!svg) return;
        while(svg.childNodes.length>1) svg.removeChild(svg.lastChild);
        state.diagram.edges.forEach(function(edge){
            var geo=edgeGeometry(edge); if(!geo)return;
            var p1=geo.p1,p2=geo.p2,bend=geo.bend, selected=edge.id===state.selectedEdgeId;
            var d='M'+p1.x+' '+p1.y+' L'+bend.x+' '+bend.y+' L'+p2.x+' '+p2.y;
            el('path',{'data-edge-hit':edge.id,d:d,fill:'none',stroke:'transparent','stroke-width':16,'pointer-events':'stroke'},svg);
            el('path',{d:d,fill:'none',stroke:selected?'#9a70c7':COLORS.line,'stroke-width':selected?3:2,'marker-end':'url(#pdfkArrow)','pointer-events':'none'},svg);
            var labelText=String(edge.label||'');
            var boxWidth=Math.max(42,Math.min(190,labelText.length*7+18));
            var labelGroup=el('g',{'data-bend-handle':edge.id},svg);
            el('rect',{x:bend.x-boxWidth/2,y:bend.y-13,width:boxWidth,height:26,rx:4,fill:selected?'#e7d9f5':'#f0eafb',stroke:selected?'#8d69b5':'#a995c8','stroke-width':selected?2:1.2},labelGroup);
            var label=el('text',{x:bend.x,y:bend.y+4,'text-anchor':'middle','font-size':11,fill:'#30263e','pointer-events':'none'},labelGroup);
            label.textContent=labelText;
        });
        state.diagram.nodes.forEach(function(n){var g=el('g',{'data-node-id':n.id},svg);drawShape(n,g);});
        var maxX=900,maxY=600;state.diagram.nodes.forEach(function(n){maxX=Math.max(maxX,n.x+n.w+80);maxY=Math.max(maxY,n.y+n.h+80);});
        state.diagram.edges.forEach(function(edge){var geo=edgeGeometry(edge);if(geo){maxX=Math.max(maxX,geo.bend.x+80);maxY=Math.max(maxY,geo.bend.y+80);}});
        state.canvasWidth=maxX;state.canvasHeight=maxY;updateCanvasSize();
    }
    function pointerDown(e){
        var handle=e.target.closest&&e.target.closest('[data-bend-handle]');
        if(handle){var edgeId=handle.getAttribute('data-bend-handle');var edge=state.diagram.edges.find(function(x){return x.id===edgeId;});if(!edge)return;state.selectedEdgeId=edgeId;state.selected=null;var geo=edgeGeometry(edge);state.edgeDrag={id:edgeId,px:e.clientX,py:e.clientY,midpoint:geo.midpoint,dx:edge.bend?edge.bend.dx:0,dy:edge.bend?edge.bend.dy:0,moved:false,checkpointed:false};svg.setPointerCapture(e.pointerId);e.preventDefault();return;}
        var hit=e.target.closest&&e.target.closest('[data-edge-hit]');
        if(hit){state.selectedEdgeId=hit.getAttribute('data-edge-hit');state.selected=null;return;}
        var g=e.target.closest&&e.target.closest('[data-node-id]');if(!g)return;var id=g.getAttribute('data-node-id');state.selectedEdgeId=null;
        if(state.connect){if(!state.connectFrom){state.connectFrom=id;setStatus('Startfigur valgt. Velg målfigur.');}else if(state.connectFrom!==id){checkpoint();state.diagram.edges.push({id:uid('e'),from:state.connectFrom,to:id,label:'',bend:{dx:0,dy:0}});state.connectFrom=null;render();setStatus('Figurene er koblet sammen. Dobbeltklikk pilen for å skrive beslutning/utfall.');}return;}
        state.selected=id;state.selectedEdgeId=null;state.pendingClickNodeId=id;var n=nodeById(id);checkpoint();state.drag={id:id,px:e.clientX,py:e.clientY,x:n.x,y:n.y,moved:false};svg.setPointerCapture(e.pointerId);
    }
    function handleCanvasClick(e){
        if(state.connect)return;
        var edgeHit=e.target.closest&&e.target.closest('[data-edge-hit]');
        var bendHandle=e.target.closest&&e.target.closest('[data-bend-handle]');
        var edgeId=edgeHit?edgeHit.getAttribute('data-edge-hit'):(bendHandle?bendHandle.getAttribute('data-bend-handle'):null);
        if(edgeId){state.selectedEdgeId=edgeId;state.selected=null;if(nodeClickTimer)clearTimeout(nodeClickTimer);nodeClickTimer=setTimeout(function(){nodeClickTimer=null;render();},700);return;}
        var g=e.target.closest&&e.target.closest('[data-node-id]');if(!g)return;var id=g.getAttribute('data-node-id');state.selected=id;state.selectedEdgeId=null;if(nodeClickTimer)clearTimeout(nodeClickTimer);nodeClickTimer=setTimeout(function(){nodeClickTimer=null;render();},700);
    }
    function handleCanvasDoubleClick(e){
        // Do not redraw the SVG between the two clicks: browsers require both
        // clicks to hit the same element before dispatching dblclick.
        if(nodeClickTimer){clearTimeout(nodeClickTimer);nodeClickTimer=null;}
        var hit=e.target.closest&&e.target.closest('[data-edge-hit]');
        var bendHandle=e.target.closest&&e.target.closest('[data-bend-handle]');
        var edgeId=hit?hit.getAttribute('data-edge-hit'):(bendHandle?bendHandle.getAttribute('data-bend-handle'):state.selectedEdgeId);
        if(edgeId&&state.diagram.edges.some(function(edge){return edge.id===edgeId;})){editEdgeText(edgeId,e);return;}
        editNodeText(e);
    }
    function pointerMove(e){
        if(state.edgeDrag){var d=state.edgeDrag, viewBox=svg.viewBox.baseVal;var sx=svg.clientWidth/(viewBox.width||1200),sy=svg.clientHeight/(viewBox.height||800);var dx=d.dx+(e.clientX-d.px)/Math.max(sx,.1),dy=d.dy+(e.clientY-d.py)/Math.max(sy,.1);var edge=state.diagram.edges.find(function(x){return x.id===d.id;});if(edge){if(Math.abs(e.clientX-d.px)>6||Math.abs(e.clientY-d.py)>6){if(!d.checkpointed){checkpoint();d.checkpointed=true;}d.moved=true;}if(d.moved){if(Math.sqrt(dx*dx+dy*dy)<=12)edge.bend={dx:0,dy:0};else edge.bend={dx:dx,dy:dy};render();}}return;}
        if(!state.drag)return;var n=nodeById(state.drag.id);if(!n)return;if(Math.abs(e.clientX-state.drag.px)>4||Math.abs(e.clientY-state.drag.py)>4){state.drag.moved=true;state.pendingClickNodeId=null;}var viewBox = svg.viewBox.baseVal; var scaleX=svg.clientWidth/(viewBox.width||1200),scaleY=svg.clientHeight/(viewBox.height||800);n.x=Math.max(0,state.drag.x+(e.clientX-state.drag.px)/Math.max(scaleX,.1));n.y=Math.max(0,state.drag.y+(e.clientY-state.drag.py)/Math.max(scaleY,.1));render();
    }
    function pointerUp(){if(state.edgeDrag){var moved=state.edgeDrag.moved;state.edgeDrag=null;if(moved)render();return;}if(state.drag&&!state.drag.moved)state.pendingClickNodeId=state.drag.id;else state.pendingClickNodeId=null;state.drag=null;}
    function ensureTextEditor() {
        if (textDialog) return;
        textDialog = html('div', { className: 'pdfk-diagram-text-editor', role: 'dialog', 'aria-modal': 'true' }, overlay);
        textEditorTitle = html('strong', { 'data-pdfk-translation-key': 'Rediger figurtekst' }, textDialog, 'Rediger figurtekst');
        textArea = html('textarea', { 'aria-label': 'Rediger figurtekst', spellcheck: 'false', tabindex: '0', autocomplete: 'off' }, textDialog);
        textArea.disabled = false;
        textArea.readOnly = false;
        textDialog.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
        textArea.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
        var actions = html('div', { className: 'pdfk-diagram-text-actions' }, textDialog);
        var cancel = html('button', { type: 'button' }, actions, 'Avbryt');
        cancel.addEventListener('click', closeTextEditor);
        var save = html('button', { type: 'button', className: 'primary' }, actions, 'Bruk tekst');
        save.addEventListener('click', saveTextEditor);
        textArea.addEventListener('keydown', function (event) {
            // Keep editor keystrokes away from PDF/Joplin keyboard shortcuts.
            event.stopPropagation();
            if (event.key === 'Escape') { event.preventDefault(); closeTextEditor(); }
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); saveTextEditor(); }
        });
        ['keypress', 'keyup'].forEach(function (type) {
            textArea.addEventListener(type, function (event) { event.stopPropagation(); });
        });
    }
    function focusTextEditor() {
        if (!textArea || !textDialog) return;
        textArea.disabled = false;
        textArea.readOnly = false;
        textArea.focus();
        // Joplin/PDF.js may restore focus to its viewer at the end of the
        // double-click event; focus again after that event has completed.
        window.setTimeout(function () {
            if (textArea && textDialog && textDialog.style.display !== 'none') {
                textArea.focus();
                textArea.setSelectionRange(textArea.value.length, textArea.value.length);
            }
        }, 0);
    }
    function editNodeText(e) {
        var g = e.target.closest && e.target.closest('[data-node-id]');
        if (nodeClickTimer) { clearTimeout(nodeClickTimer); nodeClickTimer = null; }
        var nodeId = (g && g.getAttribute('data-node-id')) || state.selected;
        var node = nodeById(nodeId);
        if (!node) return;
        state.selected = node.id;
        editingNodeId = node.id; editingEdgeId = null;
        ensureTextEditor();
        textEditorTitle.dataset.pdfkTranslationKey = 'Rediger figurtekst'; textEditorTitle.textContent = tr('Rediger figurtekst');
        textArea.value = String(node.text || '');
        textDialog.style.display = 'flex';
        render();
        focusTextEditor();
        e.preventDefault();
        e.stopPropagation();
    }
    function editEdgeText(edgeId, event) { var edge=state.diagram.edges.find(function(x){return x.id===edgeId;}); if(!edge)return; if(nodeClickTimer){clearTimeout(nodeClickTimer);nodeClickTimer=null;} state.selectedEdgeId=edgeId;state.selected=null;editingEdgeId=edgeId;editingNodeId=null;ensureTextEditor();textEditorTitle.dataset.pdfkTranslationKey='Beslutning for pilen';textEditorTitle.textContent=tr('Beslutning for pilen');textArea.value=String(edge.label||'');textDialog.style.display='flex';render();focusTextEditor();if(event){event.preventDefault();event.stopPropagation();}}
    function closeTextEditor() { if (textDialog) textDialog.style.display = 'none'; editingNodeId = null; editingEdgeId = null; }
    function saveTextEditor() {
        var node = nodeById(editingNodeId);
        if ((node || state.diagram.edges.some(function(x){return x.id===editingEdgeId;})) && textArea) checkpoint();
        if (node && textArea) { node.text = textArea.value; setStatus('Figurtekst oppdatert.'); }
        var edge = state.diagram.edges.find(function(x){return x.id===editingEdgeId;});
        if (edge && textArea) { edge.label = textArea.value.trim(); setStatus('Beslutning/utfall for pilen oppdatert.'); }
        closeTextEditor(); render();
    }
    function removeSelectedConnections() {
        if(!state.selected){setStatus('Velg en figur først.');return;}
        var id=state.selected, before=state.diagram.edges.length; if (state.diagram.edges.some(function(edge){return edge.from===id||edge.to===id;})) checkpoint();
        state.diagram.edges=state.diagram.edges.filter(function(edge){return edge.from!==id&&edge.to!==id;});
        var removed=before-state.diagram.edges.length;
        render();setStatus(removed?'Piler knyttet til valgt figur fjernet.':'Valgt figur har ingen piler.');
    }
    function deleteSelected(){if(state.selectedEdgeId){checkpoint();var edgeId=state.selectedEdgeId;state.diagram.edges=state.diagram.edges.filter(function(edge){return edge.id!==edgeId;});state.selectedEdgeId=null;render();setStatus('Valgt pil fjernet.');return;}if(!state.selected){setStatus('Velg en figur eller pil først.');return;}checkpoint();var id=state.selected;state.diagram.nodes=state.diagram.nodes.filter(function(n){return n.id!==id;});state.diagram.edges=state.diagram.edges.filter(function(e){return e.from!==id&&e.to!==id;});state.selected=null;render();}
    function buildExportText() {
        var diagram = state.diagram || defaultDiagram();
        var nodes = Array.isArray(diagram.nodes) ? diagram.nodes : [];
        var edges = Array.isArray(diagram.edges) ? diagram.edges : [];
        var nameCounts = Object.create(null);
        var normalizedNames = nodes.map(function (node) {
            var name = String(node.text || '').replace(/\s+/g, ' ').trim() || 'Figur uten tekst';
            var key = name.toLowerCase();
            nameCounts[key] = (nameCounts[key] || 0) + 1;
            return { node: node, name: name, key: key };
        });
        var nameIndexes = Object.create(null);
        var labels = Object.create(null);
        normalizedNames.forEach(function (item) {
            nameIndexes[item.key] = (nameIndexes[item.key] || 0) + 1;
            labels[item.node.id] = nameCounts[item.key] > 1 ? item.name + ' #' + nameIndexes[item.key] : item.name;
        });
        if (!nodes.length) return '# Diagram – logikk\n\nDiagrammet har ingen figurer.';

        var incoming = Object.create(null);
        edges.forEach(function (edge) { incoming[edge.to] = (incoming[edge.to] || 0) + 1; });
        var starts = nodes.filter(function (node) { return !incoming[node.id]; });
        var lines = ['# Diagram – logikk', ''];
        if (starts.length) {
            starts.forEach(function (node) { lines.push('Start med **' + labels[node.id] + '**.'); });
            lines.push('');
        }

        nodes.forEach(function (node) {
            var outgoing = edges.filter(function (edge) { return edge.from === node.id; });
            if (!outgoing.length) return;
            lines.push('Fra **' + labels[node.id] + '**:');
            outgoing.forEach(function (edge) {
                var target = labels[edge.to] || 'ukjent figur';
                var condition = String(edge.label || '').replace(/\s+/g, ' ').trim();
                lines.push(condition
                    ? '- Ved vilkåret «' + condition + '»: gå til **' + target + '**.'
                    : '- Gå videre til **' + target + '**.');
            });
            lines.push('');
        });
        while (lines.length && lines[lines.length - 1] === '') lines.pop();
        return lines.join('\n');
    }
    function updateExportDialogLabels() {
        if (!exportDialog) return;
        exportDialog.querySelectorAll('[data-pdfk-translation-key]').forEach(function (node) { node.textContent = tr(node.dataset.pdfkTranslationKey || ''); });
    }
    function openExportDialog() {
        if (!exportDialog) {
            exportDialog = html('div', { className: 'pdfk-diagram-export', role: 'dialog', 'aria-modal': 'true' }, overlay);
            html('strong', { 'data-pdfk-translation-key': 'Eksport av diagram' }, exportDialog, 'Eksport av diagram');
            exportTextArea = html('textarea', { 'aria-label': 'Eksportert diagramtekst', spellcheck: 'false' }, exportDialog);
            var actions = html('div', { className: 'pdfk-diagram-export-actions' }, exportDialog);
            var closeBtn = html('button', { type: 'button', 'data-pdfk-translation-key': 'Lukk eksport' }, actions, 'Lukk eksport');
            closeBtn.addEventListener('click', function () { exportDialog.style.display = 'none'; });
            var copyBtn = exportDialog.querySelector('[data-pdfk-export-copy]');
            if (!copyBtn) copyBtn = html('button', { type: 'button', className: 'primary', 'data-pdfk-translation-key': 'Kopier eksport', 'data-pdfk-export-copy': 'true' }, actions, 'Kopier eksport');
            Array.prototype.slice.call(exportDialog.querySelectorAll('[data-pdfk-export-copy]')).slice(1).forEach(function (duplicate) { duplicate.remove(); });
            copyBtn.addEventListener('click', async function () {
                exportTextArea.focus(); exportTextArea.select();
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(exportTextArea.value);
                    else if (!document.execCommand('copy')) throw new Error('copy failed');
                    setStatus('Eksporten er kopiert til utklippstavlen.');
                } catch (_) { setStatus('Velg all eksporttekst og kopier manuelt med Ctrl+C.'); }
            });
        }
        exportTextArea.value = buildExportText();
        exportDialog.style.display = 'flex';
        updateExportDialogLabels();
        exportTextArea.focus(); exportTextArea.setSelectionRange(0, 0);
    }

    async function saveDiagram(){try{var response=await window.webviewApi.postMessage({type:'saveDiagram',id:state.id,documentId:state.documentId,noteId:state.noteId,isNew:state.isNew,originalDiagram:state.originalDiagram,diagram:state.diagram});if(response&&response.error)throw new Error(response.error);if(window.PDFKDiagramAreaSaved&&state.diagram&&state.diagram.pdfArea)window.PDFKDiagramAreaSaved(state.diagram.pdfArea,state.id);close();}catch(e){setStatus('Kunne ikke lagre: '+String(e&&e.message||e));}}
    function open(payload){ensureUi();payload=payload||{};state.id=String(payload.id||'');state.documentId=String(payload.documentId||'');state.noteId=String(payload.noteId||'');state.isNew=payload.isNew===true;state.originalDiagram=payload.diagram?clone(payload.diagram):defaultDiagram();state.diagram=payload.diagram?clone(payload.diagram):defaultDiagram();if(!Array.isArray(state.diagram.nodes))state.diagram.nodes=[];if(!Array.isArray(state.diagram.edges))state.diagram.edges=[];state.diagram.edges.forEach(function(edge){if(!edge.bend||!isFinite(edge.bend.dx)||!isFinite(edge.bend.dy))edge.bend={dx:0,dy:0};});state.selected=null;state.selectedEdgeId=null;state.connect=false;state.connectFrom=null;state.drag=null;state.undoStack=[];state.redoStack=[];state.zoom=1;var pdfThemeToggle=document.getElementById('nightModeToggle');applyTheme(!!(pdfThemeToggle&&pdfThemeToggle.checked));overlay.style.display='block';render();if(zoomLabel)zoomLabel.textContent='100%';if(canvas){canvas.scrollLeft=0;canvas.scrollTop=0;}updateHistoryButtons();setStatus(state.diagram.nodes.length?'Dobbeltklikk en figur for å endre tekst. Dobbeltklikk en pil for å skrive beslutning/utfall.':'Velg figurer fra venstre verktøylinje.');}
    function requestClose(){ if (!state.diagram) { close(); return; } var changed = JSON.stringify(state.diagram) !== JSON.stringify(state.originalDiagram); if (!changed) { close(); return; } if (window.confirm('Diagrammet har endringer som ikke er lagret. Vil du lagre før du lukker?')) { saveDiagram(); } else { close(); } }
    function close(){if(overlay)overlay.style.display='none';if(exportDialog)exportDialog.style.display='none';closeTextEditor();state.drag=null;state.pendingClickNodeId=null;if(nodeClickTimer){clearTimeout(nodeClickTimer);nodeClickTimer=null;}}
    window.PDFKDiagramEditor={open:open,close:close,refreshLocale:refreshLocale,buildExportText:buildExportText};
})();
