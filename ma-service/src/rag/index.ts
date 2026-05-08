import { geminiService } from '@/services/gemini.service';
import { qdrantService } from '@/services/qdrant.service';
import { RAGPipeline } from '@/rag/ragPipeline';

export const ragPipeline = new RAGPipeline(geminiService, qdrantService);

export { RAGPipeline } from './ragPipeline';
export { Chunker }     from './chunker';
export { PdfParser }   from './pdfParser';
