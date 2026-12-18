
import joplin from 'api';
import {
    MenuItemLocation,
    ContentScriptType,
    SettingItemType,
    ModelType
} from '../api/types';
import {
    toFileUrl,
    convertFileUrlToPath,
    getFileName,
    normalizeFilePath,
    stableDocumentId,
} from './core/pdfPathUtils';
import { readStablePdfFile, getPdfFileSignature } from './core/pdfFileReader';


const CHUNK_SIZE = 192 * 1024;

const LEGACY_ANNOTATION_START = '<!-- PDFKOMMENTAR_DATA_START';
const LEGACY_ANNOTATION_END = 'PDFKOMMENTAR_DATA_END -->';

const MARKDOWN_CONTENT_SCRIPT_ID = 'pdfKommentarMarkdown';

const OCR_LANGUAGES: { [code: string]: string } = {
    ces: 'Tsjekkisk',
    chi_sim: 'Kinesisk (forenklet)',
    dan: 'Dansk',
    deu: 'Tysk',
    ell: 'Gresk',
    eng: 'Engelsk',
    est: 'Estisk',
    fin: 'Finsk',
    fra: 'Fransk',
    hun: 'Ungarsk',
    isl: 'Islandsk',
    ita: 'Italiensk',
    jpn: 'Japansk',
    lav: 'Latvisk',
    lit: 'Litauisk',
    nld: 'Nederlandsk',
    nor: 'Norsk',
    pol: 'Polsk',
    por: 'Portugisisk',
    slk: 'Slovakisk',
    slv: 'Slovensk',
    spa: 'Spansk',
    swe: 'Svensk',
    tur: 'Tyrkisk',
    ukr: 'Ukrainsk',
    vie: 'Vietnamesisk',
};

const DEFAULT_OCR_LANGUAGE = 'nor';

interface PdfAnnotation {
    id: string;
    page: number;
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
    type?: 'comment' | 'extracted-text' | 'math-formula';
    method?: 'pdf' | 'ocr';
    createdAt: number;
}

interface PdfAnnotationEntry {
    documentId: string;
    filePath: string;
    comments: PdfAnnotation[];
}

interface PdfLink {
    kind: 'file' | 'resource';
    value: string;
    label: string;
}

interface PdfAreaLink {
    id: string; sourcePage: number; sourceX: number; sourceY: number; sourceW: number; sourceH: number;
    targetPage: number; targetX: number; targetY: number; targetW: number; targetH: number;
}

interface PdfCrossLink {
    id: string; targetNoteId: string; targetDocumentId: string; targetPath: string;
    sourcePage: number; sourceX: number; sourceY: number; sourceW: number; sourceH: number;
    targetPage: number; targetX: number; targetY: number; targetW: number; targetH: number;
}

interface PdfAnnotationData {
    version: number;
    pdfs: PdfAnnotationEntry[];
    unassignedComments?: PdfAnnotation[];
}

let panelHandle: string | null = null;
let panelVisible = false;

let activePdfFiles: Array<{
    path: string;
    storageKey: string;
    name: string;
    documentId: string;
}> = [];

let activePdfBuffer: Buffer | null = null;
let activePdfBufferRequestId: string | null = null;
let activePdfFileSignature: string | null = null;
let activePdfReadyForAnnotations = false;
let activeNoteId: string | null = null;
let pdfListRequestSequence = 0;
let activePdfPath: string | null = null;
let activePdfDocumentId: string | null = null;
let pendingCrossPdfLink: any = null;

// Cache for PDF-list metadata. Reuse unchanged entries after link deletion so
// selecting another PDF does not repeat resourcePath/stat calls for every file.
const pdfListCache = new Map<string, { body: string; result: any }>();

// Én ventende navigering fra PDF-viseren til tilsvarende Markdown-kommentar.
let pendingMarkdownScroll: { requestId: string; annotationId: string } | null = null;
let markdownScrollRequestSequence = 0;

let ocrAssetConfig: {
    workerPath: string;
    corePath: string;
    langPath: string;
} | null = null;

// -------------------------------------------------------------
// PDF-lenker
// -------------------------------------------------------------

function findPdfLinks(body: string): PdfLink[] {
    const source = String(body || '');
    const found = new Map<string, PdfLink>();
    const markdownLink = /\[([^\]]+)\]\s*\\?\(\s*(file:\/\/\/[^\s)]+|:\/[0-9a-f]{32})\s*\\?\)/gi;
    let match: RegExpExecArray | null;
    while ((match = markdownLink.exec(source)) !== null) {
        const label = match[1].trim();
        const target = match[2].replace(/[.,;!?]+$/, '');
        if (!/\.pdf$/i.test(label) && !/\.pdf(?:[?#].*)?$/i.test(target)) continue;
        const resource = target.match(/^:\/([0-9a-f]{32})$/i);
        const item: PdfLink = resource
            ? { kind: 'resource', value: resource[1].toLowerCase(), label }
            : { kind: 'file', value: target, label };
        found.set(item.kind + ':' + item.value.toLowerCase(), item);
    }

    // Støtt også rene file:///URL-er som ikke står i en Markdown-lenke.
    const rawFiles = source.match(/file:\/\/\/[^\s<>"')\]]+/gi) || [];
    for (const raw of rawFiles) {
        const value = raw.replace(/[.,;!?]+$/, '');
        if (!/\.pdf(?:[?#].*)?$/i.test(value)) continue;
        const key = 'file:' + value.toLowerCase();
        if (!found.has(key)) found.set(key, { kind: 'file', value, label: getFileName(value) });
    }
    return Array.from(found.values());
}

// -------------------------------------------------------------
// Permanent kommentarstruktur direkte i Joplin-Markdown
// -------------------------------------------------------------

function createDocumentId(): string {
    return 'pdf_' + Date.now().toString(36) + '_' +
        Math.random().toString(36).slice(2, 12);
}

function createEmptyAnnotationData(): PdfAnnotationData {
    return { version: 3, pdfs: [], unassignedComments: [] };
}

function decodeAttribute(value: string): string {
    try { return decodeURIComponent(value); } catch (_) { return value; }
}

function parseCommentType(value: string): PdfAnnotation['type'] {
    if (value === 'MF') return 'math-formula';
    if (value === 'ET') return 'extracted-text';
    return 'comment';
}

function serializeCommentType(value?: PdfAnnotation['type']): string {
    return value === 'math-formula' ? 'MF' :
        value === 'extracted-text' ? 'ET' : 'C';
}

function encodeRecordText(value: string): string {
    return Buffer.from(String(value || ''), 'utf8').toString('base64');
}

function decodeRecordText(value: string): string {
    return Buffer.from(value || '', 'base64').toString('utf8');
}

function serializeDocumentRecord(entry: PdfAnnotationEntry): string {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(entry.documentId)) throw new Error('Ugyldig dokument-ID.');
    return '<!--PDFD1|DID=' + entry.documentId + '|F=' + encodeRecordText(entry.filePath || '') + '-->';
}

function searchableRecordText(value: string): string {
    // Ren, énlinjes tekst i HTML-kommentaren. DATA forblir autoritativ og tapsfri.
    return String(value || '').replace(/[\r\n]+/g, ' ').replace(/-->/g, '-- >');
}

function serializeCommentRecord(documentId: string, comment: PdfAnnotation, deleted: boolean = false): string {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(documentId)) throw new Error('Ugyldig dokument-ID.');
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(String(comment.id || ''))) throw new Error('Ugyldig kommentar-ID.');
    const g = [comment.x, comment.y, comment.width, comment.height].map(v => Number(v) || 0);
    const type = serializeCommentType(comment.type);
    const method = comment.method === 'ocr' ? 'ocr' : 'pdf';
    const created = Number(comment.createdAt) > 0 ? Math.floor(Number(comment.createdAt)) : 0;
    return '<!--PDFK1|DID=' + documentId + '|ID=' + comment.id +
        '|P=' + Math.max(0, Math.floor(Number(comment.page) || 0)) +
        '|T=' + type + '|G=' + g.join(',') + '|M=' + method +
        '|A=' + created + '|X=' + (deleted ? '1' : '0') +
        '|DATA=' + encodeRecordText(comment.text) +
        '|TEXT=' + searchableRecordText(comment.text) + '-->';

}

function serializeDiagramRecord(documentId: string, id: string, diagram: any): string {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(documentId) || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('Ugyldig diagram-ID.');
    const payload = Buffer.from(JSON.stringify(diagram), 'utf8').toString('base64');
    return '<!--PDFG1|DID=' + documentId + '|ID=' + id + '|DATA=' + payload + '-->';
}

function getDiagramsForDocument(body: string, documentId: string): any[] {
    const result: any[] = [];
    const pattern = /^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/gm;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(body)) !== null) {
        if (match[1] !== documentId) continue;
        try {
            const diagram = JSON.parse(Buffer.from(match[3], 'base64').toString('utf8'));
            const area = diagram && diagram.pdfArea;
            if (!area || !Number.isInteger(area.page) || area.page < 1 ||
                ![area.x, area.y, area.width, area.height].every((v: any) => Number.isFinite(Number(v))) ||
                area.x < 0 || area.y < 0 || area.width <= 0 || area.height <= 0 ||
                area.x + area.width > 1.001 || area.y + area.height > 1.001) continue;
            result.push({ id: match[2], page: area.page, x: area.x, y: area.y, width: area.width, height: area.height });
        } catch (_) { /* Ignorer ugyldige/eldre diagramdata. */ }
    }
    return result;
}

function serializePdfAreaLink(documentId: string, link: PdfAreaLink): string {
    const values = [link.sourceX, link.sourceY, link.sourceW, link.sourceH, link.targetX, link.targetY, link.targetW, link.targetH];
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(documentId) || !/^[A-Za-z0-9_-]{1,128}$/.test(link.id) ||
        !Number.isInteger(link.sourcePage) || link.sourcePage < 1 || !Number.isInteger(link.targetPage) || link.targetPage < 1 ||
        values.some(v => !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 1.001) || link.sourceX + link.sourceW > 1.001 || link.sourceY + link.sourceH > 1.001 || link.targetX + link.targetW > 1.001 || link.targetY + link.targetH > 1.001) throw new Error('Ugyldig PDF-lenke.');
    return '<!--PDFL1|DID=' + documentId + '|ID=' + link.id + '|SP=' + link.sourcePage + '|SG=' + values.slice(0,4).join(',') + '|TP=' + link.targetPage + '|TG=' + values.slice(4).join(',') + '-->';
}

function serializePdfCrossLink(documentId: string, link: PdfCrossLink): string {
    const values = [link.sourceX, link.sourceY, link.sourceW, link.sourceH, link.targetX, link.targetY, link.targetW, link.targetH];
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(documentId) || !/^[A-Za-z0-9_-]{1,128}$/.test(link.id) ||
        !/^[A-Za-z0-9_-]{1,256}$/.test(link.targetNoteId) || !/^[A-Za-z0-9_-]{1,128}$/.test(link.targetDocumentId) ||
        !Number.isInteger(link.sourcePage) || link.sourcePage < 1 || !Number.isInteger(link.targetPage) || link.targetPage < 1 ||
        values.some(v => !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 1.001) ||
        link.sourceX + link.sourceW > 1.001 || link.sourceY + link.sourceH > 1.001 || link.targetX + link.targetW > 1.001 || link.targetY + link.targetH > 1.001) {
        throw new Error('Ugyldig krysslenke.');
    }
    return '<!--PDFX1|DID=' + documentId + '|ID=' + link.id + '|TN=' + encodeRecordText(link.targetNoteId) +
        '|TD=' + link.targetDocumentId + '|F=' + encodeRecordText(link.targetPath || '') +
        '|SP=' + link.sourcePage + '|SG=' + values.slice(0,4).join(',') +
        '|TP=' + link.targetPage + '|TG=' + values.slice(4).join(',') + '-->';
}

function getPdfCrossLinks(body: string, documentId: string): PdfCrossLink[] {
    const result: PdfCrossLink[] = [];
    for (const line of splitPdfMetadataLines(body)) {
        if (!line.startsWith('<!--PDFX1|')) continue;
        const m = line.match(/^<!--PDFX1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|TN=([A-Za-z0-9+/=]*)\|TD=([A-Za-z0-9_-]{1,128})\|F=([A-Za-z0-9+/=]*)\|SP=(\d+)\|SG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)\|TP=(\d+)\|TG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)-->$/);
        if (!m) throw new Error('Ugyldig PDFX1-krysslenke. Notatet ble ikke endret.');
        if (m[1] !== documentId) continue;
        const n = m.slice(6).map(Number);
        if (n.some(v => !Number.isFinite(v)) || n.slice(1,5).some(v => v < 0 || v > 1.001) || n.slice(6,10).some(v => v < 0 || v > 1.001) || n[1]+n[3] > 1.001 || n[2]+n[4] > 1.001 || n[6]+n[8] > 1.001 || n[7]+n[9] > 1.001) throw new Error('Ugyldig geometri i PDFX1.');
        result.push({ id:m[2], targetNoteId:decodeRecordText(m[3]), targetDocumentId:m[4], targetPath:decodeRecordText(m[5]), sourcePage:n[0], sourceX:n[1], sourceY:n[2], sourceW:n[3], sourceH:n[4], targetPage:n[5], targetX:n[6], targetY:n[7], targetW:n[8], targetH:n[9] });
    }
    return result;
}

function serializePdfNavigationHistory(documentId: string, history: any[], historyIndex: number): string {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(documentId)) throw new Error('Ugyldig dokument-ID for navigasjonshistorikk.');
    const safe = history.slice(-10).map((item: any) => {
        const page = Number(item.page), y = Number(item.y), x = Number(item.x);
        if (!Number.isInteger(page) || page < 1 || !Number.isFinite(y) || !Number.isFinite(x) || y < 0 || y > 1 || x < 0 || x > 1) throw new Error('Ugyldig PDF-posisjon.');
        return [page, y.toFixed(4), x.toFixed(4)].join(',');
    });
    const index = Math.max(-1, Math.min(safe.length - 1, Math.trunc(Number(historyIndex))));
    return '<!--PDFH1|DID=' + documentId + '|I=' + index + '|H=' + safe.join(';') + '-->';
}

function splitPdfMetadataLines(body: string): string[] {
    // Tolerer at HTML-kommentarer for PDF-metadata er limt sammen uten linjeskift.
    // Dette kan skje ved redigering/sammenslåing av Markdown i Joplin.
    return String(body || '')
        .replace(/\r\n/g, '\n')
        .replace(/-->(?=<!--PDF(?:D1|K1|L1|X1|H1|G1)\|)/g, '-->\n')
        .split('\n');
}

function getPdfNavigationHistory(body: string, documentId: string): { history: {page:number;y:number;x:number}[]; historyIndex:number } {
    let found: { history: {page:number;y:number;x:number}[]; historyIndex:number } = { history:[], historyIndex:-1 };
    for (const line of splitPdfMetadataLines(body)) {
        if (!line.startsWith('<!--PDFH1|')) continue;
        const m = line.match(/^<!--PDFH1\|DID=([A-Za-z0-9_-]{1,128})\|I=(-?\d+)\|H=([0-9,.;-]*)-->$/);
        if (!m) throw new Error('Ugyldig PDFH1-navigasjonshistorikk. Notatet ble ikke endret.');
        if (m[1] !== documentId) continue;
        const history = m[3] ? m[3].split(';').map(part => {
            const n = part.split(',').map(Number);
            if (n.length !== 3 || !Number.isInteger(n[0]) || n[0] < 1 || !Number.isFinite(n[1]) || !Number.isFinite(n[2]) || n[1] < 0 || n[1] > 1 || n[2] < 0 || n[2] > 1) throw new Error('Ugyldig posisjon i PDFH1.');
            return {page:n[0], y:n[1], x:n[2]};
        }) : [];
        if (history.length > 10) throw new Error('PDFH1 inneholder mer enn 10 posisjoner.');
        found = { history, historyIndex:Math.max(-1, Math.min(history.length - 1, Number(m[2]))) };
    }
    return found;
}

const PDF_NAVIGATION_USER_DATA_KEY = 'pdfkommentar.navigationHistory.v1';

function getStoredPdfNavigationHistory(rawValue: any, documentId: string): { history: {page:number;y:number;x:number}[]; historyIndex:number } | null {
    try {
        const saved = rawValue && typeof rawValue === 'object' ? rawValue[documentId] : null;
        if (!saved || !Array.isArray(saved.history)) return null;

        const history = saved.history.slice(-10).map((item: any) => {
            const page = Number(item.page);
            const y = Number(item.y);
            const x = Number(item.x);
            if (!Number.isInteger(page) || page < 1 || !Number.isFinite(y) || !Number.isFinite(x) || y < 0 || y > 1 || x < 0 || x > 1) {
                throw new Error('Ugyldig lagret PDF-posisjon.');
            }
            return { page, y, x };
        });

        const requestedIndex = Number(saved.historyIndex);
        const historyIndex = Number.isInteger(requestedIndex)
            ? Math.max(-1, Math.min(history.length - 1, requestedIndex))
            : history.length - 1;
        return { history, historyIndex };
    } catch (_) {
        // En ugyldig/eldre userData-post skal ikke hindre at PDF-en åpnes.
        return null;
    }
}

function getPdfAreaLinks(body: string, documentId: string): PdfAreaLink[] {
    const result = new Map<string, PdfAreaLink>();
    for (const line of splitPdfMetadataLines(body)) {
        if (!line.startsWith('<!--PDFL1|')) continue;
        const m = line.match(/^<!--PDFL1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|SP=(\d+)\|SG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)\|TP=(\d+)\|TG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)-->$/);
        if (!m) throw new Error('Ugyldig PDFL1-lenke. Notatet ble ikke endret.');
        if (m[1] !== documentId) continue;
        const n = m.slice(3).map(Number);
        if (n.some(v => !Number.isFinite(v)) || n.slice(1,5).some(v => v < 0 || v > 1.001) || n.slice(6,10).some(v => v < 0 || v > 1.001) || n[1]+n[3] > 1.001 || n[2]+n[4] > 1.001 || n[6]+n[8] > 1.001 || n[7]+n[9] > 1.001) throw new Error('Ugyldig geometri i PDF-lenke.');
        result.set(m[2], { id:m[2], sourcePage:n[0], sourceX:n[1], sourceY:n[2], sourceW:n[3], sourceH:n[4], targetPage:n[5], targetX:n[6], targetY:n[7], targetW:n[8], targetH:n[9] });
    }
    return Array.from(result.values());
}

interface FlatRecordState {
    data: PdfAnnotationData;
    documentRaw: Map<string, string>;
    commentRaw: Map<string, string>;
    commentDocument: Map<string, string>;
    deletedComments: Map<string, Set<string>>;
}

function parseFlatMarkdownRecords(body: string): FlatRecordState {
    const data = createEmptyAnnotationData();
    const documentRaw = new Map<string, string>();
    const commentRaw = new Map<string, string>();
    const commentDocument = new Map<string, string>();
    const deletedComments = new Map<string, Set<string>>();
    const entries = new Map<string, PdfAnnotationEntry>();
    const commentMap = new Map<string, PdfAnnotation>();
    const lines = splitPdfMetadataLines(body);
    for (const line of lines) {
        if (line.startsWith('<!--PDFD1|')) {
            const m = line.match(/^<!--PDFD1\|DID=([A-Za-z0-9_-]{1,128})\|F=([A-Za-z0-9+/=]*)-->$/);
            if (!m) throw new Error('Ugyldig PDFD1-registrering. Notatet ble ikke endret.');
            const path = decodeRecordText(m[2]);
            const existing = entries.get(m[1]);
            if (existing && existing.filePath && path && normalizeFilePath(existing.filePath) !== normalizeFilePath(path)) {
                // Seneste gyldige dokumentregistrering er autoritativ.
                existing.filePath = path;
            } else if (!existing) {
                entries.set(m[1], { documentId: m[1], filePath: path, comments: [] });
            } else if (path) existing.filePath = path;
            documentRaw.set(m[1], line);
            continue;
        }
        if (line.startsWith('<!--PDFX1|')) {
            const m = line.match(/^<!--PDFX1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|TN=([A-Za-z0-9+/=]*)\|TD=([A-Za-z0-9_-]{1,128})\|F=([A-Za-z0-9+/=]*)\|SP=(\d+)\|SG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)\|TP=(\d+)\|TG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)-->$/);
            if (!m || m.slice(6).map(Number).some(n => !Number.isFinite(n))) throw new Error('Ugyldig PDFX1-registrering. Notatet ble ikke endret.');
            if (!entries.has(m[1])) entries.set(m[1], { documentId: m[1], filePath: '', comments: [] });
            continue;
        }
        if (line.startsWith('<!--PDFL1|')) {
            const m = line.match(/^<!--PDFL1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|SP=(\d+)\|SG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)\|TP=(\d+)\|TG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)-->$/);
            if (!m || m.slice(3).map(Number).some(n => !Number.isFinite(n))) throw new Error('Ugyldig PDFL1-registrering. Notatet ble ikke endret.');
            if (!entries.has(m[1])) entries.set(m[1], { documentId: m[1], filePath: '', comments: [] });
            continue;
        }
        if (line.startsWith('<!--PDFK1|')) {
            const m = line.match(/^<!--PDFK1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|P=(\d+)\|T=(C|ET|MF)\|G=(-?[\d.eE+]+),(-?[\d.eE+]+),(-?[\d.eE+]+),(-?[\d.eE+]+)\|M=(pdf|ocr)\|A=(\d+)\|X=(0|1)\|DATA=([A-Za-z0-9+/=]*)(?:\|IMG=:\/([0-9a-f]{32}))?(?:\|TEXT=[^\r\n]*)?-->$/);
            if (!m) throw new Error('Ugyldig PDFK1-registrering. Notatet ble ikke endret.');
            const did = m[1], id = m[2];
            const previousDid = commentDocument.get(id);
            if (previousDid && previousDid !== did) throw new Error('Kommentar-ID ' + id + ' er knyttet til flere dokumenter. Notatet ble ikke endret.');
            const numbers = m.slice(5, 9).map(Number);
            if (numbers.some(n => !Number.isFinite(n))) throw new Error('Ugyldig geometri i kommentar ' + id + '.');
            commentDocument.set(id, did);
            commentRaw.set(id, line);
            if (m[11] === '1') {
                commentMap.delete(id);
                if (!deletedComments.has(did)) deletedComments.set(did, new Set<string>());
                deletedComments.get(did)!.add(id);
                continue;
            }
            const deletedForDocument = deletedComments.get(did);
            if (deletedForDocument) deletedForDocument.delete(id);
            const comment: PdfAnnotation = {
                id, page: Number(m[3]), type: parseCommentType(m[4]),
                x: numbers[0], y: numbers[1], width: numbers[2], height: numbers[3],
                method: m[9] === 'ocr' ? 'ocr' : 'pdf', createdAt: Number(m[10]),
                text: decodeRecordText(m[12]),
            };
            commentMap.set(id, comment); // Siste registrering for ID-en gjelder.
            if (!entries.has(did)) entries.set(did, { documentId: did, filePath: '', comments: [] });
            continue;
        }
    }
    for (const [id, comment] of commentMap) {
        const did = commentDocument.get(id)!;
        const entry = entries.get(did)!;
        entry.comments.push(comment);
    }
    data.pdfs = Array.from(entries.values());
    return { data, documentRaw, commentRaw, commentDocument, deletedComments };
}

