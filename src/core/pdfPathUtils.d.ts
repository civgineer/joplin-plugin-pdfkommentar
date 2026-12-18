/** Pure path and stable document-identity helpers shared by the host process. */
export function toFileUrl(filePath: string): string;
export function convertFileUrlToPath(fileUrl: string): string;
export function getFileName(filePath: string): string;
export function normalizeFilePath(filePath: string): string;
/** Stable persisted identity. Do not change the hash algorithm without migration. */
export function stableDocumentId(filePath: string): string;
