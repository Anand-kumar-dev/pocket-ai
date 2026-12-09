/**
 * Vector math and SQLite FTS5 query sanitization utilities.
 */

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < len; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function encodeEmbeddingBlob(embedding: readonly number[]): Uint8Array {
  const floatArray = new Float32Array(embedding);
  return new Uint8Array(floatArray.buffer);
}

export function decodeEmbeddingBlob(blob: Uint8Array | null | undefined): number[] | null {
  if (!blob || blob.byteLength === 0 || blob.byteLength % 4 !== 0) {
    return null;
  }
  const view = new Float32Array(blob.buffer, blob.byteOffset, blob.byteLength / 4);
  return Array.from(view);
}

/**
 * Converts free-form user input into a safe FTS5 prefix OR query so punctuation
 * or reserved keywords never raise SQLite FTS5 syntax errors.
 */
export function sanitizeFtsQuery(raw: string): string {
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && token !== 'and' && token !== 'or' && token !== 'not');

  if (tokens.length === 0) return '';
  return tokens.map((token) => `"${token}"*`).join(' OR ');
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
