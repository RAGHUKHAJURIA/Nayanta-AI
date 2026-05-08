import { Chunker } from '../src/rag/chunker';
import { RAGPipeline, SCHEME_CHUNKS } from '../src/rag/ragPipeline';
import { GeminiService } from '../src/services/gemini.service';
import { QdrantService } from '../src/services/qdrant.service';

// ─── Mock factories ───────────────────────────────────────────────────────────

function makeMockGemini(embedding: number[] = Array(768).fill(0.1)): jest.Mocked<GeminiService> {
  return {
    generateText:      jest.fn().mockResolvedValue('ok'),
    generateEmbedding: jest.fn().mockResolvedValue(embedding),
    generateBatch:     jest.fn().mockResolvedValue([]),
    analyzeImage:      jest.fn().mockResolvedValue(''),
  } as unknown as jest.Mocked<GeminiService>;
}

function makeMockQdrant(searchResults = [
  { id: 'pt1', score: 0.95, payload: { schemeId: 'NSP', schemeName: 'National Scholarship Portal', text: 'nsp text' } },
]): jest.Mocked<QdrantService> {
  return {
    ensureCollection: jest.fn().mockResolvedValue(undefined),
    upsertPoints:     jest.fn().mockResolvedValue(undefined),
    search:           jest.fn().mockResolvedValue(searchResults),
    deleteCollection: jest.fn().mockResolvedValue(undefined),
    collectionExists: jest.fn().mockResolvedValue(false),
  } as unknown as jest.Mocked<QdrantService>;
}

// ─── Chunker tests ────────────────────────────────────────────────────────────

describe('Chunker', () => {
  const chunker = new Chunker();
  // 3000-char string (each chunk ≈ 2048 chars, overlap ≈ 200 chars → stride 1848)
  // chunk 0: [0, 2048), chunk 1: [1848, 3000) → 2 chunks
  const longText = 'A'.repeat(3000);

  test('chunk — 3000-char string produces correct chunk count', () => {
    const chunks = chunker.chunk(longText);
    // stride = 2048 - 200 = 1848
    // chunk 0: 0..2048, chunk 1: 1848..3000 → 2 chunks
    expect(chunks.length).toBe(2);
    expect(chunks[0].length).toBe(2048);
  });

  test('chunk — overlap: last chars of chunk N equal first chars of chunk N+1', () => {
    const chunks = chunker.chunk(longText);
    // Because text is all 'A', overlap is trivially satisfied,
    // but verify that chunk[1] starts at position 1848 (= chunkChars - overlapChars)
    const overlapChars = 50 * 4; // 200
    const chunkChars   = 512 * 4; // 2048
    const stride = chunkChars - overlapChars; // 1848
    expect(chunks[1].length).toBe(3000 - stride); // 3000 - 1848 = 1152
  });

  test('chunk — text shorter than chunkSize returns single chunk', () => {
    const short = 'Hello world';
    const chunks = chunker.chunk(short);
    expect(chunks.length).toBe(1);
    expect(chunks[0]).toBe('Hello world');
  });

  test('chunkWithMetadata — returns correct chunkId format', () => {
    const meta = chunker.chunkWithMetadata(longText, 'NSP');
    expect(meta.length).toBe(2);
    expect(meta[0].chunkId).toBe('NSP_chunk_0');
    expect(meta[1].chunkId).toBe('NSP_chunk_1');
  });

  test('chunkWithMetadata — charStart and charEnd are correct', () => {
    const meta = chunker.chunkWithMetadata(longText, 'DOC');
    expect(meta[0].charStart).toBe(0);
    expect(meta[0].charEnd).toBe(2048);
    expect(meta[1].charStart).toBe(1848); // stride = 1848
  });

  test('chunkWithMetadata — sourceId propagated to each chunk', () => {
    const meta = chunker.chunkWithMetadata('x'.repeat(5000), 'MY_SOURCE');
    meta.forEach(m => expect(m.sourceId).toBe('MY_SOURCE'));
  });
});

// ─── RAGPipeline tests ────────────────────────────────────────────────────────

describe('RAGPipeline', () => {
  test('query — embeds profile text, searches Qdrant, returns formatted results', async () => {
    const mockGemini = makeMockGemini();
    const mockQdrant = makeMockQdrant();
    const pipeline   = new RAGPipeline(mockGemini, mockQdrant);

    const results = await pipeline.query('Student OBC income 180000 Maharashtra');

    expect(mockGemini.generateEmbedding).toHaveBeenCalledTimes(1);
    expect(mockGemini.generateEmbedding).toHaveBeenCalledWith('Student OBC income 180000 Maharashtra');
    expect(mockQdrant.search).toHaveBeenCalledTimes(1);
    expect(mockQdrant.search).toHaveBeenCalledWith(
      SCHEME_CHUNKS,
      expect.any(Array),
      5,
    );
    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      schemeId:   'NSP',
      schemeName: 'National Scholarship Portal',
      text:       'nsp text',
      score:      0.95,
    });
  });

  test('indexDocument — calls embed once and upsert once with correct collection', async () => {
    const mockGemini = makeMockGemini();
    const mockQdrant = makeMockQdrant();
    const pipeline   = new RAGPipeline(mockGemini, mockQdrant);

    await pipeline.indexDocument('doc_001', 'sample document text', 'csr_mandates', { org: 'TataCSR' });

    expect(mockGemini.generateEmbedding).toHaveBeenCalledTimes(1);
    expect(mockGemini.generateEmbedding).toHaveBeenCalledWith('sample document text');
    expect(mockQdrant.upsertPoints).toHaveBeenCalledTimes(1);
    expect(mockQdrant.upsertPoints).toHaveBeenCalledWith(
      'csr_mandates',
      expect.arrayContaining([
        expect.objectContaining({
          payload: expect.objectContaining({ sourceId: 'doc_001', org: 'TataCSR' }),
        }),
      ]),
    );
  });

  test('initialize — ensureCollection called exactly 4 times', async () => {
    const mockGemini = makeMockGemini();
    const mockQdrant = makeMockQdrant();
    const pipeline   = new RAGPipeline(mockGemini, mockQdrant);

    await pipeline.initialize();

    expect(mockQdrant.ensureCollection).toHaveBeenCalledTimes(4);
    expect(mockQdrant.ensureCollection).toHaveBeenCalledWith('scheme_chunks',    768);
    expect(mockQdrant.ensureCollection).toHaveBeenCalledWith('scheme_rubrics',   768);
    expect(mockQdrant.ensureCollection).toHaveBeenCalledWith('success_patterns', 768);
    expect(mockQdrant.ensureCollection).toHaveBeenCalledWith('csr_mandates',     768);
  });

  test('indexSuccessPattern — embeds combined text, upserts into success_patterns', async () => {
    const mockGemini = makeMockGemini();
    const mockQdrant = makeMockQdrant();
    const pipeline   = new RAGPipeline(mockGemini, mockQdrant);

    await pipeline.indexSuccessPattern(
      'app_001',
      'NSP',
      { age: 20, income: 180000, cohort: 'Student' },
      'SUBMITTED',
    );

    expect(mockGemini.generateEmbedding).toHaveBeenCalledTimes(1);
    expect(mockQdrant.upsertPoints).toHaveBeenCalledTimes(1);
    expect(mockQdrant.upsertPoints).toHaveBeenCalledWith(
      'success_patterns',
      expect.arrayContaining([
        expect.objectContaining({
          payload: expect.objectContaining({
            applicationId: 'app_001',
            schemeId:      'NSP',
            outcome:       'SUBMITTED',
          }),
        }),
      ]),
    );
  });
});
