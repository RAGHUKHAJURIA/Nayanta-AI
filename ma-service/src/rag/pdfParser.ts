import * as fs from 'fs';
import pdfParse from 'pdf-parse';

export class PdfParser {
  // ── extractText ─────────────────────────────────────────────────────────────
  async extractText(filePath: string): Promise<string> {
    const buffer = fs.readFileSync(filePath);
    return this.extractFromBuffer(buffer);
  }

  // ── extractFromBuffer ───────────────────────────────────────────────────────
  async extractFromBuffer(buffer: Buffer): Promise<string> {
    const data = await pdfParse(buffer);
    return data.text;
  }

  // ── extractAndClean ─────────────────────────────────────────────────────────
  async extractAndClean(filePath: string): Promise<string> {
    const raw = await this.extractText(filePath);

    // Remove page number patterns: standalone numbers, "Page N", "- N -"
    let cleaned = raw
      .replace(/^\s*-?\s*\d+\s*-?\s*$/gm, '')    // "- 3 -" or "3" alone on a line
      .replace(/\bPage\s+\d+\b/gi, '')             // "Page 12"
      .replace(/\f/g, ' ')                          // form-feed characters
      .replace(/[ \t]{2,}/g, ' ')                   // collapse horizontal whitespace
      .replace(/(\r?\n){3,}/g, '\n\n')              // max 2 consecutive newlines
      .trim();

    return cleaned;
  }
}
