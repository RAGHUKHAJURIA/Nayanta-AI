import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { GeminiService } from '@/services/gemini.service';
import { QdrantService } from '@/services/qdrant.service';
import { Chunker } from '@/rag/chunker';
import { Scheme } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const rawSchemes: Scheme[] = require('@/db/schemes.json');

// ── Collection names ──────────────────────────────────────────────────────────
export const SCHEME_CHUNKS    = 'scheme_chunks';
export const SCHEME_RUBRICS   = 'scheme_rubrics';
export const SUCCESS_PATTERNS = 'success_patterns';
export const CSR_MANDATES     = 'csr_mandates';

const VECTOR_SIZE = 768; // text-embedding-004 output dimension

export interface RAGResult {
  schemeId: string;
  schemeName: string;
  text: string;
  score: number;
}

export class RAGPipeline {
  private readonly chunker = new Chunker();

  constructor(
    private readonly gemini: GeminiService,
    private readonly qdrant: QdrantService,
  ) {}

  // ── initialize ──────────────────────────────────────────────────────────────
  async initialize(): Promise<void> {
    await Promise.all([
      this.qdrant.ensureCollection(SCHEME_CHUNKS,    VECTOR_SIZE),
      this.qdrant.ensureCollection(SCHEME_RUBRICS,   VECTOR_SIZE),
      this.qdrant.ensureCollection(SUCCESS_PATTERNS, VECTOR_SIZE),
      this.qdrant.ensureCollection(CSR_MANDATES,     VECTOR_SIZE),
    ]);
    await this.indexSchemes();
  }

  // ── indexSchemes ─────────────────────────────────────────────────────────────
  async indexSchemes(): Promise<void> {
    for (const scheme of rawSchemes) {
      // Build rich text blob
      const blob = [
        `${scheme.name} ${scheme.ministry} ${scheme.cohort}`,
        `eligibility: ${JSON.stringify(scheme.eligibilityCriteria)}`,
        `documents: ${scheme.documentChecklist.join(', ')}`,
        `rubric: ${scheme.rubric}`,
      ].join(' ');

      // Chunk and embed into SCHEME_CHUNKS
      const chunks = this.chunker.chunkWithMetadata(blob, scheme.id);
      for (const chunk of chunks) {
        const vector = await this.gemini.generateEmbedding(chunk.text);
        await this.qdrant.upsertPoints(SCHEME_CHUNKS, [
          {
            id: uuidv4(),
            vector,
            payload: {
              schemeId:    scheme.id,
              schemeName:  scheme.name,
              chunkIndex:  chunk.chunkIndex,
              text:        chunk.text,
            },
          },
        ]);
      }

      // Embed rubric alone into SCHEME_RUBRICS
      const rubricVector = await this.gemini.generateEmbedding(scheme.rubric);
      await this.qdrant.upsertPoints(SCHEME_RUBRICS, [
        {
          id: uuidv4(),
          vector: rubricVector,
          payload: {
            schemeId:   scheme.id,
            schemeName: scheme.name,
            rubric:     scheme.rubric,
          },
        },
      ]);

      console.log(`[RAG] Indexed scheme: ${scheme.id} (${chunks.length} chunks)`);
    }
  }

  // ── query ────────────────────────────────────────────────────────────────────
  async query(
    userProfileText: string,
    topK: number = 5,
    collectionName: string = SCHEME_CHUNKS,
  ): Promise<RAGResult[]> {
    const vector = await this.gemini.generateEmbedding(userProfileText);
    const results = await this.qdrant.search(collectionName, vector, topK);

    return results.map(r => ({
      schemeId:   String(r.payload.schemeId   ?? ''),
      schemeName: String(r.payload.schemeName ?? ''),
      text:       String(r.payload.text ?? r.payload.rubric ?? ''),
      score:      r.score,
    }));
  }

  // ── indexDocument ────────────────────────────────────────────────────────────
  async indexDocument(
    sourceId: string,
    text: string,
    collection: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    const vector = await this.gemini.generateEmbedding(text);
    await this.qdrant.upsertPoints(collection, [
      {
        id: uuidv4(),
        vector,
        payload: { sourceId, text, ...metadata },
      },
    ]);
  }

  // ── indexSuccessPattern ───────────────────────────────────────────────────────
  async indexSuccessPattern(
    applicationId: string,
    schemeId: string,
    profileSnapshot: object,
    outcome: string,
  ): Promise<void> {
    const text = `Application ${applicationId} for scheme ${schemeId}. Outcome: ${outcome}. Profile: ${JSON.stringify(profileSnapshot)}`;
    const vector = await this.gemini.generateEmbedding(text);
    await this.qdrant.upsertPoints(SUCCESS_PATTERNS, [
      {
        id: uuidv4(),
        vector,
        payload: { applicationId, schemeId, outcome, profileSnapshot, text },
      },
    ]);
  }
}