function parseMarkdownComments(content: string, seenComments: Set<string>): PdfAnnotation[] {
    const comments: PdfAnnotation[] = [];
    const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
    const header = /^:::PDFk\s+ID=([A-Za-z0-9_-]{1,128})(?:\s+(P\d+))?(?:\s+(T_[A-Z]+))?(?:\s+(G\s+[-+\d.eE]+\s+[-+\d.eE]+\s+[-+\d.eE]+\s+[-+\d.eE]+))?(?:\s+(M_[A-Z]+))?(?:\s+(A\d+))?\s*$/;
    let i = 0;
    let closeCount = 0;
    while (i < lines.length) {
        const match = lines[i].match(header);
        if (!match) {
            if (/^:::PDFk\s+/.test(lines[i])) throw new Error('Ugyldig PDFk-header. Notatet ble ikke endret.');
            if (/^\\?:::ENDPDFk\s*$/.test(lines[i])) {
                if (lines[i].startsWith('\\')) { i++; continue; }
                throw new Error('PDFk-sluttmarkør uten tilhørende kommentar. Notatet ble ikke endret.');
            }
            i++;
            continue;
        }

        const id = match[1];
        if (seenComments.has(id)) throw new Error('Duplikat kommentar-ID=' + id + '. Notatet ble ikke endret.');
        seenComments.add(id);
        const geometry = match[4] ? match[4].trim().split(/\s+/).slice(1).map(Number) : [0, 0, 0, 0];
        if (geometry.length !== 4 || geometry.some(n => !Number.isFinite(n))) throw new Error('Ugyldig geometri for kommentar ' + id + '. Notatet ble ikke endret.');

        const textLines: string[] = [];
        i++;
        let closed = false;
        while (i < lines.length) {
            const line = lines[i];
            if (/^:::PDFk\s+/.test(line)) throw new Error('Nestet PDFk-blokk. Notatet ble ikke endret.');
            // Støtt både korrekt markør på egen linje og eldre data der markøren
            // ble skrevet direkte etter siste tekst/formeltegn.
            const closeAt = line.lastIndexOf(':::ENDPDFk');
            if (closeAt >= 0 && closeAt + ':::ENDPDFk'.length === line.length &&
                (closeAt === 0 || line.charAt(closeAt - 1) !== '\\')) {
                const prefix = line.slice(0, closeAt);
                if (prefix) textLines.push(prefix);
                closeCount++;
                closed = true;
                i++;
                break;
            }
            if (/^\\:::ENDPDFk\s*$/.test(line)) {
                textLines.push(line.replace(/^\\/, ''));
            } else {
                textLines.push(line);
            }
            i++;
        }
        if (!closed) throw new Error('PDFk-kommentar ' + id + ' mangler sluttmarkør. Notatet ble ikke endret.');
        comments.push({
            id,
            page: match[2] ? Number(match[2].slice(1)) : 0,
            x: geometry[0], y: geometry[1], width: geometry[2], height: geometry[3],
            text: textLines.join('\n').replace(/\\:::ENDPDFk(?=$)/gm, ':::ENDPDFk').trimEnd(),
            type: parseCommentType(match[3] ? match[3].slice(2) : 'C'),
            method: match[5] === 'M_OCR' ? 'ocr' : 'pdf',
            createdAt: match[6] ? Number(match[6].slice(1)) : 0,
        });
    }
    const totalOpens = (content.match(/^:::PDFk\s+/gm) || []).length;
    if (totalOpens !== comments.length || closeCount !== comments.length) {
        throw new Error('En eller flere PDFk-kommentarer har ugyldig struktur. Ingen data ble endret.');
    }
    return comments;
}

function mergeLegacyMarkdownComments(body: string, data: PdfAnnotationData): void {
    const known = new Set<string>();
    for (const entry of data.pdfs) for (const comment of entry.comments || []) known.add(String(comment.id));
    for (const comment of data.unassignedComments || []) known.add(String(comment.id));
    // Eldre blokker tillot ::: på samme linje som tekst. De migreres bare én
    // gang, og alltid som uavklarte dersom JSON ikke allerede kjenner ID-en.
    const expression = /^:::pdfkommentar\[id=([A-Za-z0-9_-]{1,128})([^\]]*)\]\\?\s*\r?\n([\s\S]*?):::\s*$/gm;
    let match: RegExpExecArray | null;
    while ((match = expression.exec(body)) !== null) {
        const id = match[1];
        let text = match[3].replace(/\r\n/g, '\n').replace(/\s+$/, '');
        if (known.has(id)) {
            // En tidligere feil kunne ha kopiert neste PDF-lenke inn i JSON-teksten.
            // Behold JSON-sidetall/geometri, men gjenopprett ren tekst fra den gamle
            // synlige blokken når JSON-teksten tydelig inneholder dokumentstruktur.
            const existing = data.pdfs.reduce((found, entry) => found || entry.comments.find(c => String(c.id) === id), undefined as PdfAnnotation | undefined)
                || (data.unassignedComments || []).find(c => String(c.id) === id);
            if (existing && /file:\/\/\/|\.pdf\]|:::pdfkommentar|PDFKOMMENTAR_/i.test(existing.text || '') && !/file:\/\/\/|\.pdf\]|:::pdfkommentar|PDFKOMMENTAR_/i.test(text)) {
                existing.text = text;
            }
            continue;
        }
        const attrs = match[2] || '';
        const type = attrs.match(/\btype=(comment|extracted-text|math-formula)/);
        data.unassignedComments = data.unassignedComments || [];
        data.unassignedComments.push({
            id, page: 0, x: 0, y: 0, width: 0, height: 0, text,
            type: type ? type[1] as PdfAnnotation['type'] : 'comment', createdAt: Date.now(),
        });
        known.add(id);
    }
}

