/* PDFKommentar – semantic, lossless diagram exporter. */
(function () {
    'use strict';
    if (window.PDFKDiagramExport) return;

    function clone(value) { return JSON.parse(JSON.stringify(value)); }
    function exact(value) { return JSON.stringify(value === undefined ? null : value); }
    function quote(value) { return '«' + String(value == null || value === '' ? 'ikke angitt' : value).replace(/\n/g, ' / ') + '»'; }
    function isMath(value) {
        var text = String(value || '').trim();
        return /^\$\$[\s\S]+\$\$$/.test(text) || /^\$[\s\S]+\$$/.test(text) || /^\\\([\s\S]+\\\)$/.test(text) || /^\\\[[\s\S]+\\\]$/.test(text) || /\\(?:omega|alpha|beta|gamma|theta|lambda|mu|pi|frac|sqrt|sin|cos|tan|log|ln|sum|int|left|right|cdot|times|pm|leq|geq|infty|mathrm|mathbf|overline|text)\b/.test(text);
    }
    function exportMarkdown(input, metadata) {
        var diagram = clone(input || { version: 1, nodes: [], edges: [] });
        var nodes = Array.isArray(diagram.nodes) ? diagram.nodes : [];
        var edges = Array.isArray(diagram.edges) ? diagram.edges : [];
        var byId = new Map();
        nodes.forEach(function (node) { byId.set(String(node && node.id || ''), node); });
        var incoming = new Map(), outgoing = new Map();
        nodes.forEach(function (node) { incoming.set(String(node.id || ''), []); outgoing.set(String(node.id || ''), []); });
        var ids = nodes.map(function (node) { return String(node && node.id || ''); });
        var idSet = new Set(ids);
        var warnings = [];
        if (ids.some(function (id) { return !id; })) warnings.push('En eller flere figurer mangler ID.');
        if (new Set(ids).size !== ids.length) warnings.push('Diagrammet inneholder dupliserte figur-ID-er.');
        var edgeIds = edges.map(function (edge) { return String(edge && edge.id || ''); });
        if (edgeIds.some(function (id) { return !id; })) warnings.push('En eller flere koblinger mangler ID.');
        if (new Set(edgeIds).size !== edgeIds.length) warnings.push('Diagrammet inneholder dupliserte koblings-ID-er.');
        edges.forEach(function (edge) {
            var from = String(edge && edge.from || ''), to = String(edge && edge.to || '');
            if (!idSet.has(from)) warnings.push('Ukjent startfigur i kobling ' + String(edge && edge.id || '(uten ID)') + '.');
            if (!idSet.has(to)) warnings.push('Ukjent målfigur i kobling ' + String(edge && edge.id || '(uten ID)') + '.');
            if (outgoing.has(from)) outgoing.get(from).push(edge);
            if (incoming.has(to)) incoming.get(to).push(edge);
        });
        function nodeName(node) {
            return quote(node && node.text || (node && node.type ? node.type : 'figur uten navn')) + ' [' + String(node && node.id || 'uten ID') + ']';
        }
        function targetName(edge) { var target = byId.get(String(edge.to)); return target ? nodeName(target) : 'UKJENT FIGUR [' + String(edge.to) + ']'; }
        var roots = nodes.filter(function (node) { return (incoming.get(String(node.id || '')) || []).length === 0; });
        var leaves = nodes.filter(function (node) { return (outgoing.get(String(node.id || '')) || []).length === 0; });
        var visitState = new Map(), loopEdges = [];
        function findLoops(nodeId) {
            visitState.set(nodeId, 1);
            (outgoing.get(nodeId) || []).forEach(function (edge) {
                var targetId = String(edge.to || '');
                if (!idSet.has(targetId)) return;
                if (visitState.get(targetId) === 1) loopEdges.push(edge);
                else if (!visitState.get(targetId)) findLoops(targetId);
            });
            visitState.set(nodeId, 2);
        }
        nodes.forEach(function (node) { var id = String(node.id || ''); if (!visitState.get(id)) findLoops(id); });
        var lines = [
            '# Diagram – logikk og avhengigheter', '',
            '## Sammendrag', '',
            '- Antall figurer: **' + nodes.length + '**',
            '- Antall rettede koblinger: **' + edges.length + '**',
            '- Startpunkter (figurer uten innkommende koblinger): **' + roots.length + '**',
            '- Sluttpunkter (figurer uten utgående koblinger): **' + leaves.length + '**', '',
            'Koblingene angir retning fra startfigur til målfigur. Teksten i hver figur er gjengitt som registrert. Ingen manglende vilkår eller koblingsutfall er utledet.'
        ];
        lines.push('', '## Logisk gjennomgang', '');
        if (!nodes.length) lines.push('Diagrammet inneholder ingen figurer.');
        roots.forEach(function (node) { lines.push('- **Mulig startpunkt:** ' + nodeName(node) + '.'); });
        nodes.forEach(function (node, index) {
            var id = String(node.id || ''), next = outgoing.get(id) || [];
            lines.push('', '### ' + (index + 1) + '. ' + nodeName(node));
            lines.push('- Figurtype: `' + String(node.type || 'ukjent') + '`.');
            if (isMath(node.text)) lines.push('- Figurteksten inneholder matematisk uttrykk/LaTeX; originalteksten er bevart uendret i JSON-delen.');
            if (!next.length) {
                lines.push('- Ingen utgående koblinger er registrert. Figuren er dermed et endepunkt i den lagrede grafen.');
            } else if (String(node.type || '').toLowerCase() === 'decision') {
                lines.push('- **Beslutning/vilkår:** ' + quote(node.text) + '. Vilkåret er skrevet i beslutningsfiguren.');
                lines.push('- Registrerte utfall:');
                next.forEach(function (edge) {
                    var outcome = String(edge.label || '').trim();
                    lines.push('  - **' + (outcome ? quote(outcome) : 'Utfall ikke angitt') + '** → ' + targetName(edge) + '.');
                });
            } else {
                lines.push('- **Neste steg / avhengigheter:**');
                next.forEach(function (edge) {
                    var label = String(edge.label || '').trim();
                    lines.push('  - ' + (label ? 'Når koblingen er ' + quote(label) + ', ' : '') + 'fortsett til ' + targetName(edge) + '.');
                });
            }
            var extras = Object.keys(node).filter(function (key) { return !['id', 'type', 'x', 'y', 'w', 'h', 'text'].includes(key); });
            if (extras.length) lines.push('- Tilleggsdata er bevart i JSON: ' + extras.map(function (key) { return '`' + key + '`'; }).join(', ') + '.');
        });
        lines.push('', '## Sløyfer og tilbakekoblinger', '');
        if (!loopEdges.length) lines.push('Ingen rettede sløyfer ble identifisert i koblingsgrafen.');
        loopEdges.forEach(function (edge) {
            var source = byId.get(String(edge.from));
            lines.push('- Tilbakekobling fra ' + (source ? nodeName(source) : 'UKJENT FIGUR [' + String(edge.from) + ']') + ' til ' + targetName(edge) + (edge.label ? ' (utfall/etikett: ' + quote(edge.label) + ')' : '') + '.');
        });
        lines.push('', '## Koblingsliste', '');
        if (!edges.length) lines.push('Det er ingen koblinger i diagrammet.');
        edges.forEach(function (edge, index) {
            var source = byId.get(String(edge.from));
            lines.push((index + 1) + '. ' + (source ? nodeName(source) : 'UKJENT FIGUR [' + String(edge.from) + ']') + ' → ' + targetName(edge) + '; utfall/etikett: ' + quote(edge.label || 'ikke angitt') + '; koblings-ID: `' + String(edge.id || '') + '`.');
        });
        lines.push('', '## Validering', '');
        lines.push(warnings.length ? warnings.map(function (warning) { return '- ADVARSEL: ' + warning; }).join('\n') : '- Alle koblinger peker på figurer som finnes i eksporten.');
        var meta = metadata || {};
        var payload = {
            format: 'PDFKommentar-Diagram-Export',
            formatVersion: 2,
            diagramId: String(meta.diagramId || ''),
            documentId: String(meta.documentId || ''),
            diagram: diagram
        };
        var json = JSON.stringify(payload, null, 2);
        var fence = '```';
        (json.match(/`+/g) || []).forEach(function (run) { if (run.length >= fence.length) fence = '`'.repeat(run.length + 1); });
        lines.push('', '## Komplett teknisk data (JSON)', '',
            'JSON-dataene nedenfor er autoritative og skal brukes ved videre redigering eller gjenoppbygging. De bevarer alle figur- og koblings-ID-er, koordinater, tekststrenger, vilkår, LaTeX-uttrykk, versjonsfelt og øvrige egendefinerte egenskaper. Den logiske gjennomgangen over er laget for lesing; JSON-delen sikrer tapsfrihet.',
            '', fence + 'json', json, fence);
        return lines.join('\n');
    }
    window.PDFKDiagramExport = { exportMarkdown: exportMarkdown, isMath: isMath };
})();
