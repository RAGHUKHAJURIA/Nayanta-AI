import {
  GoogleGenerativeAI,
  GenerativeModel,
  Part,
} from '@google/generative-ai';

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));

export class GeminiService {
  private readonly genAI: GoogleGenerativeAI;
  private readonly flashModel: GenerativeModel;
  private readonly embeddingModel: GenerativeModel;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY ?? '';
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.flashModel = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    this.embeddingModel = this.genAI.getGenerativeModel({ model: 'text-embedding-004' });
  }

  // ── generateText ────────────────────────────────────────────────────────────
  async generateText(prompt: string, systemInstruction?: string): Promise<string> {
    const run = async (): Promise<string> => {
      const model = systemInstruction
        ? this.genAI.getGenerativeModel({
            model: 'gemini-1.5-flash',
            systemInstruction,
          })
        : this.flashModel;
      const result = await model.generateContent(prompt);
      return result.response.text();
    };

    try {
      return await run();
    } catch (firstErr) {
      await sleep(1000);
      try {
        return await run();
      } catch (secondErr) {
        throw new Error(
          `GeminiService.generateText failed after retry: ${(secondErr as Error).message}`,
        );
      }
    }
  }

  // ── generateEmbedding ───────────────────────────────────────────────────────
  async generateEmbedding(text: string): Promise<number[]> {
    const run = async (): Promise<number[]> => {
      const result = await this.embeddingModel.embedContent(text);
      return result.embedding.values;
    };

    try {
      return await run();
    } catch (firstErr) {
      await sleep(1000);
      try {
        return await run();
      } catch (secondErr) {
        throw new Error(
          `GeminiService.generateEmbedding failed after retry: ${(secondErr as Error).message}`,
        );
      }
    }
  }

  // ── generateBatch ───────────────────────────────────────────────────────────
  async generateBatch(prompts: string[]): Promise<string[]> {
    return Promise.all(prompts.map(p => this.generateText(p)));
  }

  // ── analyzeImage ────────────────────────────────────────────────────────────
  async analyzeImage(
    base64Image: string,
    mimeType: string,
    prompt: string,
  ): Promise<string> {
    const run = async (): Promise<string> => {
      const imagePart: Part = {
        inlineData: { data: base64Image, mimeType },
      };
      const result = await this.flashModel.generateContent([prompt, imagePart]);
      return result.response.text();
    };

    try {
      return await run();
    } catch (firstErr) {
      await sleep(1000);
      try {
        return await run();
      } catch (secondErr) {
        throw new Error(
          `GeminiService.analyzeImage failed after retry: ${(secondErr as Error).message}`,
        );
      }
    }
  }
}

export const geminiService = new GeminiService();
