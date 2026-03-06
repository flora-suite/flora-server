/**
 * Storage service for handling file uploads to S3-compatible storage
 * Uses Bun's native S3 client when configured, falls back to local storage
 */

import { S3Client } from "bun";
import { env } from "../config";
import { generateId } from "../utils";
import * as fs from "fs/promises";
import * as path from "path";

// Check if S3 is configured
const isS3Configured = !!(
  env.S3_ENDPOINT &&
  env.S3_ACCESS_KEY_ID &&
  env.S3_SECRET_ACCESS_KEY
);

// Initialize S3 client if configured
const s3Client = isS3Configured
  ? new S3Client({
      endpoint: env.S3_ENDPOINT!,
      region: env.S3_REGION,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      bucket: env.S3_BUCKET,
    })
  : null;

// Local storage directory (fallback when S3 is not configured)
const LOCAL_STORAGE_DIR = "./data/recordings";

export interface MultipartUploadInit {
  uploadId: string;
  key: string;
}

export interface UploadPartResult {
  etag: string;
  partNumber: number;
}

export interface CompleteMultipartResult {
  location: string;
  key: string;
}

export const storageService = {
  /**
   * Check if S3 storage is configured
   */
  isS3Enabled(): boolean {
    return isS3Configured;
  },

  /**
   * Generate a unique storage key for a file
   */
  generateKey(deviceId: string, filename: string): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const uniqueId = generateId();
    const ext = path.extname(filename);
    const baseName = path.basename(filename, ext);

    return `devices/${deviceId}/${year}/${month}/${day}/${baseName}-${uniqueId}${ext}`;
  },

  /**
   * Initialize a multipart upload
   */
  async initMultipartUpload(key: string): Promise<MultipartUploadInit> {
    if (s3Client) {
      // Use S3 multipart upload
      const file = s3Client.file(key);
      const writer = file.writer();
      // For Bun S3, we track uploads differently - return a local ID
      // The actual S3 multipart is handled internally by Bun
      return {
        uploadId: generateId(),
        key,
      };
    } else {
      // Local storage - create directory and return local ID
      const fullPath = path.join(LOCAL_STORAGE_DIR, key);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });

      return {
        uploadId: generateId(),
        key,
      };
    }
  },

  /**
   * Upload a chunk/part
   */
  async uploadPart(
    key: string,
    _uploadId: string,
    partNumber: number,
    data: Uint8Array
  ): Promise<UploadPartResult> {
    if (s3Client) {
      // For S3, we'll use a simpler approach: store chunks temporarily
      // and combine them on complete
      const chunkKey = `${key}.part${partNumber}`;
      await s3Client.write(chunkKey, data);

      // Generate ETag from data hash
      const hash = new Bun.CryptoHasher("md5");
      hash.update(data);
      const etag = `"${hash.digest("hex")}"`;

      return { etag, partNumber };
    } else {
      // Local storage - append to temp file
      const chunkPath = path.join(
        LOCAL_STORAGE_DIR,
        `${key}.part${partNumber}`
      );
      await fs.mkdir(path.dirname(chunkPath), { recursive: true });
      await fs.writeFile(chunkPath, data);

      const hash = new Bun.CryptoHasher("md5");
      hash.update(data);
      const etag = `"${hash.digest("hex")}"`;

      return { etag, partNumber };
    }
  },

  /**
   * Complete multipart upload by combining all parts
   */
  async completeMultipartUpload(
    key: string,
    _uploadId: string,
    parts: { partNumber: number; etag: string }[]
  ): Promise<CompleteMultipartResult> {
    // Sort parts by part number
    const sortedParts = [...parts].sort((a, b) => a.partNumber - b.partNumber);

    if (s3Client) {
      // Read all chunks and combine
      const chunks: Uint8Array[] = [];
      for (const part of sortedParts) {
        const chunkKey = `${key}.part${part.partNumber}`;
        const chunkData = await s3Client.file(chunkKey).arrayBuffer();
        chunks.push(new Uint8Array(chunkData));

        // Delete the chunk after reading
        await s3Client.delete(chunkKey);
      }

      // Combine and write final file
      const totalSize = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const combined = new Uint8Array(totalSize);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.length;
      }

      await s3Client.write(key, combined);

      return {
        location: `${env.S3_ENDPOINT}/${env.S3_BUCKET}/${key}`,
        key,
      };
    } else {
      // Local storage - combine chunks
      const finalPath = path.join(LOCAL_STORAGE_DIR, key);
      await fs.mkdir(path.dirname(finalPath), { recursive: true });

      const chunks: Buffer[] = [];
      for (const part of sortedParts) {
        const chunkPath = path.join(
          LOCAL_STORAGE_DIR,
          `${key}.part${part.partNumber}`
        );
        const chunkData = await fs.readFile(chunkPath);
        chunks.push(chunkData);

        // Delete chunk file
        await fs.unlink(chunkPath);
      }

      const combined = Buffer.concat(chunks);
      await fs.writeFile(finalPath, combined);

      return {
        location: `file://${path.resolve(finalPath)}`,
        key,
      };
    }
  },

  /**
   * Abort multipart upload and clean up chunks
   */
  async abortMultipartUpload(
    key: string,
    _uploadId: string,
    totalChunks: number
  ): Promise<void> {
    for (let i = 0; i < totalChunks; i++) {
      try {
        if (s3Client) {
          const chunkKey = `${key}.part${i}`;
          await s3Client.delete(chunkKey);
        } else {
          const chunkPath = path.join(LOCAL_STORAGE_DIR, `${key}.part${i}`);
          await fs.unlink(chunkPath);
        }
      } catch {
        // Ignore errors for non-existent chunks
      }
    }
  },

  /**
   * Simple upload for small files
   */
  async upload(key: string, data: Uint8Array): Promise<string> {
    if (s3Client) {
      await s3Client.write(key, data);
      return `${env.S3_ENDPOINT}/${env.S3_BUCKET}/${key}`;
    } else {
      const fullPath = path.join(LOCAL_STORAGE_DIR, key);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, data);
      return `file://${path.resolve(fullPath)}`;
    }
  },

  /**
   * Delete a file
   */
  async delete(key: string): Promise<void> {
    if (s3Client) {
      await s3Client.delete(key);
    } else {
      const fullPath = path.join(LOCAL_STORAGE_DIR, key);
      await fs.unlink(fullPath);
    }
  },

  /**
   * Get a presigned URL for downloading (only works with S3)
   */
  async getPresignedUrl(key: string, expiresIn = 3600): Promise<string | null> {
    if (s3Client) {
      const file = s3Client.file(key);
      return file.presign({ expiresIn });
    }
    return null;
  },

  /**
   * Get a signed URL for downloading
   * For S3, returns a presigned URL; for local storage, returns the file path
   */
  async getSignedUrl(key: string, expiresIn = 3600): Promise<string> {
    if (s3Client) {
      const file = s3Client.file(key);
      return file.presign({ expiresIn });
    } else {
      // For local storage, return the local file URL
      const fullPath = path.join(LOCAL_STORAGE_DIR, key);
      return `file://${path.resolve(fullPath)}`;
    }
  },

  /**
   * Download a file and return its contents
   */
  async download(key: string): Promise<Uint8Array> {
    if (s3Client) {
      const file = s3Client.file(key);
      const data = await file.arrayBuffer();
      return new Uint8Array(data);
    } else {
      const fullPath = path.join(LOCAL_STORAGE_DIR, key);
      const data = await fs.readFile(fullPath);
      return new Uint8Array(data);
    }
  },
};
