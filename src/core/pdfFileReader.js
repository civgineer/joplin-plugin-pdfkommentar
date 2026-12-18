'use strict';

/**
 * Read a PDF only after its filesystem identity and content metadata remain
 * stable for the duration of the read. Some Windows sync/preview/antivirus
 * services briefly update file metadata while a PDF is first accessed.
 * Retry those transient windows instead of failing the first open.
 */
function getPdfFileSignature(stat) {
    return [stat.size, stat.mtimeMs, stat.dev, stat.ino].join(':');
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function readStablePdfFile(fs, filePath, options) {
    const settings = Object.assign({ maxAttempts: 3, retryDelayMs: 120 }, options || {});
    let lastSignature = null;

    for (let attempt = 0; attempt < settings.maxAttempts; attempt++) {
        const before = await fs.stat(filePath);
        const buffer = await fs.readFile(filePath);
        const after = await fs.stat(filePath);
        const beforeSignature = getPdfFileSignature(before);
        const afterSignature = getPdfFileSignature(after);
        lastSignature = afterSignature;

        if (beforeSignature === afterSignature) {
            return { buffer, signature: afterSignature, stat: after };
        }

        if (attempt + 1 < settings.maxAttempts && settings.retryDelayMs > 0) {
            await wait(settings.retryDelayMs);
        }
    }

    const error = new Error('PDF-filen er fortsatt i endring etter flere leseforsøk.');
    error.code = 'PDF_FILE_UNSTABLE';
    error.signature = lastSignature;
    throw error;
}

module.exports = { getPdfFileSignature, readStablePdfFile };
