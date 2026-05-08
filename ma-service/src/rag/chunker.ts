import { v4 as uuidv4 } from 'uuid';

export interface ChunkMetadata {
  chunkId: string;
  sourceId: string;
  chunkIndex: number;
  text: string;
  charStart: number;
  charEnd: number;
}

const APPROX_CHARS_PER_TOKEN = 4;
const DEFAULT_CHUNK_TOKENS = 512;  // ≈ 2048 chars
const DEFAULT_OVERLAP_TOKENS = 50; // ≈ 200 chars

export class Chunker {
  // ── chunk ───────────────────────────────────────────────────────────────────
  chunk(
    text: string,
    chunkSize: number = DEFAULT_CHUNK_TOKENS,
    overlap: number = DEFAULT_OVERLAP_TOKENS,
  ): string[] {
    const chunkChars = chunkSize * APPROX_CHARS_PER_TOKEN;
    const overlapChars = overlap * APPROX_CHARS_PER_TOKEN;

    if (text.length <= chunkChars) {
      return [text];
    }

    const chunks: string[] = [];
    let start = 0;

    while (start < text.length) {
      const end = Math.min(start + chunkChars, text.length);
      chunks.push(text.slice(start, end));
      if (end === text.length) break;
      // Slide forward by (chunkChars - overlapChars) so the next chunk
      // re-includes the last overlapChars characters of the current chunk.
      start += chunkChars - overlapChars;
    }

    return chunks;
  }

  // ── chunkWithMetadata ───────────────────────────────────────────────────────
  chunkWithMetadata(
    text: string,
    sourceId: string,
    chunkSize: number = DEFAULT_CHUNK_TOKENS,
    overlap: number = DEFAULT_OVERLAP_TOKENS,
  ): ChunkMetadata[] {
    const chunkChars = chunkSize * APPROX_CHARS_PER_TOKEN;
    const overlapChars = overlap * APPROX_CHARS_PER_TOKEN;

    const result: ChunkMetadata[] = [];

    if (text.length === 0) return result;

    let start = 0;
    let index = 0;

    while (start < text.length) {
      const end = Math.min(start + chunkChars, text.length);
      const chunkText = text.slice(start, end);

      result.push({
        chunkId: `${sourceId}_chunk_${index}`,
        sourceId,
        chunkIndex: index,
        text: chunkText,
        charStart: start,
        charEnd: end,
      });

      if (end === text.length) break;
      start += chunkChars - overlapChars;
      index++;
    }

    return result;
  }
}
