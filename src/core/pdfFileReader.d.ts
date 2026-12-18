export interface StablePdfReadResult {
    buffer: Buffer;
    signature: string;
    stat: any;
}

export function getPdfFileSignature(stat: any): string;
export function readStablePdfFile(
    fs: any,
    filePath: string,
    options?: { maxAttempts?: number; retryDelayMs?: number }
): Promise<StablePdfReadResult>;