function findImmediatelyPrecedingPdfPath(body: string, markerIndex: number): string {
    const before = body.slice(0, markerIndex);
    const expression = /file:\/\/\/[^\s<>"')\]]+/gi;
    let match: RegExpExecArray | null;
    let last: RegExpExecArray | null = null;
    while ((match = expression.exec(before)) !== null) last = match;
    if (!last) return '';
    const trailing = before.slice(last.index + last[0].length);
    if (!/^[\s\)\\]*$/.test(trailing)) return '';
    const url = last[0].replace(/[.,;!?]+$/, '');
    if (!/\.pdf(?:[?#].*)?$/i.test(url)) return '';
    try { return convertFileUrlToPath(url); } catch (_) { return ''; }
}

function mergeLegacyJsonIntoMarkdown(body: string, data: PdfAnnotationData): void {
    const match = body.match(/<!--\s*PDFKOMMENTAR_DATA_START\s*([\s\S]*?)\s*PDFKOMMENTAR_DATA_END\s*-->/);
    if (!match) return;
    let legacy: any;
    try { legacy = JSON.parse(match[1]); }
    catch (_) { throw new Error('Eldre kommentar-data kunne ikke leses. Ingen data ble endret.'); }
    if (!legacy || !Array.isArray(legacy.pdfs) || (legacy.version !== 1 && legacy.version !== 2)) throw new Error('Ukjent eldre kommentarformat. Ingen data ble endret.');
    const globalIds = new Set<string>();
    for (const entry of data.pdfs) for (const comment of entry.comments) globalIds.add(comment.id);
    for (const comment of data.unassignedComments || []) globalIds.add(comment.id);
    for (const oldEntry of legacy.pdfs) {
        if (!oldEntry || typeof oldEntry !== 'object') throw new Error('Ugyldig eldre dokumentoppføring. Ingen data ble endret.');
        const documentId = typeof oldEntry.documentId === 'string' && oldEntry.documentId ? oldEntry.documentId : createDocumentId();
        let entry = data.pdfs.find(item => item.documentId === documentId);
        if (!entry) {
            entry = { documentId, filePath: typeof oldEntry.filePath === 'string' ? oldEntry.filePath : '', comments: [] };
            data.pdfs.push(entry);
        } else if (!entry.filePath && typeof oldEntry.filePath === 'string') {
            entry.filePath = oldEntry.filePath;
        }
        for (const oldComment of Array.isArray(oldEntry.comments) ? oldEntry.comments : []) {
            if (!oldComment || typeof oldComment.id !== 'string' || !oldComment.id) throw new Error('Eldre kommentar mangler ID. Ingen data ble endret.');
            if (globalIds.has(oldComment.id)) continue;
            entry.comments.push({
                id: oldComment.id, page: Number(oldComment.page) || 0,
                x: Number(oldComment.x) || 0, y: Number(oldComment.y) || 0,
                width: Number(oldComment.width) || 0, height: Number(oldComment.height) || 0,
                text: String(oldComment.text || ''), type: oldComment.type || 'comment',
                method: oldComment.method || 'pdf', createdAt: Number(oldComment.createdAt) || 0,
            });
            globalIds.add(oldComment.id);
        }
    }
    for (const oldComment of Array.isArray(legacy.unassignedComments) ? legacy.unassignedComments : []) {
        if (!oldComment || typeof oldComment.id !== 'string' || !oldComment.id || globalIds.has(oldComment.id)) continue;
        data.unassignedComments = data.unassignedComments || [];
        data.unassignedComments.push({
            id: oldComment.id, page: Number(oldComment.page) || 0,
            x: Number(oldComment.x) || 0, y: Number(oldComment.y) || 0,
            width: Number(oldComment.width) || 0, height: Number(oldComment.height) || 0,
            text: String(oldComment.text || ''), type: oldComment.type || 'comment',
            createdAt: Number(oldComment.createdAt) || 0,
        });
        globalIds.add(oldComment.id);
    }
    mergeLegacyMarkdownComments(body, data);
}

function parseMarkdownDocumentGroups(body: string): PdfAnnotationData {
    const data = createEmptyAnnotationData();
    const documentExpression = /(?<!\\)<!--\s*PDFd\s+DID=([A-Za-z0-9_-]{1,128})(?:\s+F=([^\s>]+))?\s*-->([\s\S]*?)(?<!\\)<!--\s*\/PDFd\s*-->/g;
    let documentMatch: RegExpExecArray | null;
    const seenDocuments = new Set<string>();
    const seenComments = new Set<string>();
    const groupRanges: Array<[number, number]> = [];

    while ((documentMatch = documentExpression.exec(body)) !== null) {
        const documentId = documentMatch[1];
        if (seenDocuments.has(documentId)) throw new Error('Duplikat DID=' + documentId + '. Notatet ble ikke endret.');
        seenDocuments.add(documentId);
        const filePath = documentMatch[2] ? decodeAttribute(documentMatch[2]) : findImmediatelyPrecedingPdfPath(body, documentMatch.index);
        const entry: PdfAnnotationEntry = { documentId, filePath, comments: [] };
        entry.comments = parseMarkdownComments(documentMatch[3], seenComments);
        data.pdfs.push(entry);
        groupRanges.push([documentMatch.index, documentExpression.lastIndex]);
    }

    const allDocumentStarts = (body.match(/(?<!\\)<!--\s*PDFd\s+DID=/g) || []).length;
    const allDocumentEnds = (body.match(/(?<!\\)<!--\s*\/PDFd\s*-->/g) || []).length;
    if (allDocumentStarts !== data.pdfs.length || allDocumentEnds !== data.pdfs.length) {
        throw new Error('En eller flere PDFd-dokumentblokker er ufullstendige. Ingen data ble endret.');
    }

    const unassignedStarts = (body.match(/(?<!\\)<!--\s*PDFK-UAVKLART\s*-->/g) || []).length;
    const unassignedEnds = (body.match(/(?<!\\)<!--\s*\/PDFK-UAVKLART\s*-->/g) || []).length;
    if (unassignedStarts !== unassignedEnds || unassignedStarts > 1) throw new Error('Uavklart-kommentarblokk er ufullstendig. Notatet ble ikke endret.');
    const unassignedMatch = body.match(/(?<!\\)<!--\s*PDFK-UAVKLART\s*-->([\s\S]*?)(?<!\\)<!--\s*\/PDFK-UAVKLART\s*-->/);
    let unassignedRange: [number, number] | null = null;
    if (unassignedMatch && unassignedMatch.index !== undefined) {
        data.unassignedComments = parseMarkdownComments(unassignedMatch[1], seenComments);
        unassignedRange = [unassignedMatch.index, unassignedMatch.index + unassignedMatch[0].length];
    }

    // Eldre v1 kunne skrive PDFk-blokkene etter /PDFd. Hent dem ut uten å
    // gjette mellom flere dokumenter: ved nøyaktig ett DID er målet entydig;
    // ellers beholdes kommentarene som uavklarte og ingenting slettes.
    let outside = body;
    const ranges = groupRanges.concat(unassignedRange ? [unassignedRange] : []).sort((a, b) => b[0] - a[0]);
    for (const range of ranges) outside = outside.slice(0, range[0]) + outside.slice(range[1]);
    const orphanComments = parseMarkdownComments(outside, seenComments);
    if (orphanComments.length) {
        if (data.pdfs.length === 1) data.pdfs[0].comments.push(...orphanComments);
        else {
            data.unassignedComments = data.unassignedComments || [];
            data.unassignedComments.push(...orphanComments);
        }
    }
    return data;
}

function readAnnotationData(body: string): PdfAnnotationData {
    // PDFK1/PDFD1 er eneste aktive lagringsformat.
    // Lesing er helt skrivebeskyttet: ingen migrering, ID-generering eller reparasjon.
    return parseFlatMarkdownRecords(String(body || '')).data;
}

function updateNoteBodyWithAnnotations(body: string, data: PdfAnnotationData): string {
    // Oppdater kommentarposter på eksplisitt lagring. Alle eldre forekomster av
    // samme DID+ID erstattes av én gjeldende post. Øvrig Markdown beholdes byte-for-byte.
    // Ingen opprydding eller omskriving skjer ved lesing, oppstart eller notatbytte.
    const flat = parseFlatMarkdownRecords(body);
    const previousData = readAnnotationData(body);
    const desiredCommentRecords = new Map<string, string>();
    const documentAdditions: string[] = [];

    const recordKey = (documentId: string, commentId: string) => documentId + '\u0000' + commentId;

    for (const entry of data.pdfs || []) {
        // En PDFD1-post må aldri opprettes uten en kjent fil-/ressursnøkkel.
        // Foreldreløse kommentarposter får beholde DID inntil lenken kan kobles entydig.
        if (entry.filePath) {
            const documentRecord = serializeDocumentRecord(entry);
            if (flat.documentRaw.get(entry.documentId) !== documentRecord) documentAdditions.push(documentRecord);
        }

        const activeIds = new Set((entry.comments || []).map(comment => comment.id));
        for (const comment of entry.comments || []) {
            desiredCommentRecords.set(recordKey(entry.documentId, comment.id),
                serializeCommentRecord(entry.documentId, comment));
        }

        // Sletting er fortsatt eksplisitt: erstatt kommentarens aktive poster med én tombstone.
        const previousEntry = previousData.pdfs.find(item => item.documentId === entry.documentId);
        for (const oldComment of (previousEntry && previousEntry.comments) || []) {
            if (activeIds.has(oldComment.id)) continue;
            desiredCommentRecords.set(recordKey(entry.documentId, oldComment.id),
                serializeCommentRecord(entry.documentId, oldComment, true));
        }
    }

    // Behandle linjene uten å normalisere linjeskift eller endre annet Markdown-innhold.
    // Første forekomst av hver kommentar-ID erstattes; eventuelle eldre kopier fjernes.
    const seenDesired = new Set<string>();
    const parts = String(body || '').split(/(\r\n|\n|\r)/);
    const output: string[] = [];
    for (let i = 0; i < parts.length; i += 2) {
        const line = parts[i];
        const lineEnding = parts[i + 1] || '';
        const match = line.match(/^<!--PDFK1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|/);
        if (match) {
            const key = recordKey(match[1], match[2]);
            const desired = desiredCommentRecords.get(key);
            if (desired !== undefined) {
                if (seenDesired.has(key)) continue;
                seenDesired.add(key);
                output.push(desired, lineEnding);
                // Fjern eventuell gammel hjelpe-lenke fra tidligere bildeversjoner.
                const oldImage = line.match(/\|IMG=:\/([0-9a-f]{32})/i);
                const followingImage = parts[i + 2] || '';
                if (oldImage && followingImage === '![pdfkommentar-resource](:/' + oldImage[1].toLowerCase() + ')') i += 2;
                continue;
            }
        }
        output.push(line, lineEnding);
    }

    const additions: string[] = documentAdditions;
    for (const [key, record] of desiredCommentRecords) {
        if (!seenDesired.has(key)) additions.push(record);
    }
    if (!additions.length) {
        const updated = output.join('');
        return updated === body ? body : updated;
    }

    let updated = output.join('');
    const separator = updated.length === 0 || /(?:\r\n|\n|\r)$/.test(updated) ? '' : '\n';
    updated += separator + additions.join('\n') + '\n';
    return updated;
}

interface MarkdownLinePart {
    text: string;
    ending: string;
    index: number;
}

interface MarkdownPdfLinkLocation {
    key: string;
    lineIndex: number;
    order: number;
}

function normalizePdfStorageKey(value: string): string {
    const source = String(value || '').trim();
    const resource = source.match(/^(?:joplin-resource:|:\/)([0-9a-f]{32})$/i);
    if (resource) return 'resource:' + resource[1].toLowerCase();
    if (/^file:\/\//i.test(source)) {
        try {
            return 'file:' + normalizeFilePath(convertFileUrlToPath(source));
        } catch (_) {
            return 'file-url:' + source.toLowerCase();
        }
    }
    return 'file:' + normalizeFilePath(source);
}

function findMarkdownPdfLinkLocations(lines: MarkdownLinePart[]): Map<string, MarkdownPdfLinkLocation> {
    const found = new Map<string, MarkdownPdfLinkLocation>();
    const add = (target: string, label: string, lineIndex: number, column: number) => {
        const cleanTarget = String(target || '').replace(/[.,;!?]+$/, '');
        if (!/\.pdf$/i.test(label || '') && !/\.pdf(?:[?#].*)?$/i.test(cleanTarget)) return;
        let key = '';
        const resource = cleanTarget.match(/^:\/([0-9a-f]{32})$/i);
        if (resource) key = 'resource:' + resource[1].toLowerCase();
        else if (/^file:\/\//i.test(cleanTarget)) key = normalizePdfStorageKey(cleanTarget);
        if (!key) return;
        const previous = found.get(key);
        if (!previous || lineIndex < previous.lineIndex ||
            (lineIndex === previous.lineIndex && column < previous.order)) {
            found.set(key, { key, lineIndex, order: column });
        }
    };

    for (const line of lines) {
        // Poster som er lagret i HTML-kommentarer skal aldri tolkes som PDF-lenker.
        if (line.text.startsWith('<!--PDFD1|') || line.text.startsWith('<!--PDFK1|') || line.text.startsWith('<!--PDFG1|') || line.text.startsWith('<!--PDFL1|') || line.text.startsWith('<!--PDFX1|')) continue;

        const markdownLink = /\[([^\]]+)\]\s*\\?\(\s*(file:\/\/\/[^\s)]+|:\/[0-9a-f]{32})\s*\\?\)/gi;
        let match: RegExpExecArray | null;
        while ((match = markdownLink.exec(line.text)) !== null) {
            add(match[2], match[1].trim(), line.index, match.index);
        }

        const rawFiles = /file:\/\/\/[^\s<>"')\]]+/gi;
        while ((match = rawFiles.exec(line.text)) !== null) {
            add(match[0], getFileName(match[0]), line.index, match.index);
        }
    }

    return found;
}

function sortMarkdownCommentRecords(body: string): {
    body: string;
    changed: boolean;
    documents: number;
    comments: number;
} {
    // Valider alle aktive flat records først. Ved ugyldig eller ukjent record
    // avbrytes sorteringen før notatet kan endres.
    const parsed = parseFlatMarkdownRecords(body);
    const parts = String(body || '').split(/(\r\n|\n|\r)/);
    const lines: MarkdownLinePart[] = [];
    for (let i = 0, lineIndex = 0; i < parts.length; i += 2, lineIndex++) {
        lines.push({ text: parts[i], ending: parts[i + 1] || '', index: lineIndex });
    }

    const documentLines = new Map<string, MarkdownLinePart[]>();
    const areaLinkLines = new Map<string, Array<{ line: MarkdownLinePart; page: number; y: number; x: number }>>();
    const diagramLines = new Map<string, MarkdownLinePart[]>();
    const commentLines = new Map<string, Map<string, {
        lines: MarkdownLinePart[];
        page: number;
        y: number;
        x: number;
        firstIndex: number;
    }>>();

    const documentPattern = /^<!--PDFD1\|DID=([A-Za-z0-9_-]{1,128})\|F=([A-Za-z0-9+/=]*)-->$/;
    const commentPattern = /^<!--PDFK1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|P=(\d+)\|T=(C|ET|MF)\|G=(-?[\d.eE+]+),(-?[\d.eE+]+),(-?[\d.eE+]+),(-?[\d.eE+]+)\|M=(pdf|ocr)\|A=(\d+)\|X=(0|1)\|DATA=([A-Za-z0-9+/=]*)(?:\|IMG=:\/([0-9a-f]{32}))?(?:\|TEXT=[^\r\n]*)?-->$/;

    for (const line of lines) {
        let match = line.text.match(documentPattern);
        if (match) {
            if (!documentLines.has(match[1])) documentLines.set(match[1], []);
            documentLines.get(match[1])!.push(line);
            continue;
        }

        const diagramMatch = line.text.match(/^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/);
        if (diagramMatch) {
            if (!diagramLines.has(diagramMatch[1])) diagramLines.set(diagramMatch[1], []);
            diagramLines.get(diagramMatch[1])!.push(line);
            continue;
        }

        const areaLinkMatch = line.text.match(/^<!--PDFL1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|SP=(\d+)\|SG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)\|TP=(\d+)\|TG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)-->$/);
        const crossLinkMatch = line.text.match(/^<!--PDFX1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|TN=([A-Za-z0-9+/=]*)\|TD=([A-Za-z0-9_-]{1,128})\|F=([A-Za-z0-9+/=]*)\|SP=(\d+)\|SG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)\|TP=(\d+)\|TG=([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+),([-+\d.eE]+)-->$/);
        if (crossLinkMatch) {
            const did = crossLinkMatch[1];
            if (!areaLinkLines.has(did)) areaLinkLines.set(did, []);
            areaLinkLines.get(did)!.push({ line, page:Number(crossLinkMatch[6]), y:Number(crossLinkMatch[8]), x:Number(crossLinkMatch[7]) });
            continue;
        }
        if (areaLinkMatch) {
            const did=areaLinkMatch[1];
            if(!areaLinkLines.has(did)) areaLinkLines.set(did,[]);
            areaLinkLines.get(did)!.push({line,page:Number(areaLinkMatch[3]),y:Number(areaLinkMatch[5]),x:Number(areaLinkMatch[4])});
            continue;
        }

        match = line.text.match(commentPattern);
        if (match) {
            const did = match[1];
            const id = match[2];
            if (!commentLines.has(did)) commentLines.set(did, new Map());
            const byId = commentLines.get(did)!;
            let group = byId.get(id);
            if (!group) {
                group = {
                    lines: [], page: Number(match[3]), y: Number(match[6]),
                    x: Number(match[5]), firstIndex: line.index,
                };
                byId.set(id, group);
            }
            group.lines.push(line);
            // Siste record for samme ID er autoritativ i parseren. Bruk derfor
            // metadata fra siste record til sorteringsposisjonen, uten å endre record-innholdet.
            group.page = Number(match[3]);
            group.y = Number(match[6]);
            group.x = Number(match[5]);
            continue;
        }
    }

    const linkLocations = findMarkdownPdfLinkLocations(lines);

    // Vanlig Markdown rett under en kommentar tilhører kommentaren som en del
    // av samme blokk. Finn strukturelle grenser (PDF-lenker og metadata-poster)
    // før vi bygger blokkene, slik at lenker og andre kommentarer aldri slukes.
    const structuralLineIndices = new Set<number>();
    for (const records of documentLines.values()) {
        for (const record of records) structuralLineIndices.add(record.index);
    }
    for (const records of diagramLines.values()) for (const record of records) structuralLineIndices.add(record.index);
    for (const byId of commentLines.values()) {
        for (const group of byId.values()) {
            for (const record of group.lines) structuralLineIndices.add(record.index);
        }
    }
    for (const records of areaLinkLines.values()) for (const record of records) structuralLineIndices.add(record.line.index);
    for (const link of linkLocations.values()) structuralLineIndices.add(link.lineIndex);
    const structuralBoundaries = Array.from(structuralLineIndices).sort((a, b) => a - b);

    // Utvid hver kommentar med alt ordinært Markdown-innhold etter siste
    // registreringslinje og frem til neste kommentar, dokumentpost eller PDF-lenke.
    // Linjene flyttes ordrett; ingen Markdown, bilder eller HTML blir parset/serialisert.
    for (const byId of commentLines.values()) {
        for (const group of byId.values()) {
            const lastRecordIndex = group.lines.reduce(
                (last, record) => Math.max(last, record.index), -1
            );
            if (lastRecordIndex < 0) continue;
            const nextBoundary = structuralBoundaries.find(index => index > lastRecordIndex);
            const endIndex = nextBoundary === undefined ? lines.length : nextBoundary;
            for (let index = lastRecordIndex + 1; index < endIndex; index++) {
                group.lines.push(lines[index]);
            }
            group.lines.sort((a, b) => a.index - b.index);
        }
    }

    const movableGroups: Array<{
        did: string;
        lineIndex: number;
        linkOrder: number;
        documentRecords: MarkdownLinePart[];
        commentRecords: MarkdownLinePart[];
        diagramRecords: MarkdownLinePart[];
        commentCount: number;
    }> = [];

    for (const entry of parsed.data.pdfs) {
        if (!entry.filePath) continue;
        const link = linkLocations.get(normalizePdfStorageKey(entry.filePath));
        if (!link) continue;

        const docRecords = documentLines.get(entry.documentId) || [];
        const byId = commentLines.get(entry.documentId);
        const sortedCommentGroups = byId
            ? Array.from(byId.values()).sort((a, b) =>
                a.page - b.page || a.y - b.y || a.x - b.x || a.firstIndex - b.firstIndex
            )
            : [];
        const orderedCommentRecords: MarkdownLinePart[] = [];
        const sortableBlocks: Array<{page:number;y:number;x:number;index:number;lines:MarkdownLinePart[]}> = [];
        for (const group of sortedCommentGroups) sortableBlocks.push({page:group.page,y:group.y,x:group.x,index:group.firstIndex,lines:group.lines});
        const sortedAreaLinks=(areaLinkLines.get(entry.documentId)||[]);
        for(const link of sortedAreaLinks) sortableBlocks.push({page:link.page,y:link.y,x:link.x,index:link.line.index,lines:[link.line]});

        // Diagrammer inngår i samme side-/posisjonssortering som kommentarer.
        // Posisjonen leses fra diagrammets PDF-område, ikke fra Markdown-linjerekkefølgen.
        const diagramRecords = diagramLines.get(entry.documentId) || [];
        for (const record of diagramRecords) {
            const match = record.text.match(/^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/);
            if (!match || match[1] !== entry.documentId) continue;
            try {
                const diagram = JSON.parse(Buffer.from(match[3], 'base64').toString('utf8'));
                const area = diagram && diagram.pdfArea;
                if (!area || !Number.isInteger(area.page) || area.page < 1 ||
                    ![area.x, area.y].every((value: any) => Number.isFinite(Number(value)))) continue;
                sortableBlocks.push({
                    page: Number(area.page), y: Number(area.y), x: Number(area.x),
                    index: record.index, lines: [record],
                });
            } catch (_) { /* Ugyldige diagramposter beholdes på sin opprinnelige plass. */ }
        }

        sortableBlocks.sort((a,b)=>a.page-b.page||a.y-b.y||a.x-b.x||a.index-b.index);
        for(const block of sortableBlocks) orderedCommentRecords.push(...block.lines);

        if (!docRecords.length && !orderedCommentRecords.length) continue;
        movableGroups.push({
            did: entry.documentId,
            lineIndex: link.lineIndex,
            linkOrder: link.order,
            documentRecords: docRecords,
            commentRecords: orderedCommentRecords,
            diagramRecords: [],
            commentCount: sortedCommentGroups.length,
        });
    }

    if (!movableGroups.length) {
        return { body, changed: false, documents: 0, comments: 0 };
    }

    movableGroups.sort((a, b) => a.lineIndex - b.lineIndex || a.linkOrder - b.linkOrder);

    const movedLineIndices = new Set<number>();
    const insertions = new Map<number, MarkdownLinePart[]>();
    let commentCount = 0;

    for (const group of movableGroups) {
        const records = group.documentRecords.concat(group.commentRecords, group.diagramRecords);
        if (!records.length) continue;
        for (const record of records) movedLineIndices.add(record.index);
        if (!insertions.has(group.lineIndex)) insertions.set(group.lineIndex, []);
        insertions.get(group.lineIndex)!.push(...records);
        commentCount += group.commentCount;
    }

    const newline = body.indexOf('\r\n') >= 0 ? '\r\n' : body.indexOf('\r') >= 0 ? '\r' : '\n';
    const output: string[] = [];

    for (const line of lines) {
        if (!movedLineIndices.has(line.index)) {
            output.push(line.text + line.ending);
        }

        const additions = insertions.get(line.index);
        if (additions && additions.length) {
            // Sørg for at recordene får egne linjer uten å endre selve PDF-lenken.
            if (line.ending === '' && !movedLineIndices.has(line.index)) output.push(newline);
            for (const record of additions) {
                output.push(record.text + (record.ending || newline));
            }
        }
    }

    const updated = output.join('');
    return {
        body: updated,
        changed: updated !== body,
        documents: movableGroups.length,
        comments: commentCount,
    };
}

function findPdfEntry(
    data: PdfAnnotationData,
    filePath: string
): PdfAnnotationEntry | undefined {
    const normalized = normalizeFilePath(filePath);
    return data.pdfs.find(entry =>
        normalizeFilePath(entry.filePath) === normalized
    );
}

function findPdfEntryByDocumentId(
    data: PdfAnnotationData,
    documentId: string
): PdfAnnotationEntry | undefined {
    return data.pdfs.find(entry => entry.documentId === documentId);
}

function findLinkedPdfByStoredPath<T extends { path: string; storageKey?: string }>(
    files: T[],
    storedPath: string
): T | undefined {
    const normalized = normalizeFilePath(storedPath);
    return files.find(file => normalizeFilePath(file.storageKey || file.path) === normalized);
}

function getAnnotationsForDocument(
    data: PdfAnnotationData,
    documentId: string
): PdfAnnotation[] {
    const entry = findPdfEntryByDocumentId(data, documentId);
    return entry && Array.isArray(entry.comments)
        ? entry.comments.filter(comment => typeof comment.text === 'string' && comment.text.trim().length > 0)
        : [];
}

function validateAnnotations(value: any): PdfAnnotation[] {
    if (!Array.isArray(value)) {
        throw new Error('Ugyldig kommentarliste.');
    }

    const result: PdfAnnotation[] = [];

    for (const item of value) {
        if (
            !item ||
            !Number.isInteger(Number(item.page)) ||
            Number(item.page) < 1 ||
            typeof item.text !== 'string' ||
            !item.text.trim()
        ) {
            continue;
        }

        const x = Number(item.x);
        const y = Number(item.y);
        const width = Number(item.width);
        const height = Number(item.height);

        if (
            !Number.isFinite(x) ||
            !Number.isFinite(y) ||
            !Number.isFinite(width) ||
            !Number.isFinite(height) ||
            x < 0 ||
            y < 0 ||
            width <= 0 ||
            height <= 0 ||
            x + width > 1.001 ||
            y + height > 1.001
        ) {
            continue;
        }

        const type =
            item.type === 'math-formula'
                ? 'math-formula'
                : item.type === 'extracted-text'
                    ? 'extracted-text'
                    : 'comment';

        const method =
            type === 'extracted-text'
                ? (
                    item.method === 'ocr'
                        ? 'ocr'
                        : 'pdf'
                )
                : undefined;

        result.push({
            id: String(item.id || ''),
            page: Number(item.page),
            x,
            y,
            width,
            height,
            text: item.text.trim(),
            type,
            ...(method ? { method } : {}),
            createdAt: Number(item.createdAt) || Date.now(),
        });
    }

    return result;
}

// -------------------------------------------------------------
// Hent PDF-filer fra valgt notat
// -------------------------------------------------------------


async function getSelectedNotePdfFiles(fs: any, requestedNoteId?: string) {
    const selectedNote = await joplin.workspace.selectedNote();
    // Et eksplisitt noteId tilhører forespørselen som startet lastingen.
    // Ikke erstatt det med notatet som tilfeldigvis er valgt når await fullføres.
    const noteId = requestedNoteId || (selectedNote && selectedNote.id ? selectedNote.id : null);
    if (!noteId) throw new Error('Ingen notater er valgt.');

    const note = await joplin.data.get(
        ['notes', noteId],
        { fields: ['id', 'title', 'body'] }
    );
    const body = typeof note.body === 'string' ? note.body : '';
    const cached = pdfListCache.get(noteId);
    if (cached && cached.body === body) {
        return cached.result;
    }
    const data = readAnnotationData(body);
    const links = findPdfLinks(body);

    type ResolvedPdf = {
        path: string;
        storageKey: string;
        name: string;
        documentId: string;
        exists: boolean;
        sizeMB: string;
        matchedEntry?: PdfAnnotationEntry;
    };

    // Behandle lenkene parallelt. Tidligere ble hver Joplin-ressurs og filstatus
    // hentet sekvensielt, noe som gjorde PDF-dropdown treg ved mange lenker.
    const resolved: ResolvedPdf[] = await Promise.all(links.map(async (link): Promise<ResolvedPdf | null> => {
        try {
            let storageKey = '';
            let filePath = '';
            let name = link.label;
            if (link.kind === 'file') {
                filePath = convertFileUrlToPath(link.value);
                storageKey = filePath;
                name = getFileName(filePath);
            } else {
                const resourceId = link.value;
                const resource = await joplin.data.get(
                    ['resources', resourceId],
                    { fields: ['id', 'title', 'mime', 'filename', 'file_extension'] }
                );
                const resourceName = String(resource.filename || resource.title || link.label || '');
                const isPdf = String(resource.mime || '').toLowerCase() === 'application/pdf' ||
                    String(resource.file_extension || '').toLowerCase() === 'pdf' ||
                    /\.pdf$/i.test(resourceName) || /\.pdf$/i.test(link.label);
                if (!isPdf) return null;
                filePath = await joplin.data.resourcePath(resourceId);
                storageKey = 'joplin-resource:' + resourceId;
                name = resourceName || link.label || ('PDF ' + resourceId);
            }

            const matchedEntry = findPdfEntry(data, storageKey);
            let exists = false;
            let sizeMB = '';
            try {
                exists = await fs.pathExists(filePath);
                if (exists) {
                    const stat = await fs.stat(filePath);
                    sizeMB = (stat.size / 1024 / 1024).toFixed(2);
                }
            } catch (_) {
                exists = false;
            }
            return {
                path: filePath, storageKey, name,
                documentId: matchedEntry ? matchedEntry.documentId : '',
                exists, sizeMB, matchedEntry,
            };
        } catch (error) {
            console.warn('PDFKommentar: Kunne ikke lese PDF-lenke:', link, error);
            const storageKey = link.kind === 'resource'
                ? 'joplin-resource:' + link.value
                : link.value;
            return {
                path: link.value, storageKey,
                name: link.label || link.value,
                documentId: '', exists: false, sizeMB: '',
            };
        }
    })).then(items => items.filter((item): item is ResolvedPdf => item !== null));

    // Eldre lagringer kan ha PDFK1-poster uten en tilhørende PDFD1-filnøkkel.
    // Koble bare når det finnes nøyaktig én foreldreløs kommentarsamling og
    // nøyaktig én PDF-lenke uten dokument-ID. Ved flere muligheter gjetter vi ikke.
    const orphanEntries = data.pdfs.filter(entry =>
        !entry.filePath && Array.isArray(entry.comments) && entry.comments.length > 0
    );
    const unmatchedPdfs = resolved.filter(file => !file.documentId);
    if (orphanEntries.length === 1 && unmatchedPdfs.length === 1) {
        const orphan = orphanEntries[0];
        const target = unmatchedPdfs[0];
        target.documentId = orphan.documentId;
        target.matchedEntry = orphan;
        // Bare minneverdien fylles her. Permanent PDFD1 med filnøkkel skrives
        // først ved neste eksplisitte lagring av kommentar på dette dokumentet.
        orphan.filePath = target.storageKey;
    }

    for (const file of resolved) {
        if (!file.documentId) file.documentId = stableDocumentId(file.storageKey);
    }

    const result = {
        noteId: note.id || noteId,
        noteTitle: note.title || (selectedNote && selectedNote.title) || 'Uten tittel',
        files: resolved.map(file => ({
            path: file.path,
            storageKey: file.storageKey,
            name: file.name,
            documentId: file.documentId,
            exists: file.exists,
            sizeMB: file.sizeMB,
        })),
    };
    pdfListCache.set(noteId, { body, result });
    return result;
}

// -------------------------------------------------------------
// Lettvektsliste for Slett PDF
// -------------------------------------------------------------

async function getPdfLinksForDeletion(requestedNoteId: string) {
    const note = await joplin.data.get(
        ['notes', requestedNoteId],
        { fields: ['id', 'title', 'body'] }
    );
    const body = typeof note.body === 'string' ? note.body : '';
    const data = readAnnotationData(body);
    const links = findPdfLinks(body);

    // Ikke kall resourcePath(), fs.pathExists() eller fs.stat() her.
    // Dialogen trenger bare navn og nøkkel; filsystemkontroll utføres først
    // dersom brukeren faktisk bekrefter slettingen. Dette hindrer at åpning
    // og avbryting av dialogen forsinker PDF-dropdownen.
    const files = await Promise.all(links.map(async link => {
        let storageKey = '';
        let filePath = '';
        let name = link.label || 'PDF';
        if (link.kind === 'resource') {
            storageKey = 'joplin-resource:' + link.value;
            try {
                const resource = await joplin.data.get(
                    ['resources', link.value],
                    { fields: ['id', 'title', 'mime', 'filename', 'file_extension'] }
                );
                const resourceName = String(resource.filename || resource.title || name);
                const isPdf = String(resource.mime || '').toLowerCase() === 'application/pdf' ||
                    String(resource.file_extension || '').toLowerCase() === 'pdf' ||
                    /\.pdf$/i.test(resourceName) || /\.pdf$/i.test(name);
                if (!isPdf) return null;
                name = resourceName;
            } catch (_) {
                // Behold lenken i listen selv om ressursmetadata ikke kan leses.
            }
        } else {
            filePath = convertFileUrlToPath(link.value);
            storageKey = filePath;
            name = getFileName(filePath) || name;
        }
        const entry = findPdfEntry(data, storageKey);
        return {
            path: filePath,
            storageKey,
            name,
            documentId: entry ? entry.documentId : stableDocumentId(storageKey),
            exists: null,
            sizeMB: '',
        };
    }));

    return {
        noteId: note.id || requestedNoteId,
        files: files.filter((file): file is NonNullable<typeof file> => !!file),
    };
}

// -------------------------------------------------------------
// HTML for PDF-panelet
// -------------------------------------------------------------






function createPanelHtml(katexCss: string, locale: string): string {
    return `<!DOCTYPE html>
<html lang="${String(locale || 'en').replace(/_/g, '-')}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">

<style>
    ${katexCss}

    * {
        box-sizing: border-box;
    }

    :root {
        --panel-background: var(--joplin-background-color, #f5f5f5);
        --panel-text: var(--joplin-color, #222);
        --panel-border: var(--joplin-divider-color, #ccc);
        --panel-input-background: var(--joplin-background-color, #fff);
        --panel-input-border: var(--joplin-divider-color, #aaa);
        --pdf-surroundings: #777;

        /* Myk nattmoduspalett */
        --night-background: #3A3D43;
        --night-background-light: #454850;
        --night-background-dark: #303238;
        --night-input-background: #3D4046;
        --night-text: #C5C7CC;
        --night-text-muted: #B5B8BE;
        --night-border: #50535A;
        --night-input-border: #5A5E66;
        --night-accent: #555A63;
    }

    html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        min-height: 0;
        overflow: hidden;
        font-family: sans-serif;
        background: var(--panel-background);
        color: var(--panel-text);
    }

    #app {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
        min-height: 0;
        min-width: 0;
        flex: 1 1 0;
        align-self: stretch;
        overflow: hidden;
        box-sizing: border-box;
        background: var(--panel-background);
        color: var(--panel-text);
    }

    #toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        padding: 8px;
        border-bottom: 1px solid var(--panel-border);
        background: var(--panel-background);
        color: var(--panel-text);
        flex: 0 0 auto;
    }

    button, select {
        min-height: 30px;
        padding: 4px 9px;
        border: 1px solid var(--panel-input-border);
        border-radius: 4px;
        background: var(--panel-input-background);
        color: var(--panel-text);
        cursor: pointer;
        font-family: inherit;
        font-size: inherit;
    }

    button:hover:not(:disabled) {
        background-color: rgba(167, 155, 123, 0.25);
        filter: none;
    }

    button:focus-visible,
    select:focus-visible,
    .nightModeButton:focus-visible {
        outline: 2px solid #829fbd;
        outline-offset: 2px;
    }

    button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    button.active {
        background: #e9dfc5;
        color: #222;
        border-color: #b69a5e;
    }


    /* Funksjonsfarger – samsvarer med markdownPlugin.css */
    #toolbar #addComment {
        background: rgba(210, 177, 94, 0.23);
        border-color: #b69a5e;
        color: var(--panel-text);
    }

    #toolbar #addComment:hover:not(:disabled),
    #toolbar #addComment.active {
        background: rgba(167, 155, 123, 0.25);
        border-color: #a9894d;
    }

    #toolbar #getPdfText,
    #toolbar #ocrLanguageButton {
        background: rgba(116, 169, 129, 0.21);
        border-color: #82a98a;
        color: var(--panel-text);
    }

    #toolbar #getPdfText:hover:not(:disabled),
    #toolbar #ocrLanguageButton:hover:not(:disabled) {
        background: rgba(167, 155, 123, 0.25);
    }

    #toolbar #pasteFormula {
        background: rgba(117, 153, 194, 0.22);
        border-color: #829fbd;
        color: var(--panel-text);
    }

    #toolbar #pasteFormula:hover:not(:disabled),
    #toolbar #pasteFormula.active {
        background: rgba(167, 155, 123, 0.25);
        border-color: #6f8eaf;
    }

    #toolbar #diagramButton { background: rgba(177, 153, 211, 0.23); border-color: #a995c8; color: var(--panel-text); }
    #toolbar #diagramButton:hover:not(:disabled) { background: rgba(167, 155, 123, 0.25); border-color: #8e78ae; }

    /* Samlede kontrollrammer i verktøylinjen */
    .toolbarControlGroup {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex: 0 0 auto;
        padding: 2px;
        border: 1px solid var(--panel-input-border);
        border-radius: 5px;
        background: var(--panel-input-background);
    }

    .toolbarControlGroup > button {
        border-color: transparent;
        background: transparent;
        box-shadow: none;
    }

    .toolbarControlGroup > button:hover:not(:disabled) {
        background: rgba(167, 155, 123, 0.25);
    }

    #pageNavigationGroup #pageInfo,
    #zoomControlGroup #zoomInfo {
        padding: 0 4px;
        white-space: nowrap;
    }

    #ocrControlGroup {
        border-color: #82a98a;
        background: rgba(139, 177, 147, 0.08);
    }

    #ocrControlGroup > #getPdfText,
    #ocrControlGroup #ocrLanguageButton {
        border-color: transparent;
        background: transparent;
    }

    #zoomControlGroup #fitWidth {
        padding-left: 7px;
        padding-right: 7px;
    }

    #toolbar #createPdfLink {
        background: rgba(120, 130, 145, 0.18);
        border-color: #8a9098;
        color: var(--panel-text);
    }

    #toolbar #createPdfLink:hover:not(:disabled) {
        background: rgba(167, 155, 123, 0.25);
    }

    #toolbar #createPdfLink.active {
        background: rgba(120, 130, 145, 0.36);
        border-color: #737b85;
    }

    #pdfSelect {
        flex: 1;
        min-width: 120px;
    }

    #ocrLanguageControl {
        position: relative;
        flex: 0 0 auto;
    }

    #ocrLanguageMenu {
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        z-index: 10000;
        display: flex;
        flex-direction: column;
        min-width: 220px;
        max-height: 320px;
        overflow-y: auto;
        padding: 4px;
        border: 1px solid var(--panel-input-border);
        border-radius: 5px;
        background: var(--panel-input-background);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22);
    }

    #ocrLanguageMenu.hidden {
        display: none;
    }

    #ocrLanguageMenu button {
        width: 100%;
        text-align: left;
        border: 0;
        border-radius: 3px;
        background: transparent;
    }

    #ocrLanguageMenu button.selected {
        background: rgba(116, 169, 129, 0.21);
        border-color: #82a98a;
        font-weight: 600;
    }

    #pageInfo {
        min-width: 70px;
        text-align: center;
        font-size: 12px;
    }

    #zoomInfo {
        min-width: 45px;
        text-align: center;
        font-size: 12px;
    }

    #status {
        padding: 3px 5px;
        font-size: 10.5px;
        line-height: 1.2;
        border-bottom: 1px solid var(--panel-border);
        overflow-wrap: anywhere;
        flex: 0 0 auto;
        background: var(--panel-background);
        color: var(--panel-text);
    }

    #commentEditor {
        display: flex;
        gap: 6px;
        align-items: stretch;
        padding: 8px;
        border-bottom: 1px solid var(--panel-border);
        background: var(--panel-background);
        color: var(--panel-text);
        flex: 0 0 auto;
    }

    #textExtractionPanel {
        padding: 8px;
        border-bottom: 1px solid var(--panel-border);
        background: var(--panel-background);
        color: var(--panel-text);
        flex: 0 0 auto;
    }

    #extractedPdfText {
        display: block;
        width: 100%;
        min-height: 70px;
        max-height: 180px;
        resize: vertical;
        padding: 7px;
        font-family: inherit;
        font-size: 13px;
        border: 1px solid var(--panel-input-border);
        border-radius: 4px;
        background: var(--panel-input-background);
        color: var(--panel-text);
    }

    #commentText {
        flex: 1;
        min-width: 0;
        min-height: 55px;
        resize: vertical;
        padding: 7px;
        font-family: inherit;
        font-size: 13px;
        border: 1px solid var(--panel-input-border);
        border-radius: 4px;
        background: var(--panel-input-background);
        color: var(--panel-text);
    }

    #editorButtons {
        display: flex;
        flex-direction: column;
        gap: 5px;
        flex: 0 0 auto;
        min-width: 88px;
    }

    #editorButtons button {
        white-space: normal;
    }


    #viewerContainer {
        display: block;
        position: relative;
        flex: 1 1 0;
        height: 1px;
        min-height: 0;
        min-width: 0;
        width: 100%;
        overflow: auto;
        padding: 12px;
        text-align: center;
        background: var(--pdf-surroundings);
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
    }

    #pagesContainer {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16px;
        width: max-content;
        min-width: 100%;
        margin: 0 auto;
    }

    .pageWrapper {
        position: relative;
        display: block;
        flex: none;
        line-height: 0;
        background: white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.35);
    }

    .pdfCanvas {
        display: block;
        background: white;
    }

    /* Nattmodusknapp */

    #nightModeToggle {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
        pointer-events: none;
    }

    .nightModeButton {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        min-width: 30px;
        min-height: 30px;
        padding: 3px;
        border: 1px solid var(--panel-input-border);
        border-radius: 4px;
        background: var(--panel-input-background);
        color: var(--panel-text);
        cursor: pointer;
        white-space: nowrap;
        user-select: none;
        font-family: inherit;
        font-size: 17px;
        line-height: 1;
    }

    .nightModeButton:hover {
        background: rgba(167, 155, 123, 0.25);
        filter: none;
    }

    .nightModeButton .dayModeText {
        display: none;
    }

    #pdfSearchButton {
        width: 30px;
        min-width: 30px;
        padding: 3px;
        font-size: 17px;
        line-height: 1;
        color: var(--panel-text);
    }

    #pdfSearchButton svg {
        display: block;
        width: 17px;
        height: 17px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    #pdfSearchPanel {
        position: absolute;
        top: 52px;
        right: 8px;
        z-index: 12000;
        display: flex;
        align-items: center;
        gap: 5px;
        width: min(330px, calc(100% - 16px));
        padding: 8px;
        border: 1px solid var(--panel-border);
        border-radius: 6px;
        background: var(--panel-background);
        color: var(--panel-text);
        box-shadow: 0 4px 16px rgba(0,0,0,0.24);
    }

    #pdfSearchPanel.hidden {
        display: none;
    }

    #pdfSearchInput {
        flex: 1 1 auto;
        min-width: 0;
        width: 100px;
    }

    #pdfSearchCount {
        min-width: 48px;
        text-align: center;
        white-space: nowrap;
        font-size: 12px;
    }

    #pdfSearchClose {
        min-width: 28px;
        width: 28px;
        padding: 2px;
        font-size: 18px;
    }

    .pdfSearchHighlight {
        position: absolute;
        z-index: 4;
        pointer-events: none;
        background: rgba(210, 190, 135, 0.24);
        outline: 2px solid rgba(174, 145, 78, 0.65);
        border-radius: 2px;
    }

    /* Aktiv nattmodusknapp */

    #nightModeToggle:checked ~ #toolbar .nightModeButton {
        background: var(--night-accent);
        color: var(--night-text);
        border-color: #707580;
    }

    #nightModeToggle:checked ~ #toolbar .nightModeButton .nightModeText {
        display: none;
    }

    #nightModeToggle:checked ~ #toolbar .nightModeButton .dayModeText {
        display: inline;
    }

    /* OCR-gruppen skal beholde samme grønne ramme og svake bakgrunn
       som i lysmodus. */
    #nightModeToggle:checked ~ #toolbar #ocrControlGroup {
        border-color: #82a98a;
        background: rgba(139, 177, 147, 0.08);
    }

    #nightModeToggle:checked ~ #toolbar #zoomControlGroup,
    #nightModeToggle:checked ~ #toolbar #pageNavigationGroup {
        background: var(--panel-input-background);
        border-color: var(--panel-input-border);
    }

    #nightModeToggle:checked ~ #toolbar #zoomControlGroup > button,
    #nightModeToggle:checked ~ #toolbar #pageNavigationGroup > button {
        background: transparent;
        border-color: transparent;
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar #createPdfLink {
        background: rgba(120, 130, 145, 0.18);
        border-color: #8a9098;
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar #createPdfLink:hover:not(:disabled) {
        background: rgba(167, 155, 123, 0.25);
    }

    #nightModeToggle:checked ~ #toolbar #createPdfLink.active {
        background: rgba(120, 130, 145, 0.36);
        border-color: #737b85;
    }

    /* Myk nattmodus – verktøylinje og paneler */

    #nightModeToggle:checked ~ #toolbar,
    #nightModeToggle:checked ~ #pdfSearchPanel,
    #nightModeToggle:checked ~ #status,
    #nightModeToggle:checked ~ #commentEditor,
    #nightModeToggle:checked ~ #textExtractionPanel {
        background: var(--night-background);
        color: var(--night-text);
        border-color: var(--night-border);
    }

    /* Nattmodus – knapper og nedtrekksliste */

    /* Nattmodus endrer panelbakgrunnen, men verktøylinjens knapper
       beholder samme farger og utforming som i lysmodus. */
    #nightModeToggle:checked ~ #toolbar button,
    #nightModeToggle:checked ~ #toolbar select {
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar button:hover:not(:disabled) {
        filter: none;
    }

    /* Knapper inne i grupper skal fortsatt være uten egne rammer. */
    #nightModeToggle:checked ~ #toolbar .toolbarControlGroup > button {
        background: transparent;
        border-color: transparent;
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar .toolbarControlGroup > button:hover:not(:disabled) {
        background: rgba(167, 155, 123, 0.25);
    }

    #nightModeToggle:checked ~ #toolbar button:disabled {
        opacity: 0.4;
    }

    /* Slett-knappen skal beholde rød funksjonsfarge også i nattmodus.
       Høyere spesifisitet hindrer den generelle nattmodusregelen i å gjøre den grå. */
    #nightModeToggle:checked ~ #toolbar #deleteComment:not(:disabled) {
        background: #b52d2d;
        border-color: #8d2020;
        color: #ffffff;
        opacity: 1;
    }

    #nightModeToggle:checked ~ #toolbar #deleteComment:not(:disabled):hover {
        background: #922323;
        border-color: #741b1b;
        color: #ffffff;
    }

    /* Behold funksjonsfargene også i nattmodus */
    #nightModeToggle:checked ~ #toolbar #addComment {
        background: rgba(210, 177, 94, 0.23);
        border-color: #b69a5e;
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar #addComment:hover:not(:disabled),
    #nightModeToggle:checked ~ #toolbar #addComment.active {
        background: rgba(167, 155, 123, 0.25);
        border-color: #a9894d;
    }

    #nightModeToggle:checked ~ #toolbar #getPdfText,
    #nightModeToggle:checked ~ #toolbar #ocrLanguageButton {
        background: transparent;
        border-color: transparent;
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar #getPdfText:hover:not(:disabled),
    #nightModeToggle:checked ~ #toolbar #ocrLanguageButton:hover:not(:disabled) {
        background: rgba(167, 155, 123, 0.25);
    }

    #nightModeToggle:checked ~ #toolbar #pasteFormula {
        background: rgba(117, 153, 194, 0.22);
        border-color: #829fbd;
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar #pasteFormula:hover:not(:disabled),
    #nightModeToggle:checked ~ #toolbar #pasteFormula.active {
        background: rgba(167, 155, 123, 0.25);
        border-color: #6f8eaf;
    }

    #nightModeToggle:checked ~ #toolbar #diagramButton { background: rgba(177, 153, 211, 0.23); border-color: #a995c8; color: var(--panel-text); }
    #nightModeToggle:checked ~ #toolbar #diagramButton:hover:not(:disabled) { background: rgba(167, 155, 123, 0.25); border-color: #8e78ae; }

    #nightModeToggle:checked ~ #toolbar #ocrLanguageMenu {
        background: var(--night-background-light);
        border-color: var(--night-input-border);
    }

    /* Sidenummer og kommentarnummer: svakt lysere enn panelbakgrunnen. */
    .navigationNumberInput {
        background: color-mix(in srgb, var(--panel-background) 88%, #ffffff 12%);
        color: var(--panel-text);
    }

    #nightModeToggle:checked ~ #toolbar .navigationNumberInput {
        background: var(--night-background-light);
        color: var(--night-text);
        border-color: #3b4048;
    }

    /* Nattmodus – tekstfelt */

    #nightModeToggle:checked ~ #commentEditor textarea,
    #nightModeToggle:checked ~ #textExtractionPanel textarea {
        background: var(--night-input-background);
        color: var(--night-text);
        border-color: var(--night-input-border);
        caret-color: var(--night-text);
    }

    #nightModeToggle:checked ~ #commentEditor textarea::placeholder,
    #nightModeToggle:checked ~ #textExtractionPanel textarea::placeholder {
        color: var(--night-text-muted);
        opacity: 0.8;
    }

    /* Nattmodus – PDF-område */

    #nightModeToggle:checked ~ #viewerContainer {
        background: var(--night-background-light);
    }

    #nightModeToggle:checked ~ #viewerContainer .pageWrapper {
        background: var(--night-background-dark);
        box-shadow: 0 2px 10px rgba(0,0,0,0.35);
    }

    /*
       Mykere invertering:
       Hvite PDF-flater blir mørke gråtoner.
       Svart tekst blir lys grå.
       Farger dempes noe.
    */

    #nightModeToggle:checked ~ #viewerContainer .pdfCanvas {
        filter: invert(0.82) hue-rotate(180deg) saturate(0.85);
    }

    /* Kommentarer og markeringer beholder originalfargene */

    .annotationLayer {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .annotationBox {
        position: absolute;
        border: 2px solid #b69a5e;
        background: rgba(210, 177, 94, 0.23);
        pointer-events: auto;
        cursor: pointer;
        box-sizing: border-box;
    }

    .annotationBox:hover {
        background: rgba(167, 155, 123, 0.25);
        border-color: #a9894d;
    }

    .annotationBox.extractedTextBox {
        border-color: #82a98a;
        background: rgba(139, 177, 147, 0.20);
    }

    .annotationBox.extractedTextBox:hover {
        border-color: #7f9c85;
        background: rgba(167, 155, 123, 0.25);
    }

    .annotationBox.extractedTextBox.selected {
        border-color: #7f9c85;
        background: rgba(139, 177, 147, 0.25);
    }

    #selectionRect {
        position: absolute;
        border: 2px dashed #b69a5e;
        background: rgba(210, 177, 94, 0.23);
        pointer-events: none;
    }

    .selectionRect {
        position: absolute;
        border: 2px dashed #b69a5e;
        background: rgba(210, 177, 94, 0.23);
        pointer-events: none;
        box-sizing: border-box;
    }

    .selectionRect.textSelection {
        border-color: #82a98a;
        background: rgba(139, 177, 147, 0.20);
    }

    .textAreaBox {
        position: absolute;
        border: 2px solid #82a98a;
        background: rgba(139, 177, 147, 0.18);
        pointer-events: none;
        box-sizing: border-box;
    }

    .pageWrapper.textDrawing .pdfCanvas {
        cursor: crosshair;
    }

    .pageWrapper.drawing .pdfCanvas {
        cursor: crosshair;
    }

    .hidden {
        display: none !important;
    }

    /* Høydejustering for Joplin-panelet */

    html,
    body,
    #joplin-plugin-content-root,
    #joplin-plugin-content {
        height: 100% !important;
        min-height: 0 !important;
    }

    #joplin-plugin-content-root,
    #joplin-plugin-content {
        display: flex !important;
        flex-direction: column !important;
        flex: 1 1 0 !important;
        width: 100% !important;
        min-width: 0 !important;
    }

    #app {
        flex: 1 1 0 !important;
        height: auto !important;
        min-height: 0 !important;
    }

    /* Enhetlig hover: bruk samme grunnfarge som elementet, bare mørkere. */
    button:hover:not(:disabled) {
        filter: brightness(.86);
        background-color: inherit;
    }
    #toolbar #addComment:hover:not(:disabled) {
        background: rgba(210, 177, 94, 0.23);
        border-color: #a9894d;
        filter: brightness(.86);
    }
    #toolbar #getPdfText:hover:not(:disabled),
    #toolbar #ocrLanguageButton:hover:not(:disabled) {
        background: rgba(116, 169, 129, 0.21);
        filter: brightness(.86);
    }
    #toolbar #pasteFormula:hover:not(:disabled) {
        background: rgba(117, 153, 194, 0.22);
        border-color: #6f8eaf;
        filter: brightness(.86);
    }
    .toolbarControlGroup > button:hover:not(:disabled) {
        background: color-mix(in srgb, var(--panel-input-background) 82%, #000 18%);
        filter: none;
    }
    #toolbar #createPdfLink:hover:not(:disabled) {
        background: rgba(120, 130, 145, 0.18);
        filter: brightness(.86);
    }
    #nightModeToggle:checked ~ #toolbar .toolbarControlGroup > button:hover:not(:disabled) {
        background: color-mix(in srgb, var(--night-background-light) 82%, #000 18%);
        filter: none;
    }
    #nightModeToggle:checked ~ #toolbar #getPdfText:hover:not(:disabled),
    #nightModeToggle:checked ~ #toolbar #ocrLanguageButton:hover:not(:disabled) {
        background: transparent;
        filter: brightness(.86);
    }
    #nightModeToggle:checked ~ #toolbar #deleteComment:not(:disabled):hover {
        background: #b52d2d;
        border-color: #741b1b;
        color: #fff;
        filter: brightness(.86);
    }
    #nightModeToggle:checked ~ #toolbar #addComment:hover:not(:disabled) {
        background: rgba(210, 177, 94, 0.23);
        border-color: #a9894d;
        filter: brightness(.86);
    }
    #nightModeToggle:checked ~ #toolbar #pasteFormula:hover:not(:disabled) {
        background: rgba(117, 153, 194, 0.22);
        border-color: #6f8eaf;
        filter: brightness(.86);
    }
    #nightModeToggle:checked ~ #toolbar #createPdfLink:hover:not(:disabled) {
        background: rgba(120, 130, 145, 0.18);
        filter: brightness(.86);
    }
    .annotationBox:hover {
        background: color-mix(in srgb, rgba(210, 177, 94, .23) 82%, #000 18%);
        border-color: #a9894d;
    }
    .annotationBox.extractedTextBox:hover {
        background: color-mix(in srgb, rgba(139, 177, 147, .20) 82%, #000 18%);
        border-color: #7f9c85;
    }

    /* Felles visuell standard for knapper og kommentarer */
    :root {
        --pdfk-text-bg: rgba(205, 174, 91, 0.17);
        --pdfk-text-border: rgba(174, 137, 55, 0.54);
        --pdfk-extracted-bg: rgba(112, 169, 128, 0.18);
        --pdfk-extracted-border: rgba(76, 137, 96, 0.55);
        --pdfk-math-bg: rgba(113, 151, 193, 0.18);
        --pdfk-math-border: rgba(77, 121, 170, 0.55);
    }

    button, select,
    .toolbarControlGroup,
    #ocrLanguageMenu,
    #commentNavigation,
    #pdfHistoryNavigation {
        border-radius: 4px;
    }

    button, select {
        border-width: 1px;
    }
    #ocrLanguageMenu button { border: 1px solid transparent; border-radius: 4px; }

    .annotationBox,
    .annotationBox.selected,
    .annotationBox.extractedTextBox,
    .annotationBox.extractedTextBox.selected {
        border-width: 1px;
        border-style: solid;
        border-radius: 4px;
    }

    .annotationBox {
        border-color: var(--pdfk-text-border);
        background: var(--pdfk-text-bg);
    }
    .annotationBox:hover {
        border-color: color-mix(in srgb, var(--pdfk-text-border) 82%, #000 18%);
        background: color-mix(in srgb, var(--pdfk-text-bg) 82%, #000 18%);
    }
    .annotationBox.extractedTextBox {
        border-color: var(--pdfk-extracted-border);
        background: var(--pdfk-extracted-bg);
    }
    .annotationBox.extractedTextBox:hover {
        border-color: color-mix(in srgb, var(--pdfk-extracted-border) 82%, #000 18%);
        background: color-mix(in srgb, var(--pdfk-extracted-bg) 82%, #000 18%);
    }
    .annotationBox.mathFormulaBox {
        border-color: var(--pdfk-math-border);
        background: var(--pdfk-math-bg);
    }
    .annotationBox.mathFormulaBox:hover {
        border-color: color-mix(in srgb, var(--pdfk-math-border) 82%, #000 18%);
        background: color-mix(in srgb, var(--pdfk-math-bg) 82%, #000 18%);
    }

    #toolbar #addComment { background: var(--pdfk-text-bg); border-color: var(--pdfk-text-border); }
    #toolbar #getPdfText, #toolbar #ocrLanguageButton { background: var(--pdfk-extracted-bg); border-color: var(--pdfk-extracted-border); }
    #toolbar #pasteFormula { background: var(--pdfk-math-bg); border-color: var(--pdfk-math-border); }
    #toolbar #diagramButton { background: rgba(177, 153, 211, 0.23); border-color: #a995c8; }
    #toolbar #addComment:hover:not(:disabled) { border-color: color-mix(in srgb, var(--pdfk-text-border) 82%, #000 18%); }
    #toolbar #getPdfText:hover:not(:disabled),
    #toolbar #ocrLanguageButton:hover:not(:disabled) { border-color: color-mix(in srgb, var(--pdfk-extracted-border) 82%, #000 18%); }
    #toolbar #pasteFormula:hover:not(:disabled) { border-color: color-mix(in srgb, var(--pdfk-math-border) 82%, #000 18%); }
    #toolbar #diagramButton:hover:not(:disabled) { border-color: #8e78ae; }


    #toolbar #importPdfsButton {
        order: -100;
        color: #252018 !important;
        background: linear-gradient(135deg, #ffd36a 0%, #f4a340 52%, #e98527 100%) !important;
        border: 1px solid #d9872c !important;
        font-weight: 700;
        box-shadow: inset 0 1px 0 rgba(255,255,255,.42);
    }
    #toolbar #importPdfsButton:hover:not(:disabled) { filter: brightness(1.06); }
    #toolbar #switchPdfButton {
        order: -99;
        color: #17283b !important;
        background: linear-gradient(135deg, #f5d77b 0%, #8db4dc 48%, #3979b5 100%) !important;
        border: 1px solid #c59b43 !important;
        font-weight: 700;
        box-shadow: inset 0 1px 0 rgba(255,255,255,.48);
    }
    #toolbar #switchPdfButton:hover:not(:disabled) { filter: brightness(1.07); }
    #toolbar #deletePdfButton { display: none !important; }
    #toolbar #deletePdfButton:hover:not(:disabled) { filter: brightness(1.08); }
    #uiLanguageControl { position: relative; display: inline-flex; align-items: center; }
    #toolbar #uiLanguageButton { min-width: 32px; width: 32px; padding: 0; font-size: 18px; }
    #uiLanguageMenu {
        position: absolute;
        top: calc(100% + 5px);
        right: 0;
        z-index: 10000;
        display: flex;
        flex-direction: column;
        gap: 2px;
        width: max-content;
        min-width: min(150px, calc(100vw - 12px));
        max-width: calc(100vw - 12px);
        max-height: min(60vh, 420px);
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 5px;
        border: 1px solid var(--panel-border);
        border-radius: 5px;
        background: var(--panel-background);
        color: var(--panel-text);
        box-shadow: 0 3px 12px rgba(0,0,0,.25);
    }
    #uiLanguageMenu.hidden { display: none; }
    #uiLanguageMenu .uiLanguageOption {
        display: block;
        width: 100%;
        min-height: 28px;
        padding: 5px 8px;
        border: 1px solid transparent;
        border-radius: 3px;
        background: transparent;
        color: inherit;
        text-align: left;
        white-space: nowrap;
    }
    #uiLanguageMenu .uiLanguageOption:hover,
    #uiLanguageMenu .uiLanguageOption.selected {
        background: rgba(116, 169, 129, 0.18);
        border-color: rgba(130, 170, 138, 0.65);
    }
    #nightModeToggle:checked ~ #toolbar #pdfSearchButton,
    #nightModeToggle:checked ~ #toolbar #uiLanguageButton {
        background: var(--night-background-light);
        border-color: var(--night-input-border);
        color: var(--night-text);
    }
    #nightModeToggle:checked ~ #toolbar #pdfSearchButton:hover:not(:disabled),
    #nightModeToggle:checked ~ #toolbar #uiLanguageButton:hover:not(:disabled) {
        background: rgba(167, 155, 123, 0.25);
        border-color: var(--night-input-border);
    }
    #nightModeToggle:checked ~ #toolbar #uiLanguageMenu {
        background: var(--night-background-light);
        border-color: var(--night-input-border);
        color: var(--night-text);
    }
    #nightModeToggle:checked ~ #toolbar #uiLanguageMenu .uiLanguageOption:hover,
    #nightModeToggle:checked ~ #toolbar #uiLanguageMenu .uiLanguageOption.selected {
        background: rgba(116, 169, 129, 0.20);
        border-color: #667d6d;
    }

    /* Unified toolbar: identical neutral button palette in light and dark themes. */
    #toolbar button,
    #toolbar select {
        box-sizing: border-box;
        height: 30px;
        min-height: 30px;
        max-height: 30px;
        padding: 0 9px;
        border: 1px solid #9aa1aa;
        border-radius: 5px;
        background: #e5e7eb;
        color: #30343a;
        font-size: 12px;
        font-weight: 600;
        line-height: 1;
        vertical-align: middle;
    }
    #toolbar button:hover:not(:disabled),
    #toolbar select:hover:not(:disabled) {
        background: #d5d9df;
        border-color: #737b85;
        color: #252a31;
    }
    #toolbar button.active,
    #toolbar button[aria-pressed="true"] {
        background: #c7ccd2;
        border-color: #737b85;
        color: #252a31;
    }
    #toolbar button:disabled {
        background: #e5e7eb;
        border-color: #b8bec6;
        color: #747b84;
        opacity: .55;
    }
    #toolbar .toolbarControlGroup > button,
    #toolbar #commentNavigation button,
    #toolbar #pdfHistoryNavigation button,
    #toolbar #crossPdfLinkButton {
        height: 30px;
        min-height: 30px;
        max-height: 30px;
        background: #e5e7eb;
        border: 1px solid #9aa1aa;
        color: #30343a;
    }
    #toolbar #crossPdfLinkButton { color: #30343a !important; }
    #toolbar .toolbarControlGroup,
    #toolbar #commentNavigation,
    #toolbar #pdfHistoryNavigation,
    #toolbar #crossPdfLinkControl {
        height: 32px;
        min-height: 32px;
        max-height: 32px;
        box-sizing: border-box;
        align-self: center;
    }
    #toolbar .toolbarControlGroup,
    #toolbar #commentNavigation,
    #toolbar #pdfHistoryNavigation { padding-top: 0; padding-bottom: 0; }
    #nightModeToggle:checked ~ #toolbar button,
    #nightModeToggle:checked ~ #toolbar select,
    #nightModeToggle:checked ~ #toolbar .toolbarControlGroup > button,
    #nightModeToggle:checked ~ #toolbar #commentNavigation button,
    #nightModeToggle:checked ~ #toolbar #pdfHistoryNavigation button {
        background: #e5e7eb;
        border-color: #9aa1aa;
        color: #30343a;
    }
    #nightModeToggle:checked ~ #toolbar button:hover:not(:disabled),
    #nightModeToggle:checked ~ #toolbar select:hover:not(:disabled) {
        background: #d5d9df;
        border-color: #737b85;
        color: #252a31;
    }
    #nightModeToggle:checked ~ #toolbar button:disabled {
        background: #e5e7eb;
        color: #747b84;
        opacity: .55;
    }
    #nightModeToggle:checked ~ #toolbar #crossPdfLinkButton { color: #30343a !important; }

</style>
</head>

<body>
<div id="app">

    <input
        type="checkbox"
        id="nightModeToggle"
        aria-label="Slå nattmodus av eller på"
    >

    <div id="toolbar">
        <button id="importPdfsButton" type="button" title="Hent PDF fra mappe">Hent PDF</button>
        <button id="switchPdfButton" type="button" title="Bytt en PDF-lenke i nåværende notat">Bytt PDF</button>
        <button id="deletePdfButton" type="button" title="Slett PDF-filer og tilhørende lenker fra nåværende notat">Slett PDF</button>
        <select id="pdfSelect" title="Velg PDF">
            <option value="">Velg PDF fra notatet</option>
        </select>

        <div id="pageNavigationGroup" class="toolbarControlGroup" aria-label="Sidenavigasjon">
            <button id="prevPage" disabled title="Forrige side">◀</button>
            <span id="pageInfo">0 / 0</span>
            <button id="nextPage" disabled title="Neste side">▶</button>
        </div>

        <div id="zoomControlGroup" class="toolbarControlGroup" aria-label="Zoom og sidetilpasning">
            <button id="zoomOut" disabled title="Zoom ut">−</button>
            <span id="zoomInfo">100 %</span>
            <button id="zoomIn" disabled title="Zoom inn">+</button>
            <button id="fitWidth" disabled>Tilpass bredde</button>
        </div>

        <button id="addComment" disabled>Marker område</button>
        <div id="ocrControlGroup" class="toolbarControlGroup" aria-label="PDF-tekst og språk">
            <button id="getPdfText" disabled>Hent PDF-tekst</button>
            <div id="ocrLanguageControl">
                <button id="ocrLanguageButton" type="button" title="Velg språk for Hent PDF-tekst">Språk: Norsk ▾</button>
                <div id="ocrLanguageMenu" class="hidden" role="menu" aria-label="Velg OCR-språk"></div>
            </div>
        </div>
        <button id="pasteFormula" disabled>Lim formel</button>
        <button id="diagramButton" disabled title="Diagram">Diagram</button>
        <button id="deleteComment" type="button" disabled title="Pek på eller velg en kommentar for å slette den">Slett kommentar</button>

        <label
            for="nightModeToggle"
            class="nightModeButton"
            title="Bytt mellom nattmodus og dagmodus"
            aria-label="Bytt mellom nattmodus og dagmodus"
        >
            <span class="nightModeText" aria-hidden="true">☾</span>
            <span class="dayModeText" aria-hidden="true">☀</span>
        </label>
        <button id="pdfSearchButton" type="button" disabled title="Søk i PDF" aria-label="Søk i PDF">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <circle cx="10.8" cy="10.8" r="6.8"></circle>
                <path d="M16 16l5 5"></path>
            </svg>
        </button>
        <div id="uiLanguageControl">
            <button id="uiLanguageButton" type="button" title="Language settings" aria-label="Language settings">⚙</button>
            <div id="uiLanguageMenu" class="hidden" role="menu" aria-label="Menu language"></div>
        </div>
    </div>

    <div id="pdfSearchPanel" class="hidden" role="search" aria-label="Søk i PDF">
        <input id="pdfSearchInput" type="search" placeholder="Søk i dokumentet..." autocomplete="off" disabled>
        <span id="pdfSearchCount">0 / 0</span>
        <button id="pdfSearchPrev" type="button" disabled title="Forrige treff">↑</button>
        <button id="pdfSearchNext" type="button" disabled title="Neste treff">↓</button>
        <button id="pdfSearchClose" type="button" title="Lukk søk" aria-label="Lukk søk">×</button>
    </div>

    <div id="status">Velg et notat med en lokal PDF-lenke.</div>

    <div id="textExtractionPanel" class="hidden">
        <textarea
            id="extractedPdfText"
            readonly
            placeholder="Tekst fra markert PDF-område vises her..."
        ></textarea>
    </div>

    <div id="commentEditor" class="hidden">

        <!-- Vanlig kommentar -->
        <textarea
            id="commentText"
            placeholder="Skriv kommentar til markert område...">
        </textarea>

        <div id="editorButtons">
            <button id="saveComment">Lagre kommentar</button>
            <button id="cancelComment">Avbryt</button>
        </div>

    </div>

    <div id="viewerContainer">
        <div id="pagesContainer"></div>
    </div>

</div>
</body>
</html>`;
}





// -------------------------------------------------------------
// Plugin
// -------------------------------------------------------------


joplin.plugins.register({
    onStart: async function() {
        try {
            console.info('PDFKommentar: Plugin starter.');

            // OCR-språk lagres som en plugin-innstilling og beholdes mellom økter.
            await joplin.settings.registerSettings({
                ocrLanguage: {
                    value: DEFAULT_OCR_LANGUAGE,
                    type: SettingItemType.String,
                    public: false,
                },
                uiLanguage: {
                    value: 'en',
                    type: SettingItemType.String,
                    public: false,
                },
            });

            // -----------------------------------------------------
            // Markdown-utvidelse for PDFKommentar
            // -----------------------------------------------------

            await joplin.contentScripts.onMessage(
                MARKDOWN_CONTENT_SCRIPT_ID,
                async (message: any) => {
                    if (!message || typeof message.type !== 'string') {
                        return { received: false, error: 'Ukjent melding.' };
                    }

                    if (message.type === 'getPendingMarkdownScroll') {
                        return pendingMarkdownScroll
                            ? { pending: true, requestId: pendingMarkdownScroll.requestId, annotationId: pendingMarkdownScroll.annotationId }
                            : { pending: false };
                    }

                    if (message.type === 'acknowledgeMarkdownScroll') {
                        const requestId = String(message.requestId || '');
                        if (pendingMarkdownScroll && pendingMarkdownScroll.requestId === requestId) {
                            pendingMarkdownScroll = null;
                            return { received: true };
                        }
                        return { received: false, error: 'Navigeringsforespørselen er utløpt.' };
                    }

                    if (message.type === 'pdfKommentarDiagramSelect') {
                        const diagramId = String(message.id || '');
                        const documentId = String(message.documentId || '');
                        if (!/^[A-Za-z0-9_-]{1,128}$/.test(diagramId) || !/^[A-Za-z0-9_-]{1,128}$/.test(documentId)) return { received: false, error: 'Ugyldig diagram-ID.' };
                        if (!panelHandle) return { received: false, error: 'PDF-panelet er ikke tilgjengelig.' };
                        const selected = await joplin.workspace.selectedNote();
                        if (!selected) return { received: false, error: 'Velg notatet som inneholder diagrammet.' };
                        await joplin.views.panels.postMessage(panelHandle, { type: 'selectDiagram', id: diagramId, documentId: documentId, noteId: String(selected.id) });
                        return { received: true, id: diagramId };
                    }

                    if (message.type === 'pdfKommentarDiagramEdit') {
                        const diagramId = String(message.id || '');
                        if (!/^[A-Za-z0-9_-]{1,128}$/.test(diagramId)) return { received: false, error: 'Ugyldig diagram-ID.' };
                        if (!panelHandle) return { received: false, error: 'PDF-panelet er ikke tilgjengelig.' };
                        const selected = await joplin.workspace.selectedNote();
                        if (!selected) return { received: false, error: 'Velg notatet som inneholder diagrammet.' };
                        const note = await joplin.data.get(['notes', selected.id], { fields: ['id', 'body'] });
                        const lines = String(note.body || '').replace(/\r\n/g, '\n').split('\n');
                        const found = lines.map(line => ({ line, match: line.match(/^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/) })).find(item => item.match && item.match[2] === diagramId);
                        if (!found) return { received: false, error: 'Diagrammet finnes ikke lenger i notatet.' };
                        let diagram;
                        try { diagram = JSON.parse(Buffer.from(found.match[3], 'base64').toString('utf8')); } catch (_) { return { received: false, error: 'Diagramdataene er ugyldige.' }; }
                        await joplin.views.panels.show(panelHandle);
                        panelVisible = true;
                        await joplin.views.panels.postMessage(panelHandle, { type: 'openDiagramEditor', id: diagramId, documentId: found.match[1], noteId: String(selected.id), isNew: false, diagram });
                        return { received: true, id: diagramId };
                    }

                    if (message.type !== 'pdfKommentarNavigate' && message.type !== 'pdfKommentarEdit') {
                        return { received: false, error: 'Ukjent melding.' };
                    }

                    const editMode = message.type === 'pdfKommentarEdit';

                    const annotationId = String(message.id || '');

                    if (!/^[A-Za-z0-9_-]{1,128}$/.test(annotationId)) {
                        return {
                            received: false,
                            error: 'Ugyldig markør-ID.'
                        };
                    }

                    if (!panelHandle) {
                        return {
                            received: false,
                            error: 'PDF-panelet er ikke tilgjengelig.'
                        };
                    }

                    const selectedNote = await joplin.workspace.selectedNote();

                    if (!selectedNote) {
                        return {
                            received: false,
                            error: 'Velg notatet som inneholder kommentaren.'
                        };
                    }

                    // Les notatet uten å endre Markdown eller opprette metadata ved navigering.
                    const pdfResult = await getSelectedNotePdfFiles(fs);
                    const note = await joplin.data.get(
                        ['notes', selectedNote.id],
                        { fields: ['id', 'body'] }
                    );
                    const data = readAnnotationData(note.body || '');
                    // Kommentar-ID og DID leses fra de selvstendige PDFK1-registreringene.
                    let targetFilePath: string | null = null;
                    let targetPage: number | null = null;
                    let targetDocumentId: string | null = null;
                    const matches: Array<{ filePath: string; documentId: string; page: number }> = [];

                    for (const entry of data.pdfs) {
                        const annotation = (entry.comments || []).find(item =>
                            String(item.id || '') === annotationId && Number(item.page) >= 1
                        );
                        if (!annotation) continue;

                        // DID er primær kobling. Dette støtter også eldre PDFK1-poster
                        // der PDFD1 mangler filnøkkel, men lenken er entydig gjenfunnet.
                        const linkedFile = pdfResult.files.find(file =>
                            file.documentId === entry.documentId
                        ) || findLinkedPdfByStoredPath(pdfResult.files, entry.filePath);
                        if (!linkedFile) continue;
                        matches.push({
                            filePath: linkedFile.path,
                            documentId: entry.documentId,
                            page: Number(annotation.page),
                        });
                    }

                    if (matches.length > 1) {
                        return {
                            received: false,
                            error: 'Kommentar-ID finnes i flere dokumenter. Koblingen er tvetydig og må avklares.'
                        };
                    }

                    if (matches.length === 1) {
                        targetFilePath = matches[0].filePath;
                        targetDocumentId = matches[0].documentId;
                        targetPage = matches[0].page;
                    }

                    if (!targetFilePath || !targetPage) {
                        return {
                            received: false,
                            error: 'Fant ikke kommentaren i en PDF som fortsatt er lenket i notatet.'
                        };
                    }

                    activeNoteId = pdfResult.noteId;
                    activePdfDocumentId = targetDocumentId;

                    activePdfFiles = pdfResult.files.map(file => ({
                        path: file.path,
                        storageKey: file.storageKey,
                        name: file.name,
                        documentId: file.documentId,
                    }));

                    const targetFile = findLinkedPdfByStoredPath(
                        activePdfFiles,
                        targetFilePath
                    );

                    if (!targetFile) {
                        return {
                            received: false,
                            error: 'PDF-filen er ikke lenger lenket i det valgte notatet.'
                        };
                    }

                    if (!await fs.pathExists(targetFile.path)) {
                        return {
                            received: false,
                            error: 'PDF-filen finnes ikke på den lagrede plasseringen.'
                        };
                    }

                    await joplin.views.panels.show(panelHandle);
                    panelVisible = true;

                    await joplin.views.panels.postMessage(panelHandle, {
                        type: 'navigateToAnnotation',
                        filePath: targetFile.path,
                        annotationId,
                        editMode
                    });

                    console.info(
                        'PDFKommentar: Navigerer til kommentar:',
                        annotationId,
                        'side:',
                        targetPage
                    );

                    return {
                        received: true,
                        id: annotationId
                    };
                }
            );

            await joplin.contentScripts.register(
                ContentScriptType.MarkdownItPlugin,
                MARKDOWN_CONTENT_SCRIPT_ID,
                './markdownPlugin.js'
            );

            console.info(
                'PDFKommentar: Markdown-utvidelsen er registrert.'
            );

            const fs = joplin.require('fs-extra');
            const pluginDir = await joplin.plugins.installationDir();

            const katexCssPath =
                pluginDir.replace(/[\\/]+$/, '') +
                '/assets/katex/katex.min.css';

            const katexFontUrl = toFileUrl(
                pluginDir.replace(/[\\/]+$/, '') +
                '/assets/katex/fonts'
            ).replace(/\/?$/, '/');

            if (!await fs.pathExists(katexCssPath)) {
                throw new Error(
                    'Fant ikke KaTeX CSS: ' + katexCssPath
                );
            }

            let katexCss = await fs.readFile(
                katexCssPath,
                'utf8'
            );

            // Fontene må bruke absolutte lokale filstier.
            katexCss = katexCss.replace(
                /url\((['"]?)fonts\//g,
                'url($1' + katexFontUrl
            );

            const tesseractDir =
                pluginDir.replace(/[\\/]+$/, '') + '/assets/tesseract';

            ocrAssetConfig = {
                workerPath: toFileUrl(
                    tesseractDir + '/worker.min.js'
                ),
                corePath: toFileUrl(
                    tesseractDir + '/core/'
                ),
                langPath: toFileUrl(
                    tesseractDir + '/lang/'
                ),
            };

            console.info(
                'PDFKommentar: Lokale OCR-adresser er konfigurert.'
            );

            // -----------------------------------------------------
            // Opprett PDF-visningspanel
            // -----------------------------------------------------

            panelHandle = await joplin.views.panels.create(
                'pdfKommentarViewer'
            );

            // PDFKommentar bruker egen, vedvarende språkinnstilling. Standard er engelsk.
            const savedUiLanguage = String(await joplin.settings.value('uiLanguage') || 'en');
            const supportedUiLanguages = ['en', 'no', 'de', 'fr', 'es', 'it', 'da', 'sv', 'fi', 'nl', 'pl', 'cs', 'sk', 'hu', 'uk', 'ar', 'fa', 'tr', 'zh', 'ja', 'ko', 'el', 'sr', 'hr', 'sl', 'bs', 'pt', 'ro', 'bg', 'et', 'ca', 'eu', 'gl', 'id', 'vi', 'th', 'eo'];
            const effectiveUiLanguage = supportedUiLanguages.indexOf(savedUiLanguage) >= 0 ? savedUiLanguage : 'en';

            await joplin.views.panels.setHtml(
                panelHandle,
                createPanelHtml(katexCss, effectiveUiLanguage)
            );

            // -----------------------------------------------------
            // Meldinger fra PDF-viseren
            // -----------------------------------------------------

            await joplin.views.panels.onMessage(
                panelHandle,
                async (message: any) => {
                    try {
                        if (!message || !message.type) {
                            return {
                                error: 'Ugyldig melding.'
                            };
                        }

                        // PDF-viseren sender valgt kommentar til Markdown-webviewen.
                        if (message.type === 'queueMarkdownScroll') {
                            const annotationId = String(message.annotationId || '');
                            if (!/^[A-Za-z0-9_-]{1,128}$/.test(annotationId)) {
                                return { error: 'Ugyldig kommentar-ID.' };
                            }
                            markdownScrollRequestSequence += 1;
                            pendingMarkdownScroll = {
                                requestId: String(markdownScrollRequestSequence),
                                annotationId,
                            };
                            return { received: true, requestId: pendingMarkdownScroll.requestId };
                        }

                        if (message.type === 'setUiLanguage') {
                            const language = String(message.language || '');
                            if (['en', 'no', 'de', 'fr', 'es', 'it', 'da', 'sv', 'fi', 'nl', 'pl', 'cs', 'sk', 'hu', 'uk', 'ar', 'fa', 'tr', 'zh', 'ja', 'ko', 'el', 'sr', 'hr', 'sl', 'bs', 'pt', 'ro', 'bg', 'et', 'ca', 'eu', 'gl', 'id', 'vi', 'th', 'eo'].indexOf(language) < 0) {
                                return { error: 'Ugyldig språkvalg.' };
                            }
                            await joplin.settings.setValue('uiLanguage', language);
                            return { type: 'uiLanguageChanged', language };
                        }

                        if (message.type === 'getOcrConfig') {
                            if (!ocrAssetConfig) {
                                return {
                                    error: 'OCR-ressursene er ikke konfigurert.',
                                };
                            }

                            const savedLanguage = String(
                                await joplin.settings.value('ocrLanguage') || DEFAULT_OCR_LANGUAGE
                            );
                            const language = Object.prototype.hasOwnProperty.call(OCR_LANGUAGES, savedLanguage)
                                ? savedLanguage
                                : DEFAULT_OCR_LANGUAGE;

                            return {
                                type: 'ocrConfig',
                                workerPath: ocrAssetConfig.workerPath,
                                corePath: ocrAssetConfig.corePath,
                                langPath: ocrAssetConfig.langPath,
                                language,
                                languageName: OCR_LANGUAGES[language],
                                languages: OCR_LANGUAGES,
                            };
                        }

                        if (message.type === 'setOcrLanguage') {
                            const language = String(message.language || '');
                            if (!Object.prototype.hasOwnProperty.call(OCR_LANGUAGES, language)) {
                                return { error: 'Ugyldig OCR-språk.' };
                            }

                            await joplin.settings.setValue('ocrLanguage', language);
                            return {
                                type: 'ocrLanguageChanged',
                                language,
                                languageName: OCR_LANGUAGES[language],
                            };
                        }

                        if (message.type === 'sortMarkdownComments') {
                            const selectedNote = await joplin.workspace.selectedNote();
                            const noteId = selectedNote && selectedNote.id ? selectedNote.id : '';
                            if (!noteId) return { error: 'Ingen notater er valgt.' };
                            if (message.noteId && String(message.noteId) !== noteId) {
                                return { error: 'Notatet er endret. Oppdater PDF-listen og prøv igjen.' };
                            }

                            const note = await joplin.data.get(
                                ['notes', noteId],
                                { fields: ['id', 'body'] }
                            );
                            const body = typeof note.body === 'string' ? note.body : '';
                            const result = sortMarkdownCommentRecords(body);

                            if (result.changed) {
                                await joplin.data.put(
                                    ['notes', noteId],
                                    null,
                                    { body: result.body }
                                );
                            }

                            return {
                                type: 'markdownCommentsSorted',
                                changed: result.changed,
                                documents: result.documents,
                                comments: result.comments,
                            };
                        }

                        if (message.type === 'getPdfImportFolders') {
                            // Joplins /folders-endepunkt returnerer notatbøkene som et
                            // hierarki. Underbøker ligger i feltet `children`, ikke
                            // nødvendigvis som egne elementer i response.items.
                            const folders: any[] = [];
                            const flattenFolders = (items: any[], parentId: string = '') => {
                                for (const item of (Array.isArray(items) ? items : [])) {
                                    if (!item || !item.id) continue;
                                    const folder = {
                                        id: String(item.id),
                                        title: String(item.title || 'Uten navn'),
                                        parent_id: item.parent_id ? String(item.parent_id) : parentId,
                                    };
                                    folders.push(folder);
                                    if (Array.isArray(item.children) && item.children.length) {
                                        flattenFolders(item.children, folder.id);
                                    }
                                }
                            };

                            let page = 1;
                            let hasMore = true;
                            while (hasMore) {
                                const response: any = await joplin.data.get(['folders'], { page, limit: 100 });
                                const items = Array.isArray(response) ? response : (response && response.items) || [];
                                flattenFolders(items);
                                hasMore = !!(response && response.has_more);
                                page++;
                                if (page > 100) break;
                            }
                            return { type: 'pdfImportFolders', folders };
                        }

                        if (message.type === 'getPdfImportNotes') {
                            const folderId = String(message.folderId || '');
                            if (!folderId) return { error: 'Velg en notatbok først.' };
                            const notes: any[] = [];
                            let page = 1;
                            let hasMore = true;
                            while (hasMore) {
                                const response: any = await joplin.data.get(['folders', folderId, 'notes'], {
                                    fields: ['id', 'title'],
                                    page,
                                    limit: 100,
                                });
                                const items = Array.isArray(response) ? response : (response && response.items) || [];
                                notes.push(...items);
                                hasMore = !!(response && response.has_more);
                                page++;
                                if (page > 100) break;
                            }
                            notes.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'no'));
                            return { type: 'pdfImportNotes', folderId, notes };
                        }

                        if (message.type === 'createPdfImportNote') {
                            const folderId = String(message.folderId || '');
                            if (!folderId) return { error: 'Velg en notatbok først.' };
                            const title = String(message.title || 'PDF-samling').trim().slice(0, 200) || 'PDF-samling';
                            const note = await joplin.data.post(['notes'], null, {
                                title,
                                parent_id: folderId,
                                body: '',
                            });
                            return { type: 'pdfImportNoteCreated', note: { id: note.id, title: note.title } };
                        }

                        if (message.type === 'getPdfLinksForReplacement') {
                            const requestedNoteId = String(message.noteId || '');
                            const selectedNote = await joplin.workspace.selectedNote();
                            if (!requestedNoteId || !selectedNote || String(selectedNote.id) !== requestedNoteId) {
                                return { error: 'Notatet er endret. Lukk vinduet og prøv igjen.' };
                            }
                            const result = await getPdfLinksForDeletion(requestedNoteId);
                            return {
                                type: 'pdfLinksForReplacement',
                                noteId: result.noteId,
                                files: result.files,
                            };
                        }

                        if (message.type === 'deletePdfLinks') {
                            const requestedNoteId = String(message.noteId || '');
                            const requestedKeys = Array.isArray(message.storageKeys)
                                ? message.storageKeys.map((key: any) => String(key)) : [];
                            if (!requestedNoteId) return { error: 'Notatet mangler.' };
                            if (!requestedKeys.length) return { error: 'Velg minst én PDF-lenke.' };

                            // Oppdater den lokale PDF-listen umiddelbart. Ingen Joplin-API- eller
                            // filsystemkall skal forsinke svaret til webviewet.
                            const requestedKeySet = new Set(requestedKeys.map(normalizePdfStorageKey));
                            const oldCache = pdfListCache.get(requestedNoteId);
                            let updatedPdfList: any = null;
                            let cachedChosen: any[] = [];
                            if (oldCache) {
                                cachedChosen = oldCache.result.files.filter((file: any) =>
                                    requestedKeySet.has(normalizePdfStorageKey(file.storageKey))
                                );
                                const remaining = oldCache.result.files.filter((file: any) =>
                                    !requestedKeySet.has(normalizePdfStorageKey(file.storageKey))
                                );
                                const cachedResult = { ...oldCache.result, files: remaining };
                                pdfListCache.set(requestedNoteId, { body: oldCache.body, result: cachedResult });
                                activePdfFiles = activePdfFiles.filter(file =>
                                    !requestedKeySet.has(normalizePdfStorageKey(file.storageKey || file.path))
                                );
                                updatedPdfList = {
                                    type: 'pdfList',
                                    noteId: requestedNoteId,
                                    noteTitle: cachedResult.noteTitle,
                                    activePdfPath: activePdfPath,
                                    files: remaining.map((file: any, index: number) => ({
                                        index,
                                        path: file.path,
                                        name: file.name,
                                        exists: file.exists,
                                        sizeMB: file.sizeMB,
                                    })),
                                };
                            }

                            const cachedActiveWasDeleted = cachedChosen.some((file: any) =>
                                !!activePdfPath && file.path &&
                                normalizeFilePath(file.path) === normalizeFilePath(activePdfPath as string)
                            );
                            if (cachedActiveWasDeleted) {
                                activePdfPath = null;
                                activePdfDocumentId = null;
                                activePdfBuffer = null;
                                activePdfBufferRequestId = null;
                                activePdfFileSignature = null;
                                activePdfReadyForAnnotations = false;
                                if (updatedPdfList) updatedPdfList.activePdfPath = null;
                            }

                            // Webviewet venter asynkront mens slettevinduet holdes åpent.
                            // Oppdater cache før lagring slik at onNoteChange ikke starter en ny filskanning.
                            const deletionResult = await (async () => {
                                try {
                                    const selectedNote = await joplin.workspace.selectedNote();
                                    if (!selectedNote || String(selectedNote.id) !== requestedNoteId) {
                                        console.warn('PDFKommentar: Notatet ble byttet før slettingen startet.');
                                        return false;
                                    }
                                    const note = await joplin.data.get(['notes', requestedNoteId], { fields: ['id', 'body'] });
                                    let body = String(note.body || '');
                                    const data = readAnnotationData(body);
                                    const chosen = findPdfLinks(body).map(link => {
                                        const isResource = link.kind === 'resource';
                                        const filePath = isResource ? '' : convertFileUrlToPath(link.value);
                                        const storageKey = isResource ? 'joplin-resource:' + link.value : filePath;
                                        if (!requestedKeySet.has(normalizePdfStorageKey(storageKey))) return null;
                                        const entry = findPdfEntry(data, storageKey);
                                        return {
                                            path: filePath,
                                            storageKey,
                                            name: link.label || (filePath ? getFileName(filePath) : 'PDF'),
                                            documentId: entry ? entry.documentId : stableDocumentId(storageKey),
                                        };
                                    }).filter((file): file is NonNullable<typeof file> => !!file);
                                    if (!chosen.length) return false;

                                    const chosenKeys = new Set(chosen.map(file => normalizePdfStorageKey(file.storageKey)));
                                    let removedLinks = 0;
                                    const linkPattern = /\[([^\]]+)\]\s*\\?\(\s*(file:\/\/\/[^\s)]+|:\/[0-9a-f]{32})\s*\\?\)/gi;
                                    body = body.replace(linkPattern, (whole, label, target) => {
                                        let key = '';
                                        const resourceMatch = String(target).match(/^:\/([0-9a-f]{32})$/i);
                                        try { key = resourceMatch ? 'joplin-resource:' + resourceMatch[1] : convertFileUrlToPath(String(target).replace(/[.,;!?]+$/, '')); }
                                        catch (_) { return whole; }
                                        if (!chosenKeys.has(normalizePdfStorageKey(key))) return whole;
                                        removedLinks++;
                                        return '';
                                    });
                                    body = body.replace(/file:\/\/\/[^\s<>"')\]]+/gi, raw => {
                                        try {
                                            if (!chosenKeys.has(normalizePdfStorageKey(convertFileUrlToPath(raw.replace(/[.,;!?]+$/, ''))))) return raw;
                                            removedLinks++;
                                            return '';
                                        } catch (_) { return raw; }
                                    });
                                    if (!removedLinks) return false;
                                    const dids = new Set(chosen.map(file => file.documentId).filter(Boolean));
                                    if (dids.size) {
                                        body = body.split(/\r?\n/).filter(line => {
                                            const m = line.match(/^<!--PDF(?:D1|K1|L1|H1)\|DID=([A-Za-z0-9_-]{1,128})\|/);
                                            return !m || !dids.has(m[1]);
                                        }).join('\n');
                                    }
                                    const selectedAfter = await joplin.workspace.selectedNote();
                                    if (!selectedAfter || String(selectedAfter.id) !== requestedNoteId) return false;

                                    // Oppdater cache FØR note-save. onNoteChange kan dermed hente listen
                                    // fra cache i stedet for å gjøre resourcePath/stat for alle PDF-er.
                                    const latestCache = pdfListCache.get(requestedNoteId);
                                    if (latestCache) {
                                        pdfListCache.set(requestedNoteId, { body, result: latestCache.result });
                                    }

                                    const savePromise = joplin.data.put(['notes', requestedNoteId], null, { body });
                                    const deletePromises = chosen.map(async file => {
                                        try {
                                            if (file.storageKey.startsWith('joplin-resource:')) {
                                                const resourceId = file.storageKey.substring('joplin-resource:'.length);
                                                await joplin.data.delete(['resources', resourceId]);
                                            } else if (file.path) {
                                                await fs.unlink(file.path);
                                            }
                                        } catch (error) {
                                            // Manglende/låste filer ignoreres med vilje.
                                            console.warn('PDFKommentar: Filen kunne ikke slettes og ignoreres:', file.name || file.path, error);
                                        }
                                    });
                                    await Promise.all([savePromise, Promise.all(deletePromises)]);

                                    return true;
                                } catch (error) {
                                    console.error('PDFKommentar: Sletting feilet:', error);
                                    return false;
                                }
                            })();

                            return {
                                type: 'pdfLinksDeletionCompleted',
                                success: deletionResult,
                                noteId: requestedNoteId,
                                removedLinks: requestedKeys.length,
                                pdfList: updatedPdfList,
                            };
                        }

                        if (message.type === 'replacePdfLink') {
                            const requestedNoteId = String(message.noteId || '');
                            const selectedStorageKey = String(message.storageKey || '');
                            const selectedNote = await joplin.workspace.selectedNote();
                            if (!requestedNoteId || !selectedNote || String(selectedNote.id) !== requestedNoteId) {
                                return { error: 'Notatet er endret. Avbryt og åpne «Bytt PDF» på nytt.' };
                            }
                            if (!selectedStorageKey) return { error: 'Ingen PDF-lenke er valgt.' };

                            const uiLanguage = String(await joplin.settings.value('uiLanguage') || 'en');
                            const filePickerLabels: { [language: string]: { title: string; buttonLabel: string; filterName: string } } = {
                                no: { title: 'Velg ny PDF-fil', buttonLabel: 'Velg PDF', filterName: 'PDF-filer' },
                                en: { title: 'Choose new PDF file', buttonLabel: 'Choose PDF', filterName: 'PDF files' },
                                de: { title: 'Neue PDF-Datei auswählen', buttonLabel: 'PDF auswählen', filterName: 'PDF-Dateien' },
                                fr: { title: 'Choisir un nouveau fichier PDF', buttonLabel: 'Choisir un PDF', filterName: 'Fichiers PDF' },
                                es: { title: 'Seleccionar un nuevo archivo PDF', buttonLabel: 'Seleccionar PDF', filterName: 'Archivos PDF' },
                                it: { title: 'Seleziona un nuovo file PDF', buttonLabel: 'Seleziona PDF', filterName: 'File PDF' },
                                da: { title: 'Vælg ny PDF-fil', buttonLabel: 'Vælg PDF', filterName: 'PDF-filer' },
                                sv: { title: 'Välj ny PDF-fil', buttonLabel: 'Välj PDF', filterName: 'PDF-filer' },
                                fi: { title: 'Valitse uusi PDF-tiedosto', buttonLabel: 'Valitse PDF', filterName: 'PDF-tiedostot' },
                                nl: { title: 'Nieuw PDF-bestand selecteren', buttonLabel: 'PDF selecteren', filterName: 'PDF-bestanden' },
                                pl: { title: 'Wybierz nowy plik PDF', buttonLabel: 'Wybierz PDF', filterName: 'Pliki PDF' },
                                pt: { title: 'Selecionar novo ficheiro PDF', buttonLabel: 'Selecionar PDF', filterName: 'Ficheiros PDF' },
                                uk: { title: 'Вибрати новий файл PDF', buttonLabel: 'Вибрати PDF', filterName: 'Файли PDF' },
                            };
                            const pickerLabels = filePickerLabels[uiLanguage] || filePickerLabels.en;
                            const chosenPaths = await joplin.views.dialogs.showOpenDialog({
                                title: pickerLabels.title,
                                buttonLabel: pickerLabels.buttonLabel,
                                properties: ['openFile'],
                                filters: [{ name: pickerLabels.filterName, extensions: ['pdf'] }],
                            } as any);
                            const newPath = chosenPaths && chosenPaths.length ? String(chosenPaths[0]) : '';
                            if (!newPath) return { cancelled: true };
                            if (!/\.pdf$/i.test(newPath)) return { error: 'Den valgte filen er ikke en PDF.' };
                            if (!await fs.pathExists(newPath)) return { error: 'Den valgte PDF-filen finnes ikke.' };
                            const newStat = await fs.stat(newPath);
                            if (!newStat.isFile()) return { error: 'Den valgte plasseringen er ikke en PDF-fil.' };

                            const currentList = await getSelectedNotePdfFiles(fs, requestedNoteId);
                            const selectedFile = currentList.files.find(file =>
                                normalizePdfStorageKey(file.storageKey) === normalizePdfStorageKey(selectedStorageKey)
                            );
                            if (!selectedFile) return { error: 'Den valgte PDF-lenken finnes ikke lenger i notatet.' };
                            const alreadyLinked = currentList.files.find(file =>
                                normalizePdfStorageKey(file.storageKey) === normalizePdfStorageKey(newPath) &&
                                file.documentId !== selectedFile.documentId
                            );
                            if (alreadyLinked) {
                                return { error: 'Den valgte PDF-filen er allerede lenket i notatet. Velg en annen fil for å beholde kommentarene adskilt.' };
                            }

                            const note = await joplin.data.get(['notes', requestedNoteId], { fields: ['id', 'body'] });
                            let body = String(note.body || '');
                            const links = findPdfLinks(body);
                            const selectedLink = links.find(link => {
                                const key = link.kind === 'resource'
                                    ? 'joplin-resource:' + link.value
                                    : convertFileUrlToPath(link.value);
                                return normalizePdfStorageKey(key) === normalizePdfStorageKey(selectedFile.storageKey);
                            });
                            if (!selectedLink) return { error: 'Fant ikke den valgte PDF-lenken i notatet.' };

                            const newUrl = toFileUrl(newPath);
                            const newLabel = getFileName(newPath)
                                .replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]').replace(/[\r\n]+/g, ' ');
                            let replacements = 0;
                            const markdownTargetPattern = /(\[)([^\]]*)(\]\s*\\?\(\s*)(file:\/\/\/[^\s)]+|:\/[0-9a-f]{32})(\s*\\?\))/gi;
                            body = body.replace(markdownTargetPattern, (whole, open, oldLabel, prefix, target, suffix) => {
                                let targetKey = '';
                                try {
                                    const resourceMatch = String(target).match(/^:\/([0-9a-f]{32})$/i);
                                    targetKey = resourceMatch ? 'joplin-resource:' + resourceMatch[1] : convertFileUrlToPath(String(target).replace(/[.,;!?]+$/, ''));
                                } catch (_) { return whole; }
                                if (normalizePdfStorageKey(targetKey) !== normalizePdfStorageKey(selectedFile.storageKey)) return whole;
                                replacements++;
                                return open + newLabel + prefix + newUrl + suffix;
                            });
                            // Eldre notater kan inneholde en rå file:///URL uten Markdown-klammer.
                            if (!replacements && selectedLink.kind === 'file') {
                                const rawPattern = /file:\/\/\/[^\s<>"')\]]+/gi;
                                body = body.replace(rawPattern, target => {
                                    try {
                                        if (normalizePdfStorageKey(convertFileUrlToPath(target.replace(/[.,;!?]+$/, ''))) !== normalizePdfStorageKey(selectedFile.storageKey)) return target;
                                        replacements++;
                                        return newUrl;
                                    } catch (_) { return target; }
                                });
                            }
                            if (!replacements) return { error: 'Fant ikke en utskiftbar Markdown-lenke for den valgte PDF-en. Notatet ble ikke endret.' };

                            // Behold DID: alle PDFK1-, PDFL1- og PDFH1-poster forblir knyttet til dokumentet.
                            const documentRecord = serializeDocumentRecord({
                                documentId: selectedFile.documentId,
                                filePath: newPath,
                                comments: [],
                            });
                            const escapedDid = selectedFile.documentId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                            const recordPattern = new RegExp('<!--PDFD1\|DID=' + escapedDid + '\|F=[A-Za-z0-9+/=]*-->', 'g');
                            if (recordPattern.test(body)) {
                                body = body.replace(recordPattern, documentRecord);
                            } else {
                                body = body.replace(/\s*$/, '') + '\n' + documentRecord;
                            }

                            const selectedAfterDialog = await joplin.workspace.selectedNote();
                            if (!selectedAfterDialog || String(selectedAfterDialog.id) !== requestedNoteId) {
                                return { error: 'Notatet ble endret under filvalget. Ingen endringer ble lagret.' };
                            }
                            await joplin.data.put(['notes', requestedNoteId], null, { body });
                            return {
                                type: 'pdfLinkReplaced',
                                path: newPath,
                                documentId: selectedFile.documentId,
                                replacements,
                            };
                        }

                        if (message.type === 'choosePdfImportFolder') {
                            // Bruk Joplins native fil-/mappevelger. child_process er ikke
                            // tilgjengelig i plugin-sandboxen.
                            const selectedPaths = await joplin.views.dialogs.showOpenDialog({
                                title: 'Velg mappen som inneholder PDF-filene',
                                buttonLabel: 'Velg mappe',
                                properties: ['openDirectory'],
                            } as any);
                            const selectedPath = selectedPaths && selectedPaths.length
                                ? String(selectedPaths[0])
                                : null;
                            return { type: 'pdfImportFolderSelected', path: selectedPath };
                        }

                        if (message.type === 'importPdfFolder') {
                            const folderId = String(message.folderId || '');
                            const rootPath = String(message.folderPath || '');
                            const recursiveFolders = message.recursiveFolders === true;
                            if (!folderId) return { error: 'Velg en notatbok først.' };
                            if (!rootPath || !await fs.pathExists(rootPath)) return { error: 'Velg en gyldig mappe.' };

                            const rootStat = await fs.stat(rootPath);
                            if (!rootStat.isDirectory()) return { error: 'Den valgte plasseringen er ikke en mappe.' };

                            const foldersWithPdfs: Array<{ name: string; files: Array<{ path: string; name: string }> }> = [];
                            const scanFolder = async (directory: string, recursive: boolean): Promise<void> => {
                                const entries = await fs.readdir(directory, { withFileTypes: true });
                                entries.sort((a: any, b: any) => a.name.localeCompare(b.name, 'no', { sensitivity: 'base' }));
                                const files: Array<{ path: string; name: string }> = [];
                                const subdirectories: string[] = [];
                                for (const entry of entries) {
                                    const fullPath = directory.replace(/[\\/]+$/, '') + '/' + entry.name;
                                    if (entry.isDirectory()) {
                                        if (recursive) subdirectories.push(fullPath);
                                    } else if (entry.isFile() && /\.pdf$/i.test(entry.name)) {
                                        files.push({ path: fullPath, name: entry.name });
                                    }
                                }
                                const normalized = directory.replace(/[\\/]+$/, '');
                                const name = normalized.split(/[\\/]/).pop() || normalized;
                                foldersWithPdfs.push({ name, files });
                                for (const child of subdirectories) await scanFolder(child, true);
                            };

                            await scanFolder(rootPath, recursiveFolders);
                            const totalFoundFiles = foldersWithPdfs.reduce((sum, folder) => sum + folder.files.length, 0);
                            if (!totalFoundFiles) {
                                return {
                                    type: 'pdfImportCompleted',
                                    count: 0,
                                    noteCount: 0,
                                    message: recursiveFolders
                                        ? 'Fant ingen PDF-filer i den valgte mappen eller undermappene.'
                                        : 'Fant ingen PDF-filer i den valgte mappen.',
                                };
                            }

                            const escapeLabel = (value: string) => value.replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]').replace(/[\r\n]+/g, ' ');
                            let totalFiles = 0;
                            let createdNotes = 0;
                            for (const folder of foldersWithPdfs) {
                                const lines = folder.files.map(file => '[' + escapeLabel(file.name) + '](' + toFileUrl(file.path) + ')');
                                const body = lines.length
                                    ? '## PDF-filer\n\n' + lines.join('\n')
                                    : '## PDF-filer\n\nIngen PDF-filer i denne mappen.';
                                await joplin.data.post(['notes'], null, {
                                    title: folder.name,
                                    parent_id: folderId,
                                    body,
                                });
                                totalFiles += folder.files.length;
                                createdNotes++;
                            }

                            return {
                                type: 'pdfImportCompleted',
                                count: totalFiles,
                                noteCount: createdNotes,
                                message: 'Opprettet ' + createdNotes + ' notater og importerte ' + totalFiles + ' PDF-filer.',
                            };
                        }

                        if (message.type === 'getPdfList') {
                            const requestSequence = ++pdfListRequestSequence;
                            const requestedNoteId = message.noteId ? String(message.noteId) : null;
                            const result = await getSelectedNotePdfFiles(fs, requestedNoteId || undefined);

                            // En nyere listeforespørsel har startet mens denne ventet.
                            if (requestSequence !== pdfListRequestSequence) {
                                return { type: 'pdfListStale', noteId: result.noteId };
                            }

                            // Ikke la resultat fra et tidligere notat oppdatere global tilstand.
                            const currentlySelectedNote = await joplin.workspace.selectedNote();
                            const currentlySelectedNoteId = currentlySelectedNote && currentlySelectedNote.id
                                ? String(currentlySelectedNote.id) : null;
                            if (requestSequence !== pdfListRequestSequence ||
                                currentlySelectedNoteId !== result.noteId ||
                                (requestedNoteId && requestedNoteId !== result.noteId)) {
                                return { type: 'pdfListStale', noteId: result.noteId };
                            }

                            // Kontroller om brukeren har byttet notat.
                            const noteChanged = activeNoteId !== result.noteId;

                            // Kontroller om den aktive PDF-en fremdeles er lenket
                            // i det valgte notatet.
                            const activePdfStillLinked =
                                !!activePdfPath &&
                                result.files.some(file =>
                                    normalizeFilePath(file.path) ===
                                    normalizeFilePath(activePdfPath as string)
                                );

                            // Nullstill aktiv PDF bare dersom:
                            // 1. Et annet notat er valgt.
                            // 2. Den aktive PDF-en ikke lenger finnes i notatet.
                            if (noteChanged || !activePdfStillLinked) {
                                activePdfPath = null;
                                activePdfDocumentId = null;
                                activePdfBuffer = null;
                                activePdfBufferRequestId = null;
                                activePdfFileSignature = null;
                                activePdfReadyForAnnotations = false;
                            }

                            activeNoteId = result.noteId;

                            // Oppdater listen utelukkende fra det valgte notatet.
                            activePdfFiles = result.files.map(file => ({
                                path: file.path,
                                storageKey: file.storageKey,
                                name: file.name,
                                documentId: file.documentId,
                            }));

                            return {
                                type: 'pdfList',
                                noteId: result.noteId,
                                noteTitle: result.noteTitle,
                                activePdfPath: activePdfPath,
                                crossLinkPending: pendingCrossPdfLink ? { sourceNoteId: pendingCrossPdfLink.sourceNoteId } : null,
                                files: result.files.map((file, index) => ({
                                    index,
                                    path: file.path,
                                    name: file.name,
                                    exists: file.exists,
                                    sizeMB: file.sizeMB,
                                })),
                            };
                        }

                        if (message.type === 'openPdf') {
                            const index = Number(message.index);
                            const requestId = String(message.requestId || '');
                            const requestedNoteId = String(message.noteId || '');
                            const requestedPath = String(message.path || '');

                            if (!requestId) {
                                return { error: 'Mangler forespørsels-ID for PDF.' };
                            }

                            if (
                                !Number.isInteger(index) ||
                                index < 0 ||
                                index >= activePdfFiles.length
                            ) {
                                return {
                                    error: 'Ugyldig PDF-valg.'
                                };
                            }

                            if (!requestedNoteId || requestedNoteId !== activeNoteId) {
                                return { error: 'Notatet er endret. Oppdater PDF-listen og velg dokumentet på nytt.' };
                            }

                            const selectedFile = requestedPath
                                ? activePdfFiles.find(file => normalizeFilePath(file.path) === normalizeFilePath(requestedPath))
                                : activePdfFiles[index];
                            if (!selectedFile) {
                                return { error: 'PDF-valget tilhører ikke lenger den aktive PDF-listen.' };
                            }

                            const noteBeforeOpen = await joplin.workspace.selectedNote();
                            if (!noteBeforeOpen || String(noteBeforeOpen.id) !== requestedNoteId || activeNoteId !== requestedNoteId) {
                                return { error: 'Notatet er endret. Oppdater PDF-listen og prøv igjen.' };
                            }

                            if (!await fs.pathExists(selectedFile.path)) {
                                return {
                                    error: 'PDF-filen finnes ikke lenger.',
                                };
                            }

                            // Navigasjonshistorikk er lagret per dokument-ID (DID).
                            // Historikken til andre PDF-er skal derfor beholdes; sletting her
                            // ville utløst en unødvendig full Markdown-oppdatering ved PDF-bytte.

                            // Ny forespørsel ugyldiggjør eventuelle eldre chunk-overføringer.
                            activePdfBufferRequestId = requestId;
                            activePdfBuffer = null;
                            activePdfFileSignature = null;
                            activePdfReadyForAnnotations = false;
                            activePdfPath = null;
                            activePdfDocumentId = null;

                            let stableRead;
                            try {
                                stableRead = await readStablePdfFile(fs, selectedFile.path, {
                                    maxAttempts: 3,
                                    retryDelayMs: 120,
                                });
                            } catch (readError) {
                                // En nyere åpning skal alltid vinne. Ikke vis en misvisende
                                // filendringsfeil fra en eldre, allerede foreldet forespørsel.
                                if (activePdfBufferRequestId !== requestId || activeNoteId !== requestedNoteId) {
                                    return { error: 'PDF-åpningen ble avbrutt av en nyere forespørsel.' };
                                }
                                if (readError && (readError as any).code === 'PDF_FILE_UNSTABLE') {
                                    return { error: 'PDF-filen er fortsatt i endring. Vent et øyeblikk og åpne den på nytt. Ingen kommentarer ble lagret.' };
                                }
                                throw readError;
                            }

                            const noteAfterRead = await joplin.workspace.selectedNote();
                            if (activePdfBufferRequestId !== requestId ||
                                activeNoteId !== requestedNoteId ||
                                !noteAfterRead || String(noteAfterRead.id) !== requestedNoteId) {
                                return { error: 'PDF-åpningen ble avbrutt av en nyere forespørsel.' };
                            }

                            activePdfBuffer = stableRead.buffer;
                            activePdfFileSignature = stableRead.signature;
                            activePdfPath = selectedFile.path;
                            activePdfDocumentId = selectedFile.documentId || null;

                            const totalChunks = Math.ceil(
                                activePdfBuffer.length / CHUNK_SIZE
                            );

                            let annotations: PdfAnnotation[] = [];
                            let areaLinks: PdfAreaLink[] = [];
                            let crossLinks: PdfCrossLink[] = [];
                            let diagramAreas: any[] = [];
                            let navigationHistory: {page:number;y:number;x:number}[] = [];
                            let navigationHistoryIndex = -1;

                            if (requestedNoteId) {
                                const note = await joplin.data.get(
                                    ['notes', requestedNoteId],
                                    { fields: ['id', 'body'] }
                                );

                                const data = readAnnotationData(
                                    note.body || ''
                                );
                                annotations = getAnnotationsForDocument(
                                    data,
                                    selectedFile.documentId
                                );
                                areaLinks = getPdfAreaLinks(note.body || '', selectedFile.documentId);
                                crossLinks = getPdfCrossLinks(note.body || '', selectedFile.documentId);
                                diagramAreas = getDiagramsForDocument(note.body || '', selectedFile.documentId);
                                const navigationUserData = await joplin.data.userDataGet(
                                    ModelType.Note,
                                    requestedNoteId,
                                    PDF_NAVIGATION_USER_DATA_KEY
                                );
                                const storedNavigation = getStoredPdfNavigationHistory(navigationUserData, selectedFile.documentId);
                                // Bakoverkompatibilitet: les gammel PDFH1 fra Markdown dersom
                                // denne PDF-en ennå ikke har historikk i note userData ennå.
                                const savedNavigation = storedNavigation || getPdfNavigationHistory(note.body || '', selectedFile.documentId);
                                navigationHistory = savedNavigation.history;
                                navigationHistoryIndex = savedNavigation.historyIndex;
                            }

                            const noteBeforeReady = await joplin.workspace.selectedNote();
                            if (activePdfBufferRequestId !== requestId ||
                                activeNoteId !== requestedNoteId ||
                                !noteBeforeReady || String(noteBeforeReady.id) !== requestedNoteId) {
                                return { error: 'PDF-åpningen ble avbrutt fordi notatet ble endret.' };
                            }

                            // Først nå regnes PDF-en som ferdig validert og klar for
                            // kommentarlagring. Delvis/avbrutt åpning gir aldri skrivetillatelse.
                            activePdfReadyForAnnotations = true;

                            return {
                                type: 'pdfReady',
                                requestId,
                                noteId: requestedNoteId,
                                name: selectedFile.name,
                                path: selectedFile.path,
                                documentId: selectedFile.documentId,
                                size: activePdfBuffer.length,
                                totalChunks,
                                chunkSize: CHUNK_SIZE,
                                annotations,
                                areaLinks,
                                crossLinks,
                                diagramAreas,
                                navigationHistory,
                                navigationHistoryIndex,
                            };
                        }

                        if (message.type === 'getPdfChunk') {
                            const requestId = String(message.requestId || '');

                            if (
                                !activePdfBuffer ||
                                !requestId ||
                                requestId !== activePdfBufferRequestId
                            ) {
                                return {
                                    error: 'PDF-overføringen er avbrutt eller erstattet av en nyere forespørsel.',
                                };
                            }

                            const index = Number(message.index);

                            const totalChunks = Math.ceil(
                                activePdfBuffer.length / CHUNK_SIZE
                            );

                            if (
                                !Number.isInteger(index) ||
                                index < 0 ||
                                index >= totalChunks
                            ) {
                                return {
                                    error: 'Ugyldig blokknummer.'
                                };
                            }

                            const start = index * CHUNK_SIZE;
                            const end = Math.min(
                                start + CHUNK_SIZE,
                                activePdfBuffer.length
                            );

                            const chunk = activePdfBuffer.subarray(start, end);

                            return {
                                type: 'pdfChunk',
                                index,
                                requestId,
                                data: chunk.toString('base64'),
                            };
                        }

                        if (message.type === 'savePdfNavigationHistory') {
                            if (!activeNoteId || !activePdfDocumentId) return { error:'Ingen aktiv PDF eller notat.' };
                            if (!Array.isArray(message.history)) return { error:'Ugyldig navigasjonshistorikk.' };

                            // Valider med samme regler som det gamle PDFH1-formatet.
                            // Selve historikken lagres i Joplins synkroniserte note userData,
                            // ikke i Markdown-body. Dermed blir ikke Markdown-visningen rendret på nytt.
                            serializePdfNavigationHistory(activePdfDocumentId, message.history, Number(message.historyIndex));

                            const history = message.history.slice(-10).map((item: any) => ({
                                page: Number(item.page),
                                y: Number(item.y),
                                x: Number(item.x),
                            }));
                            const historyIndex = Math.max(-1, Math.min(history.length - 1, Math.trunc(Number(message.historyIndex))));

                            let store: any = await joplin.data.userDataGet(
                                ModelType.Note,
                                activeNoteId,
                                PDF_NAVIGATION_USER_DATA_KEY
                            );
                            if (!store || typeof store !== 'object' || Array.isArray(store)) store = {};

                            store[activePdfDocumentId] = {
                                history,
                                historyIndex,
                                updatedAt: Date.now(),
                            };

                            // Begrens lagringen til de 100 sist brukte PDF-dokumentene.
                            const keys = Object.keys(store).sort((a, b) =>
                                Number(store[b] && store[b].updatedAt || 0) - Number(store[a] && store[a].updatedAt || 0)
                            );
                            for (const oldKey of keys.slice(100)) delete store[oldKey];

                            await joplin.data.userDataSet(
                                ModelType.Note,
                                activeNoteId,
                                PDF_NAVIGATION_USER_DATA_KEY,
                                store
                            );
                            return { type:'pdfNavigationHistorySaved' };
                        }

                        if (message.type === 'beginCrossPdfLink') {
                            if (!activeNoteId || !activePdfDocumentId || !activePdfPath) return { error: 'Ingen aktiv PDF eller notat.' };
                            const area = message.area || {};
                            const page = Number(area.page), x = Number(area.x), y = Number(area.y), width = Number(area.width), height = Number(area.height);
                            if (!Number.isInteger(page) || page < 1 || ![x,y,width,height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 || x+width > 1.001 || y+height > 1.001) return { error: 'Ugyldig kildeområde.' };
                            pendingCrossPdfLink = { sourceNoteId: activeNoteId, sourceDocumentId: activePdfDocumentId, sourcePath: activePdfPath, sourcePage: page, sourceX: x, sourceY: y, sourceW: width, sourceH: height };
                            return { type: 'crossPdfLinkPending' };
                        }

                        if (message.type === 'cancelCrossPdfLink') {
                            pendingCrossPdfLink = null;
                            return { type: 'crossPdfLinkCancelled' };
                        }

                        if (message.type === 'deleteCrossPdfLink') {
                            const linkId = String(message.linkId || '');
                            if (!/^[A-Za-z0-9_-]{1,128}$/.test(linkId)) return { error: 'Ugyldig krysslenke-ID.' };
                            if (!activeNoteId || !activePdfDocumentId) return { error: 'Ingen aktivt notat eller PDF.' };
                            const selected = await joplin.workspace.selectedNote();
                            if (!selected || String(selected.id) !== activeNoteId) return { error: 'Notatet er endret. Krysslenken ble ikke slettet.' };
                            const sourceNote = await joplin.data.get(['notes', activeNoteId], { fields: ['id', 'body'] });
                            const sourceBody = String(sourceNote.body || '');
                            const matches = getPdfCrossLinks(sourceBody, activePdfDocumentId).filter(item => item.id === linkId);
                            if (matches.length !== 1) return { error: matches.length ? 'Krysslenken finnes flere ganger i notatet.' : 'Krysslenken finnes ikke lenger i notatet.' };
                            const targetNoteId = matches[0].targetNoteId;
                            const targetNote = await joplin.data.get(['notes', targetNoteId], { fields: ['id', 'body'] });
                            const targetBody = String(targetNote.body || '');
                            const targetMatches = splitPdfMetadataLines(targetBody).filter(line => line.startsWith('<!--PDFX1|') && line.indexOf('|ID=' + linkId + '|') >= 0);
                            if (targetMatches.length !== 1) return { error: targetMatches.length ? 'Målnotatet inneholder flere poster for krysslenken.' : 'Det tilhørende målområdet finnes ikke lenger.' };
                            const escapedId = linkId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                            const recordPattern = new RegExp('^<!--PDFX1\\|DID=[A-Za-z0-9_-]{1,128}\\|ID=' + escapedId + '\\|[^\\r\\n]*-->\\r?\\n?', 'gm');
                            const updatedSource = sourceBody.replace(recordPattern, '');
                            const updatedTarget = targetBody.replace(recordPattern, '');
                            if (updatedSource === sourceBody || updatedTarget === targetBody) return { error: 'Begge områdene kunne ikke identifiseres sikkert. Ingen endringer ble gjort.' };
                            await joplin.data.put(['notes', targetNoteId], null, { body: updatedTarget });
                            await joplin.data.put(['notes', activeNoteId], null, { body: updatedSource });
                            return { type: 'crossPdfLinkDeleted', linkId: linkId };
                        }

                        if (message.type === 'completeCrossPdfLink') {
                            if (!pendingCrossPdfLink) return { error: 'Fant ingen ventende kilde. Start Krysslenke på nytt.' };
                            if (!activeNoteId || !activePdfDocumentId || !activePdfPath) return { error: 'Ingen aktiv mål-PDF eller notat.' };
                            const targetNoteId = activeNoteId;
                            const targetDocumentId = activePdfDocumentId;
                            const targetPath = activePdfPath;
                            if (targetNoteId === pendingCrossPdfLink.sourceNoteId) return { error: 'Åpne et annet Joplin-notat før du markerer målområdet.' };
                            const area = message.area || {};
                            const page = Number(area.page), x = Number(area.x), y = Number(area.y), width = Number(area.width), height = Number(area.height);
                            if (!Number.isInteger(page) || page < 1 || ![x,y,width,height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 || x+width > 1.001 || y+height > 1.001) return { error: 'Ugyldig målområde.' };
                            const source = pendingCrossPdfLink;
                            const link: PdfCrossLink = { id: 'xlnk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,10), targetNoteId: targetNoteId, targetDocumentId: targetDocumentId, targetPath: targetPath, sourcePage: source.sourcePage, sourceX: source.sourceX, sourceY: source.sourceY, sourceW: source.sourceW, sourceH: source.sourceH, targetPage: page, targetX: x, targetY: y, targetW: width, targetH: height };
                            const sourceNote = await joplin.data.get(['notes', source.sourceNoteId], { fields: ['id', 'body'] });
                            const sourceBody = String(sourceNote.body || '');
                            parseFlatMarkdownRecords(sourceBody);
                            const sourceLine = serializePdfCrossLink(source.sourceDocumentId, link);
                            const sourceUpdated = sourceBody + (sourceBody && !/(\r\n|\n|\r)$/.test(sourceBody) ? '\n' : '') + sourceLine + '\n';

                            // Lagre også en omvendt post i målnotatet. Begge markerte
                            // områder blir dermed klikkbare og navigerer til hverandre.
                            const targetNote = await joplin.data.get(['notes', targetNoteId], { fields: ['id', 'body'] });
                            const targetBody = String(targetNote.body || '');
                            parseFlatMarkdownRecords(targetBody);
                            const reverseLink: PdfCrossLink = { id: link.id, targetNoteId: source.sourceNoteId, targetDocumentId: source.sourceDocumentId, targetPath: source.sourcePath, sourcePage: page, sourceX: x, sourceY: y, sourceW: width, sourceH: height, targetPage: source.sourcePage, targetX: source.sourceX, targetY: source.sourceY, targetW: source.sourceW, targetH: source.sourceH };
                            const targetLine = serializePdfCrossLink(targetDocumentId, reverseLink);
                            const targetUpdated = targetBody + (targetBody && !/(\r\n|\n|\r)$/.test(targetBody) ? '\n' : '') + targetLine + '\n';

                            await joplin.data.put(['notes', source.sourceNoteId], null, { body: sourceUpdated });
                            await joplin.data.put(['notes', targetNoteId], null, { body: targetUpdated });
                            pendingCrossPdfLink = null;
                            return { type: 'crossPdfLinkSaved', link: link };
                        }

                        if (message.type === 'openCrossPdfLinkTarget') {
                            const noteId = String(message.noteId || '');
                            if (!/^[A-Za-z0-9_-]{1,256}$/.test(noteId)) return { error: 'Ugyldig målnotat.' };
                            await joplin.commands.execute('openNote', noteId);
                            return { type: 'crossPdfLinkTargetOpened', noteId };
                        }

                        if (message.type === 'savePdfAreaLinks') {
                            if (!activeNoteId || !activePdfDocumentId) return { error: 'Ingen aktiv PDF eller notat.' };
                            if (!Array.isArray(message.links)) return { error: 'Ugyldig lenkeliste.' };
                            const note = await joplin.data.get(['notes', activeNoteId], { fields: ['id', 'body'] });
                            const body = String(note.body || '');
                            parseFlatMarkdownRecords(body); // valider alle eksisterende poster før oppdatering
                            getPdfAreaLinks(body, activePdfDocumentId); // valider eksisterende lenkeposter før oppdatering
                            const next = message.links.map((item: any) => ({
                                id: String(item.id || ''), sourcePage: Number(item.sourcePage), sourceX: Number(item.sourceX), sourceY: Number(item.sourceY), sourceW: Number(item.sourceW), sourceH: Number(item.sourceH),
                                targetPage: Number(item.targetPage), targetX: Number(item.targetX), targetY: Number(item.targetY), targetW: Number(item.targetW), targetH: Number(item.targetH),
                            }));
                            const ids = new Set<string>();
                            const records = next.map(item => { if (ids.has(item.id)) throw new Error('Duplikat lenke-ID.'); ids.add(item.id); return serializePdfAreaLink(activePdfDocumentId!, item); });
                            const lines = body.split(/(\r\n|\n|\r)/);
                            const out: string[] = []; const seen = new Set<string>();
                            for (let i=0;i<lines.length;i+=2) {
                                const line=lines[i], ending=lines[i+1] || '';
                                const m=line.match(/^<!--PDFL1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|/);
                                if (m && m[1] === activePdfDocumentId) { const idx=next.findIndex(x=>x.id===m[2]); if(idx>=0){ if(!seen.has(m[2])){out.push(records[idx],ending);seen.add(m[2]);} } else { /* fjernet lenke */ } continue; }
                                out.push(line,ending);
                            }
                            const additions=next.filter(x=>!seen.has(x.id)).map(x=>serializePdfAreaLink(activePdfDocumentId!,x));
                            const hasDocumentRecord = body.indexOf('<!--PDFD1|DID=' + activePdfDocumentId + '|') >= 0;
                            if (!hasDocumentRecord) { const activeFile=activePdfFiles.find(file=>file.path===activePdfPath); const storedPath=activeFile ? (activeFile.storageKey || activeFile.path) : (activePdfPath || ''); additions.unshift(serializeDocumentRecord({documentId:activePdfDocumentId!,filePath:storedPath,comments:[]})); }
                            let updated=out.join(''); if(additions.length) updated += (updated && !/(\r\n|\n|\r)$/.test(updated) ? '\n' : '') + additions.join('\n') + '\n';
                            if(updated!==body) await joplin.data.put(['notes',activeNoteId],null,{body:updated});
                            return { type:'pdfAreaLinksSaved', links:next };
                        }

                        if (message.type === 'openDiagramEditor') {
                            const diagramId = String(message.id || '');
                            if (!/^[A-Za-z0-9_-]{1,128}$/.test(diagramId)) return { error: 'Ugyldig diagram-ID.' };
                            const selected = await joplin.workspace.selectedNote();
                            if (!selected || !activeNoteId || String(selected.id) !== activeNoteId || !activePdfDocumentId) return { error: 'Velg notatet med den tilhørende åpne PDF-en.' };
                            const note = await joplin.data.get(['notes', activeNoteId], { fields: ['id', 'body'] });
                            const body = String(note.body || '');
                            const matches: RegExpExecArray[] = [];
                            const pattern = /^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/gm;
                            let match: RegExpExecArray | null;
                            while ((match = pattern.exec(body)) !== null) {
                                if (match[1] === activePdfDocumentId && match[2] === diagramId) matches.push(match);
                            }
                            if (matches.length !== 1) return { error: matches.length ? 'Diagrammet finnes flere ganger i notatet.' : 'Diagrammet finnes ikke lenger i notatet.' };
                            let diagram: any;
                            try { diagram = JSON.parse(Buffer.from(matches[0][3], 'base64').toString('utf8')); }
                            catch (_) { return { error: 'Diagramdataene er ugyldige.' }; }
                            return { id: diagramId, documentId: activePdfDocumentId, noteId: activeNoteId, isNew: false, diagram };
                        }

                        if (message.type === 'createDiagram') {
                            const selected = await joplin.workspace.selectedNote();
                            if (!selected || !activeNoteId || String(selected.id) !== activeNoteId) return { error: 'Velg et notat med en åpen PDF før du oppretter et diagram.' };
                            if (!activePdfDocumentId) return { error: 'Åpne en PDF før du oppretter et diagram.' };
                            const area = message.pdfArea;
                            if (!area || !Number.isInteger(area.page) || area.page < 1 || ![area.x,area.y,area.width,area.height].every((v:any)=>Number.isFinite(Number(v))) || area.x < 0 || area.y < 0 || area.width <= 0 || area.height <= 0 || area.x + area.width > 1.001 || area.y + area.height > 1.001) return { error: 'Diagramområdet er ugyldig.' };
                            return { id: createDocumentId().replace(/^pdf_/, 'diag_'), documentId: activePdfDocumentId, noteId: activeNoteId, isNew: true, diagram: { version: 1, pdfArea: { page: area.page, x: area.x, y: area.y, width: area.width, height: area.height }, nodes: [], edges: [] } };
                        }

                        if (message.type === 'deleteDiagram') {
                            const id = String(message.id || '');
                            const documentId = String(message.documentId || '');
                            const noteId = String(message.noteId || '');
                            if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !/^[A-Za-z0-9_-]{1,128}$/.test(documentId) || !noteId) return { error: 'Ugyldig diagramreferanse.' };
                            const selected = await joplin.workspace.selectedNote();
                            if (!selected || String(selected.id) !== noteId) return { error: 'Notatet er endret. Diagrammet ble ikke slettet.' };
                            const note = await joplin.data.get(['notes', noteId], { fields: ['id', 'body'] });
                            const body = String(note.body || '');
                            const parts = body.split(/(\r\n|\n|\r)/);
                            const matches: number[] = [];
                            for (let i = 0; i < parts.length; i += 2) {
                                const m = parts[i].match(/^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/);
                                if (m && m[1] === documentId && m[2] === id) matches.push(i);
                            }
                            if (matches.length !== 1) return { error: matches.length ? 'Diagrammet finnes flere ganger. Ingen data ble slettet.' : 'Diagrammet finnes ikke lenger i notatet.' };
                            parts.splice(matches[0], 2);
                            const updated = parts.join('');
                            if (updated !== body) await joplin.data.put(['notes', noteId], null, { body: updated });
                            return { type: 'diagramDeleted', id: id };
                        }

                        if (message.type === 'saveDiagram') {
                            const id = String(message.id || '');
                            const documentId = String(message.documentId || '');
                            const noteId = String(message.noteId || activeNoteId || '');
                            const diagram = message.diagram;
                            if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !/^[A-Za-z0-9_-]{1,128}$/.test(documentId)) return { error: 'Ugyldig diagram- eller dokument-ID.' };
                            if (!diagram || diagram.version !== 1 || !Array.isArray(diagram.nodes) || !Array.isArray(diagram.edges) || diagram.nodes.length > 150 || diagram.edges.length > 400) return { error: 'Diagrammet har ugyldig struktur eller for mange figurer/koblinger.' };
                            if (diagram.pdfArea) { const area = diagram.pdfArea; if (!Number.isInteger(area.page) || area.page < 1 || ![area.x,area.y,area.width,area.height].every((v:any)=>Number.isFinite(Number(v))) || area.x < 0 || area.y < 0 || area.width <= 0 || area.height <= 0 || area.x + area.width > 1.001 || area.y + area.height > 1.001) return { error: 'Diagramområdet har ugyldige koordinater.' }; }
                            const allowedShapes = new Set(['process','rounded','decision','terminator','parallelogram','document','database','cylinder','manual','cloud','text']);
                            const nodeIds = new Set<string>();
                            for (const node of diagram.nodes) {
                                if (!node || typeof node.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(node.id) || nodeIds.has(node.id) || !allowedShapes.has(String(node.type)) || ![node.x,node.y,node.w,node.h].every((v:any) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 20000) || String(node.text || '').length > 1000) return { error: 'En figur inneholder ugyldige data.' };
                                nodeIds.add(node.id);
                            }
                            for (const edge of diagram.edges) if (!edge || !nodeIds.has(String(edge.from)) || !nodeIds.has(String(edge.to)) || edge.from === edge.to || String(edge.label || '').length > 200) return { error: 'En kobling peker til en figur som ikke finnes.' };
                            const selected = await joplin.workspace.selectedNote();
                            if (!selected || String(selected.id) !== noteId) return { error: 'Notatet er endret. Diagrammet ble ikke lagret.' };
                            const note = await joplin.data.get(['notes', noteId], { fields: ['id','body'] });
                            const body = String(note.body || '');
                            const bodyParts = body.split(/(\r\n|\n|\r)/);
                            const lines = bodyParts.filter((part, index) => index % 2 === 0);
                            const markerPrefix = '<!--PDFG1|DID=';
                            const matching = lines.filter(line => { const m=line.match(/^<!--PDFG1\|DID=([A-Za-z0-9_-]{1,128})\|ID=([A-Za-z0-9_-]{1,128})\|DATA=([A-Za-z0-9+/=]*)-->$/); return m && m[2] === id; });
                            if (matching.length > 1) return { error: 'Duplikat diagram-ID i notatet. Ingen data ble endret.' };
                            if (matching.length && !matching[0].startsWith(markerPrefix + documentId + '|')) return { error: 'Diagrammets dokumenttilknytning er endret. Ingen data ble endret.' };
                            const isNew = message.isNew === true;
                            if (isNew && matching.length) return { error: 'Diagram-ID finnes allerede. Opprett diagrammet på nytt.' };
                            if (!isNew) {
                                if (!matching.length || !message.originalDiagram || !Array.isArray(message.originalDiagram.nodes) || !Array.isArray(message.originalDiagram.edges)) return { error: 'Diagrammet er fjernet eller endret siden editoren ble åpnet. Last notatet på nytt.' };
                                const originalRecord = serializeDiagramRecord(documentId, id, message.originalDiagram);
                                if (matching[0] !== originalRecord) return { error: 'Diagrammet er endret i notatet siden editoren ble åpnet. Dine endringer ble ikke skrevet over.' };
                            }
                            const serialized = serializeDiagramRecord(documentId, id, diagram);
                            let updated;
                            if (matching.length) {
                                let replaced = false;
                                updated = bodyParts.map((part, index) => {
                                    if (index % 2 === 0 && part === matching[0] && !replaced) { replaced = true; return serialized; }
                                    return part;
                                }).join('');
                            } else updated = body + (body && !/(\r\n|\n|\r)$/.test(body) ? '\n' : '') + serialized + '\n';
                            const sortedDiagramBody = sortMarkdownCommentRecords(updated).body;
                            if (sortedDiagramBody !== body) await joplin.data.put(['notes', noteId], null, { body: sortedDiagramBody });
                            return { type: 'diagramSaved', id };
                        }

                        if (message.type === 'saveAnnotations') {
                            if (!activeNoteId || !activePdfPath || !activePdfDocumentId ||
                                !activePdfBuffer || !activePdfBufferRequestId || !activePdfFileSignature ||
                                !activePdfReadyForAnnotations) {
                                return {
                                    error: 'PDF-en er ikke sikkert lastet. Ingen kommentaropplysninger ble endret.',
                                };
                            }

                            // En PDF som mangler eller er erstattet etter åpning, skal aldri
                            // kunne utløse lagring fra en tom eller foreldet visertilstand.
                            if (!await fs.pathExists(activePdfPath)) {
                                return { error: 'PDF-filen er ikke tilgjengelig. Alle kommentarer er beholdt uendret.' };
                            }
                            const currentPdfStat = await fs.stat(activePdfPath);
                            const currentPdfSignature = getPdfFileSignature(currentPdfStat);
                            if (currentPdfSignature !== activePdfFileSignature) {
                                return { error: 'PDF-filen er endret eller erstattet siden den ble åpnet. Ingen kommentaropplysninger ble endret. Åpne PDF-en på nytt før du lagrer.' };
                            }
                            const currentlySelectedNote = await joplin.workspace.selectedNote();
                            if (!currentlySelectedNote || String(currentlySelectedNote.id) !== activeNoteId) {
                                return { error: 'Et annet notat er valgt. Kommentarene ble ikke lagret eller endret.' };
                            }

                            const annotations = validateAnnotations(
                                message.annotations
                            );
                            const deletedAnnotationIds = message.deletedAnnotationIds === undefined
                                ? []
                                : message.deletedAnnotationIds;
                            if (!Array.isArray(deletedAnnotationIds) || deletedAnnotationIds.some((id: any) =>
                                typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)
                            )) {
                                return { error: 'Ugyldig eksplisitt sletteforespørsel. Ingen data ble endret.' };
                            }
                            const deletedIds = new Set<string>(deletedAnnotationIds);
                            if (deletedIds.size !== deletedAnnotationIds.length) {
                                return { error: 'Dupliserte kommentar-ID-er i sletteforespørselen. Ingen data ble endret.' };
                            }

                            const note = await joplin.data.get(
                                ['notes', activeNoteId],
                                { fields: ['id', 'body'] }
                            );

                            const body = note.body || '';
                            const data = readAnnotationData(body);

                            let entry = findPdfEntryByDocumentId(data, activePdfDocumentId);
                            const previousComments = entry && Array.isArray(entry.comments)
                                ? entry.comments.slice()
                                : [];
                            const previousCommentIds = new Set(
                                previousComments.map(comment => String(comment.id))
                            );
                            for (const deletedId of deletedIds) {
                                if (!previousCommentIds.has(deletedId)) {
                                    return { error: 'Kommentaren som skulle slettes finnes ikke lenger i Markdown. Ingen data ble endret.' };
                                }
                            }

                            if (!entry) {
                                entry = {
                                    documentId: activePdfDocumentId,
                                    filePath: (activePdfFiles.find(file => file.path === activePdfPath) || {}).storageKey || activePdfPath,
                                    comments: [],
                                };

                                data.pdfs.push(entry);
                            }

                            entry.filePath = (activePdfFiles.find(file => file.path === activePdfPath) || {}).storageKey || activePdfPath;

                            // Visertilstanden er et øyeblikksbilde, ikke en autoritativ sletteliste.
                            // Behold derfor alle eksisterende Markdown-kommentarer som ikke er
                            // eksplisitt slettet av brukeren. Oppdater bare ID-er som faktisk
                            // finnes i innkommende data, og legg til nye ID-er separat.
                            const incomingById = new Map<string, PdfAnnotation>(annotations.map(comment => [String(comment.id), comment] as [string, PdfAnnotation]));
                            const mergedComments: PdfAnnotation[] = [];
                            for (const oldComment of previousComments) {
                                const oldId = String(oldComment.id);
                                if (deletedIds.has(oldId)) continue;
                                mergedComments.push(incomingById.get(oldId) || oldComment);
                            }
                            for (const incomingComment of annotations) {
                                if (!previousCommentIds.has(String(incomingComment.id)) &&
                                    !deletedIds.has(String(incomingComment.id))) {
                                    mergedComments.push(incomingComment);
                                }
                            }
                            entry.comments = mergedComments;

                            let updatedBody =
                                updateNoteBodyWithAnnotations(body, data);

                            // Sorter automatisk bare når denne lagringen faktisk introduserer
                            // en ny kommentar. Redigering og sletting skal ikke flytte blokker.
                            const hasNewComment = annotations.some(
                                annotation => !previousCommentIds.has(String(annotation.id))
                            );
                            if (hasNewComment) {
                                const sorted = sortMarkdownCommentRecords(updatedBody);
                                if (sorted.changed) updatedBody = sorted.body;
                            }

                            // Ikke skriv notatet dersom journalen allerede er identisk.
                            // Dette hindrer unødvendige note-change-events og dupliserte lagringsrunder.
                            if (updatedBody !== body) {
                                await joplin.data.put(
                                    ['notes', activeNoteId],
                                    null,
                                    { body: updatedBody }
                                );
                            }

                            return {
                                type: 'annotationsSaved',
                                annotations: entry.comments,
                            };
                        }

                        return {
                            error: 'Ukjent meldingstype.'
                        };

                    } catch (error) {
                        console.error(
                            'PDFKommentar: Panelmelding feilet:',
                            error
                        );

                        return {
                            error: String(error)
                        };
                    }
                }
            );

            // -----------------------------------------------------
            // Last PDF.js, Tesseract og viserskript i riktig rekkefølge
            // -----------------------------------------------------

            // -----------------------------------------------------
            // KaTeX – lokal formelrendering
            // -----------------------------------------------------

            await joplin.views.panels.addScript(
                panelHandle,
                'assets/katex/katex.min.js'
            );

            console.info(
                'PDFKommentar: KaTeX er lastet.'
            );

            await joplin.views.panels.addScript(
                panelHandle,
                'assets/pdf.js'
            );

            await joplin.views.panels.addScript(
                panelHandle,
                'assets/pdf.worker.js'
            );

            // Tesseract.js – lokal versjon
            await joplin.views.panels.addScript(
                panelHandle,
                'assets/tesseract/tesseract.min.js'
            );

            console.info(
                'PDFKommentar: Tesseract-skriptet er sendt til panelet.'
            );

            // Språkmodulen lastes før PDF-viseren og oversetter også dynamisk opprettede tekster.
            await joplin.views.panels.addScript(panelHandle, 'localization.js');

            // PDF-viseren lastes sist
            await joplin.views.panels.addScript(
                panelHandle,
                'pdfViewer.js'
            );

            // Diagrameksport-parseren lastes før editoren som bruker den.
            await joplin.views.panels.addScript(panelHandle, 'diagramExport.js');

            // Diagrameditor er en separat modul og lastes etter eksport-parseren.
            await joplin.views.panels.addScript(panelHandle, 'diagramEditor.js');

            // Oppdater PDF-listen når valgt notat endres eller innholdet lagres.
            // Dette henter bare lenker og filmetadata; PDF-dokumenter åpnes ikke automatisk.
            let noteRefreshTimer: ReturnType<typeof setTimeout> | null = null;
            let noteRefreshSequence = 0;

            const schedulePdfListRefresh = () => {
                noteRefreshSequence++;
                const sequence = noteRefreshSequence;

                if (noteRefreshTimer) {
                    clearTimeout(noteRefreshTimer);
                }

                noteRefreshTimer = setTimeout(async () => {
                    if (sequence !== noteRefreshSequence || !panelHandle) {
                        return;
                    }

                    try {
                        const selected = await joplin.workspace.selectedNote();

                        if (!selected) {
                            await joplin.views.panels.postMessage(panelHandle, {
                                type: 'refreshPdfList'
                            });
                            return;
                        }

                        await joplin.views.panels.postMessage(panelHandle, {
                            type: 'refreshPdfList',
                            noteId: selected.id
                        });

                    } catch (error) {
                        console.error(
                            'PDFKommentar: Kunne ikke oppdatere PDF-listen etter notatendring:',
                            error
                        );
                    }
                }, 250);
            };

            await joplin.workspace.onNoteSelectionChange(() => {
                schedulePdfListRefresh();
            });

            await joplin.workspace.onNoteChange(() => {
                schedulePdfListRefresh();
            });

            // -----------------------------------------------------
            // Menyvalg for å vise/skjule PDF-panelet
            // -----------------------------------------------------

            await joplin.commands.register({
                name: 'pdfKommentarOpenViewer',
                label: 'PDFKommentar',

                execute: async () => {
                    if (!panelHandle) {
                        await joplin.views.dialogs.showMessageBox(
                            'PDF-panelet er ikke tilgjengelig.'
                        );

                        return;
                    }

                    try {
                        if (panelVisible) {
                            await joplin.views.panels.hide(panelHandle);
                            panelVisible = false;

                            console.info(
                                'PDFKommentar: PDF-panelet er skjult.'
                            );

                        } else {
                            await joplin.views.panels.show(panelHandle);
                            panelVisible = true;

                            joplin.views.panels.postMessage(
                                panelHandle,
                                { type: 'refresh' }
                            );

                            console.info(
                                'PDFKommentar: PDF-panelet er åpnet.'
                            );
                        }

                    } catch (error) {
                        console.error(
                            'PDFKommentar: Kunne ikke endre panelvisning:',
                            error
                        );

                        await joplin.views.dialogs.showMessageBox(
                            'Kunne ikke vise eller skjule PDF-panelet:\n\n' +
                            String(error)
                        );
                    }
                },
            });

            await joplin.views.menuItems.create(
                'pdfKommentarOpenViewerMenu',
                'pdfKommentarOpenViewer',
                MenuItemLocation.Tools
            );

            console.info(
                'PDFKommentar: Skanner, PDF-panel og kommentarer er registrert.'
            );

        } catch (error) {
            console.error(
                'PDFKommentar: Oppstartsfeil:',
                error
            );

            await joplin.views.dialogs.showMessageBox(
                'PDFKommentar kunne ikke starte:\n\n' + String(error)
            );
        }
    },
});

