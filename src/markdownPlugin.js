module.exports = {
    default: function(context) {
        const contentScriptId = context.contentScriptId;
        return {
            plugin: function(markdownIt) {
                // Joplin Rich Text round-trip: den opprinnelige Markdown-kilden
                // må ligge som tekstinnhold i joplin-source, inne i joplin-editable.
                // data-joplin-source-open/close er bare eventuelle ytre avgrensere.
                function renderProtectedSource(source) {
                    const esc = markdownIt.utils.escapeHtml;
                    return '<pre class="joplin-source" data-joplin-language="pdfkommentar" data-joplin-source-open="" data-joplin-source-close="">' + esc(source || '') + '</pre>';
                }

                function renderMetadataRecord(source) {
                    return '<div class="joplin-editable pdfkommentar-metadata">' +
                        renderProtectedSource(source) +
                        '<span class="pdfkommentar-metadata-placeholder" aria-hidden="true"></span>' +
                        '</div>';
                }

                function renderComment(m, options, env) {
                    const esc = markdownIt.utils.escapeHtml;
                    const id = esc(m.id);
                    const type = m.type;
                    const safeScript = esc(contentScriptId);
                    const commentBody = String(m.text || '');

                    // Parse kommentaren separat, men rendr tokenene med de opprinnelige
                    // Joplin-renderer-opsjonene. Disse inneholder blant annet ressursoppslag
                    // (currentLinks/resourceFullPath) som går tapt ved markdownIt.render().
                    const renderSource = type === 'math-formula'
                        ? '$$\n' + (m.text || '').trim() + '\n$$'
                        : commentBody;

                    const commentTokens = markdownIt.parse(renderSource, env || {});
                    const rendered = markdownIt.renderer.render(commentTokens, options || {}, env || {});
                    const cls = type === 'math-formula' ? 'pdfkommentar-math' : type === 'extracted-text' ? 'pdfkommentar-extracted' : 'pdfkommentar-standard';

                    return '<div class="joplin-editable pdfkommentar-editable">' +
                        renderProtectedSource(m.source || '') +
                        '<div class="pdfkommentar-navigation pdfkommentar-text ' + cls + '" data-pdfkommentar-id="' + id + '" data-content-script-id="' + safeScript + '" role="button" tabindex="0"><div class="pdfkommentar-content">' + rendered + '</div></div>' +
                        '</div>';
                }


                function renderDiagram(meta) {
                    const esc = markdownIt.utils.escapeHtml;
                    function extractDiagramMath(value) {
                        const text = String(value || '').trim();
                        if (!text) return '';
                        const wrapped = text.match(/^\$\$([\s\S]+)\$\$$/) || text.match(/^\$([\s\S]+)\$$/) || text.match(/^\\\(([\s\S]+)\\\)$/) || text.match(/^\\\[([\s\S]+)\\\]$/);
                        if (wrapped) return wrapped[1].trim();
                        return /\\(?:omega|alpha|beta|gamma|theta|lambda|mu|pi|frac|sqrt|sin|cos|tan|log|ln|sum|int|left|right|cdot|times|pm|leq|geq|infty|mathrm|mathbf|overline|text)\b/.test(text) ? text : '';
                    }
                    const diagram = meta.diagram || { nodes: [], edges: [] };
                    const nodes = Array.isArray(diagram.nodes) ? diagram.nodes : [];
                    const edges = Array.isArray(diagram.edges) ? diagram.edges : [];
                    const byId = new Map(nodes.map(n => [String(n.id), n]));
                    function edgePoint(node, other) { const cx=Number(node.x||0)+Number(node.w||150)/2,cy=Number(node.y||0)+Number(node.h||76)/2,ox=Number(other.x||0)+Number(other.w||150)/2,oy=Number(other.y||0)+Number(other.h||76)/2,dx=ox-cx,dy=oy-cy,w=Number(node.w||150),h=Number(node.h||76); if(node.type==='decision'){const d=Math.abs(dx)/(w/2||1)+Math.abs(dy)/(h/2||1),k=d?1/d:0;return{x:cx+dx*k,y:cy+dy*k};}const k=Math.min(Math.abs(dx)>0?(w/2)/Math.abs(dx):Infinity,Math.abs(dy)>0?(h/2)/Math.abs(dy):Infinity);return{x:cx+dx*k,y:cy+dy*k}; }
                    let width = 900, height = 560;
                    nodes.forEach(n => { width = Math.max(width, Number(n.x || 0) + Number(n.w || 150) + 60); height = Math.max(height, Number(n.y || 0) + Number(n.h || 76) + 60); });
                    const parts = ['<svg class="pdfkommentar-diagram-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Diagram">', '<defs><marker id="pdfkDiagramArrow" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0 0 L10 4 L0 8 z" fill="#80699e"/></marker></defs>'];
                    edges.forEach(e => {
                        const a=byId.get(String(e.from)), b=byId.get(String(e.to));
                        if(!a||!b)return;
                        const p1=edgePoint(a,b),p2=edgePoint(b,a),x1=p1.x,y1=p1.y,x2=p2.x,y2=p2.y;
                        parts.push('<path d="M'+x1+' '+y1+' L'+x2+' '+y2+'" fill="none" stroke="#75658f" stroke-width="2.5" marker-end="url(#pdfkDiagramArrow)"/>');
                        const labelText=String(e.label||'').trim();
                        if(labelText){
                            const lines=labelText.split(/\r?\n/);
                            const longest=Math.max.apply(null,lines.map(line=>line.length));
                            const boxWidth=Math.max(42,Math.min(190,longest*7+18));
                            const boxHeight=Math.max(26,lines.length*15+10);
                            const cx=(x1+x2)/2,cy=(y1+y2)/2;
                            parts.push('<rect class="pdfkommentar-diagram-edge-label-box" x="'+(cx-boxWidth/2)+'" y="'+(cy-boxHeight/2)+'" width="'+boxWidth+'" height="'+boxHeight+'" rx="4"/>');
                            parts.push('<text class="pdfkommentar-diagram-edge-label" x="'+cx+'" y="'+(cy-(lines.length-1)*7.5+4)+'" text-anchor="middle">'+lines.map((line,i)=>'<tspan x="'+cx+'" dy="'+(i===0?0:15)+'">'+esc(line)+'</tspan>').join('')+'</text>');
                        }
                    });
                    nodes.forEach(n => { const x=Number(n.x||0),y=Number(n.y||0),w=Number(n.w||150),h=Number(n.h||76),type=String(n.type||'process'); const common=' fill="#f0eafb" stroke="#80699e" stroke-width="2"'; let shape='';
                        if(type==='decision')shape='<polygon points="'+(x+w/2)+','+y+' '+(x+w)+','+(y+h/2)+' '+(x+w/2)+','+(y+h)+' '+x+','+(y+h/2)+'"'+common+'/>';
                        else if(type==='terminator'||type==='rounded')shape='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+(type==='terminator'?h/2:14)+'"'+common+'/>';
                        else if(type==='parallelogram')shape='<polygon points="'+(x+22)+','+y+' '+(x+w)+','+y+' '+(x+w-22)+','+(y+h)+' '+x+','+(y+h)+'"'+common+'/>';
                        else if(type==='cloud')shape='<path d="M'+(x+30)+' '+(y+h*.72)+' C'+(x-5)+' '+(y+h*.72)+' '+(x-5)+' '+(y+h*.3)+' '+(x+30)+' '+(y+h*.3)+' C'+(x+35)+' '+(y-5)+' '+(x+w*.65)+' '+(y-5)+' '+(x+w*.7)+' '+(y+h*.25)+' C'+(x+w+15)+' '+(y+h*.18)+' '+(x+w+15)+' '+(y+h*.75)+' '+(x+w*.72)+' '+(y+h*.78)+' Z"'+common+'/>';
                        else if(type==='database'||type==='cylinder')shape='<path d="M'+x+' '+(y+12)+' C'+x+' '+y+' '+(x+w)+' '+y+' '+(x+w)+' '+(y+12)+' V'+(y+h-12)+' C'+(x+w)+' '+(y+h+4)+' '+x+' '+(y+h+4)+' '+x+' '+(y+h-12)+' Z"'+common+'/>';
                        else if(type==='document')shape='<path d="M'+x+' '+y+' h'+w+' v'+(h-12)+' q-18 20 -36 0 q-18 -18 -36 0 q-18 18 -36 0 Z"'+common+'/>';
                        else if(type==='manual')shape='<polygon points="'+(x+15)+','+y+' '+(x+w-15)+','+y+' '+(x+w)+','+(y+h)+' '+x+','+(y+h)+'"'+common+'/>';
                        else if(type==='text')shape='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="#80699e" stroke-dasharray="5 4"/>';
                        else shape='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"'+common+'/>';
                        parts.push(shape);
                        const rawLabel = String(n.text || '');
                        const mathExpression = extractDiagramMath(rawLabel);
                        let renderedMath = '';
                        if (mathExpression) {
                            try {
                                let katex;
                                try { katex = require('katex'); } catch (_) { katex = require('./assets/katex/katex.min.js'); }
                                renderedMath = katex.renderToString(mathExpression, { throwOnError: false, strict: 'ignore', trust: false, displayMode: false, output: 'htmlAndMathml' });
                            } catch (_) { renderedMath = ''; }
                        }
                        if (renderedMath) {
                            parts.push('<foreignObject x="'+(x+5)+'" y="'+(y+4)+'" width="'+Math.max(1,w-10)+'" height="'+Math.max(1,h-8)+'"><div xmlns="http://www.w3.org/1999/xhtml" style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;overflow:hidden;color:#30263e;font-size:12px;white-space:nowrap">'+renderedMath+'</div></foreignObject>');
                        } else {
                            const lines=rawLabel.split('\n'), start=y+h/2-(lines.length-1)*17/2+5;
                            lines.forEach((line,i)=>parts.push('<text x="'+(x+w/2)+'" y="'+(start+i*17)+'" text-anchor="middle" font-size="14" fill="#30263e">'+esc(line)+'</text>'));
                        }
                    });
                    parts.push('</svg>');
                    return '<div class="joplin-editable pdfkommentar-editable">' + renderProtectedSource(meta.source || '') + '<div class="pdfkommentar-navigation pdfkommentar-text pdfkommentar-diagram" data-pdfkommentar-id="' + esc(meta.id) + '" data-pdfkommentar-document-id="' + esc(meta.documentId || '') + '" data-pdfkommentar-diagram="1" data-content-script-id="' + esc(contentScriptId) + '" role="button" tabindex="0"><div class="pdfkommentar-diagram-content">' + parts.join('') + '</div></div></div>';
                }

                function normalizePayloadLine(value) {
                    return String(value || '').replace(/\r/g, '').replace(/[ \t]+$/g, '').replace(/\\+$/g, '').replace(/[ \t]+$/g, '');
                }

                function consumeStoredTextCopies(source, startLine, text) {
                    const expected = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map(normalizePayloadLine);

                    if (!expected.length || expected.every(line => !line)) return startLine + 1;

                    const lines = source.split('\n');
                    let cursor = startLine + 1;
                    let consumed = false;

                    while (cursor < lines.length) {
                        let candidate = cursor;
                        let blanks = 0;

                        while (candidate < lines.length && lines[candidate].trim() === '' && blanks < 2) {
                            candidate++;
                            blanks++;
                        }

                        if (candidate >= lines.length) break;

                        let matches = true;

                        for (let i = 0; i < expected.length; i++) {
                            if (candidate + i >= lines.length || normalizePayloadLine(lines[candidate + i]) !== expected[i]) {
                                matches = false;
                                break;
                            }
                        }

                        if (!matches) break;

                        consumed = true;
                        cursor = candidate + expected.length;
                    }

                    return consumed ? cursor : startLine + 1;
                }

                // PDFKommentar-poster behandles som egne beskyttede pluginblokker.
                // Dette omfatter også dokument-/lenke-/historikkmetadata som ellers
                // ville blitt slettet når Rich Text konverterer HTML tilbake til Markdown.
                markdownIt.block.ruler.before('html_block', 'pdfkommentar_record', function(state, startLine, endLine, silent) {
                    const start = state.bMarks[startLine] + state.tShift[startLine];
                    const end = state.eMarks[startLine];
                    const line = state.src.slice(start, end);

                    const isMetadata = /^<!--PDF(?:D1|L1|H1|G1)\|[^\r\n]*-->$/.test(line);
                    const diagramMatch = line.match(/^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/);

                    const match = line.match(/^<!--PDFK1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|P=(\d+)\|T=(C|ET|MF)\|G=(-?[\d.eE+]+),(-?[\d.eE+]+),(-?[\d.eE+]+),(-?[\d.eE+]+)\|M=(pdf|ocr)\|A=(\d+)\|X=(0|1)\|DATA=([A-Za-z0-9+/=]*)(?:\|IMG=:\/([0-9a-f]{32}))?(?:\|TEXT=[^\r\n]*)?-->$/);

                    if (!match && !diagramMatch && !isMetadata) return false;
                    if (silent) return true;

                    const token = state.push('pdfkommentar_record', 'div', 0);
                    token.block = true;
                    token.map = [startLine, startLine + 1];

                    if (diagramMatch) {
                        let diagram = { version: 1, nodes: [], edges: [] };
                        try {
                            const binary = atob(diagramMatch[3]);
                            const encoded = Array.prototype.map.call(binary, c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('');
                            diagram = JSON.parse(decodeURIComponent(encoded));
                            if (!diagram || !Array.isArray(diagram.nodes) || !Array.isArray(diagram.edges)) throw new Error('invalid');
                        } catch (_) { diagram = { version: 1, nodes: [], edges: [] }; }
                        token.meta = { kind: 'diagram', id: diagramMatch[2], documentId: diagramMatch[1], diagram, source: line };
                        state.line = startLine + 1;
                        return true;
                    }

                    if (!match) {
                        token.meta = { kind: 'metadata', source: line };
                        state.line = startLine + 1;
                        return true;
                    }

                    let text = '';

                    try {
                        const binary = atob(match[12]);
                        const encoded = Array.prototype.map.call(binary, c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('');
                        text = decodeURIComponent(encoded);
                    } catch (_) {
                        text = '[Ugyldig kodet kommentar – innholdet er bevart i Markdown]';
                    }

                    // Også slettemarkører (X=1) må overleve editorbytte, men skal
                    // ikke vises som kommentarer i Markdown-visningen.
                    if (match[11] === '1') {
                        token.meta = { kind: 'metadata', source: line };
                        state.line = startLine + 1;
                        return true;
                    }

                    const meta = {
                        kind: 'comment',
                        id: match[2],
                        page: Number(match[3]),
                        type: match[4] === 'MF' ? 'math-formula' : match[4] === 'ET' ? 'extracted-text' : 'comment',
                        geometry: match.slice(5, 9).join(' '),
                        method: match[9],
                        createdAt: match[10],
                        text,
                        source: line
                    };

                    let nextLine = consumeStoredTextCopies(state.src, startLine, text);

                    token.map = [startLine, nextLine];
                    token.meta = meta;
                    state.line = nextLine;
                    return true;
                });

                markdownIt.renderer.rules.pdfkommentar_record = function(tokens, idx, options, env) {
                    const meta = tokens[idx].meta || {};

                    if (meta.kind === 'diagram') return renderDiagram(meta);
                    return meta.kind === 'metadata' || !String(meta.text || '').trim()
                        ? renderMetadataRecord(meta.source)
                        : renderComment(meta, options, env);
                };
            },

            assets: function() {
                return [
                    { name: 'markdownPluginRuntime.js' },
                    { name: 'markdownPlugin.css' }
                ];
            }
        };
    }
};