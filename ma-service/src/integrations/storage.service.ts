import * as fs from 'fs';
import { Storage, StorageOptions } from '@google-cloud/storage';

const isDemoMode = (): boolean => {
  const projectId = process.env.FIREBASE_PROJECT_ID ?? '';
  return !projectId || projectId.startsWith('your_');
};

export class StorageService {
  private readonly storage: Storage | null = null;
  private readonly bucketName: string;

  constructor() {
    this.bucketName = process.env.GCS_BUCKET_NAME ?? 'demo-bucket';
    if (!isDemoMode()) {
      const opts: StorageOptions = { projectId: process.env.FIREBASE_PROJECT_ID };
      this.storage = new Storage(opts);
    }
  }

  // ── uploadFile ──────────────────────────────────────────────────────────────
  async uploadFile(
    localPath: string,
    destinationPath: string,
    mimeType: string,
  ): Promise<{ url: string; size: number }> {
    if (isDemoMode() || !this.storage) {
      const size = fs.existsSync(localPath) ? fs.statSync(localPath).size : 0;
      console.log(`[Storage] DEMO — uploadFile: ${localPath} → ${destinationPath}`);
      return { url: `https://storage.demo/${destinationPath}`, size };
    }

    const bucket = this.storage.bucket(this.bucketName);
    await bucket.upload(localPath, {
      destination: destinationPath,
      metadata:    { contentType: mimeType },
    });
    const stat = fs.statSync(localPath);
    const url  = `https://storage.googleapis.com/${this.bucketName}/${destinationPath}`;
    return { url, size: stat.size };
  }

  // ── uploadBuffer ────────────────────────────────────────────────────────────
  async uploadBuffer(
    buffer: Buffer,
    destinationPath: string,
    mimeType: string,
  ): Promise<{ url: string; size: number }> {
    if (isDemoMode() || !this.storage) {
      console.log(`[Storage] DEMO — uploadBuffer: ${buffer.length} bytes → ${destinationPath}`);
      return { url: `https://storage.demo/${destinationPath}`, size: buffer.length };
    }

    const bucket = this.storage.bucket(this.bucketName);
    const file   = bucket.file(destinationPath);
    await file.save(buffer, { metadata: { contentType: mimeType } });
    const url = `https://storage.googleapis.com/${this.bucketName}/${destinationPath}`;
    return { url, size: buffer.length };
  }

  // ── downloadFile ────────────────────────────────────────────────────────────
  async downloadFile(gcsPath: string, localDestination: string): Promise<void> {
    if (isDemoMode() || !this.storage) {
      console.log(`[Storage] DEMO — downloadFile: ${gcsPath} → ${localDestination}`);
      return;
    }

    const bucket = this.storage.bucket(this.bucketName);
    await bucket.file(gcsPath).download({ destination: localDestination });
  }

  // ── deleteFile ──────────────────────────────────────────────────────────────
  async deleteFile(gcsPath: string): Promise<void> {
    if (isDemoMode() || !this.storage) {
      console.log(`[Storage] DEMO — deleteFile: ${gcsPath}`);
      return;
    }

    await this.storage.bucket(this.bucketName).file(gcsPath).delete();
  }

  // ── generateSignedUrl ────────────────────────────────────────────────────────
  async generateSignedUrl(gcsPath: string, expiresInMinutes: number): Promise<string> {
    if (isDemoMode() || !this.storage) {
      console.log(`[Storage] DEMO — generateSignedUrl: ${gcsPath} (${expiresInMinutes} min)`);
      return `https://storage.demo/signed/${gcsPath}?expires=${Date.now() + expiresInMinutes * 60 * 1000}`;
    }

    const expires = new Date(Date.now() + expiresInMinutes * 60 * 1000);
    const [url] = await this.storage
      .bucket(this.bucketName)
      .file(gcsPath)
      .getSignedUrl({ action: 'read', expires });
    return url;
  }

  // ── fileExists ───────────────────────────────────────────────────────────────
  async fileExists(gcsPath: string): Promise<boolean> {
    if (isDemoMode() || !this.storage) {
      console.log(`[Storage] DEMO — fileExists: ${gcsPath}`);
      return true;
    }

    const [exists] = await this.storage.bucket(this.bucketName).file(gcsPath).exists();
    return exists;
  }
}

export const storageService = new StorageService();
