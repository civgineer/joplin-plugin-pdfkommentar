'use strict';

/**
 * Pure path and document-identity helpers used by the Joplin host process.
 * Keep this module independent of Joplin APIs so it can be tested in Node.
 * The browser-side PDF viewer retains its own normalizer because it is loaded
 * as a standalone panel asset in a separate runtime context.
 */

/** Convert a local path to a file:// URL while preserving Windows drive syntax. */
function toFileUrl(filePath) {
    const normalized = String(filePath || '').replace(/\\/g, '/');
    const encoded = normalized
        .split('/')
        .map((part, index) => {
            if (index === 0 && part === '') return '';
            return index === 0 && /^[A-Za-z]:$/.test(part)
                ? part
                : encodeURIComponent(part);
        })
        .join('/');

    return normalized.startsWith('/')
        ? 'file://' + encoded
        : 'file:///' + encoded;
}

/** Convert a local file URL to the Windows-style path used by this plugin. */
function convertFileUrlToPath(fileUrl) {
    let url;
    try {
        url = new URL(String(fileUrl || ''));
    } catch (_) {
        throw new Error('Ugyldig filadresse.');
    }
    if (url.protocol !== 'file:') throw new Error('Ugyldig filadresse.');

    let filePath;
    try {
        filePath = decodeURIComponent(url.pathname);
    } catch (_) {
        throw new Error('Ugyldig filadresse.');
    }
    if (/^\/[A-Za-z]:/.test(filePath)) filePath = filePath.substring(1);
    return filePath.replace(/\//g, '\\');
}

/** Return the final path segment for both Windows and POSIX paths/URLs. */
function getFileName(filePath) {
    const parts = String(filePath || '').split(/[\\/]/);
    return parts[parts.length - 1] || filePath;
}

/** Canonical comparison key. Preserve the plugin's established semantics. */
function normalizeFilePath(filePath) {
    return String(filePath || '').replace(/\//g, '\\').toLowerCase();
}

/** Stable ID derived from the normalized path. Do not change without migration. */
function stableDocumentId(filePath) {
    const value = normalizeFilePath(filePath);
    let hash1 = 2166136261;
    let hash2 = 5381;
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        hash1 ^= code;
        hash1 = Math.imul(hash1, 16777619);
        hash2 = Math.imul(hash2, 33) ^ code;
    }
    return 'pdf_' + (hash1 >>> 0).toString(36) + '_' + (hash2 >>> 0).toString(36);
}

module.exports = {
    toFileUrl,
    convertFileUrlToPath,
    getFileName,
    normalizeFilePath,
    stableDocumentId,
};
