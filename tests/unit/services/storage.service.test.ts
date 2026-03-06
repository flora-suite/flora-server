/**
 * Unit tests for storage.service.ts
 *
 * Note: storage.service uses module-level initialization for S3 configuration,
 * so we test the local storage mode which is the default when S3 is not configured.
 * S3 mode would require integration tests with actual S3/MinIO.
 */

import { describe, test, expect, beforeEach, mock, afterEach } from "bun:test";
import "../../setup";
import * as path from "path";

// Store original fs functions for cleanup
let originalMkdir: typeof import("fs/promises").mkdir;
let originalWriteFile: typeof import("fs/promises").writeFile;
let originalReadFile: typeof import("fs/promises").readFile;
let originalUnlink: typeof import("fs/promises").unlink;

// Track mock calls
const mockCalls = {
  mkdir: [] as Array<{ path: string; options?: unknown }>,
  writeFile: [] as Array<{ path: string; data: unknown }>,
  readFile: [] as Array<{ path: string }>,
  unlink: [] as Array<{ path: string }>,
};

// Mock data storage for readFile
const mockFileData = new Map<string, Buffer>();

describe("StorageService - Local Storage Mode", () => {
  let storageService: typeof import("../../../src/services/storage.service").storageService;

  beforeEach(async () => {
    // Clear mock tracking
    mockCalls.mkdir = [];
    mockCalls.writeFile = [];
    mockCalls.readFile = [];
    mockCalls.unlink = [];
    mockFileData.clear();

    // Mock fs/promises
    mock.module("fs/promises", () => ({
      mkdir: async (dirPath: string, options?: unknown) => {
        mockCalls.mkdir.push({ path: dirPath, options });
        return undefined;
      },
      writeFile: async (filePath: string, data: unknown) => {
        mockCalls.writeFile.push({ path: filePath, data });
        return undefined;
      },
      readFile: async (filePath: string) => {
        mockCalls.readFile.push({ path: filePath });
        const data = mockFileData.get(filePath);
        if (!data) {
          const error = new Error(`ENOENT: no such file or directory, open '${filePath}'`);
          (error as NodeJS.ErrnoException).code = "ENOENT";
          throw error;
        }
        return data;
      },
      unlink: async (filePath: string) => {
        mockCalls.unlink.push({ path: filePath });
        if (!mockFileData.has(filePath)) {
          // Simulate file not found - but in real service this may be ignored
          const error = new Error(`ENOENT: no such file or directory, unlink '${filePath}'`);
          (error as NodeJS.ErrnoException).code = "ENOENT";
          throw error;
        }
        mockFileData.delete(filePath);
        return undefined;
      },
    }));

    // Mock config to ensure S3 is not configured
    mock.module("../../../src/config", () => ({
      env: {
        S3_ENDPOINT: undefined,
        S3_ACCESS_KEY_ID: undefined,
        S3_SECRET_ACCESS_KEY: undefined,
        S3_REGION: "us-east-1",
        S3_BUCKET: "test-bucket",
      },
    }));

    // Mock generateId to be predictable
    let idCounter = 0;
    mock.module("../../../src/utils", () => ({
      generateId: () => `test-id-${++idCounter}`,
    }));

    // Re-import to get fresh module with mocks
    const module = await import("../../../src/services/storage.service");
    storageService = module.storageService;
  });

  describe("isS3Enabled", () => {
    test("should return false when S3 is not configured", () => {
      const result = storageService.isS3Enabled();
      expect(result).toBe(false);
    });
  });

  describe("generateKey", () => {
    test("should generate a unique storage key with correct structure", () => {
      const deviceId = "device-123";
      const filename = "recording.mcap";

      const key = storageService.generateKey(deviceId, filename);

      // Key should start with devices/{deviceId}
      expect(key.startsWith(`devices/${deviceId}/`)).toBe(true);

      // Key should contain date parts (year/month/day)
      const date = new Date();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      expect(key).toContain(`/${year}/${month}/${day}/`);

      // Key should contain base filename and unique ID
      expect(key).toContain("recording-test-id-");

      // Key should have original extension
      expect(key.endsWith(".mcap")).toBe(true);
    });

    test("should handle filename with multiple dots", () => {
      const deviceId = "device-456";
      const filename = "my.complex.recording.mcap";

      const key = storageService.generateKey(deviceId, filename);

      expect(key.endsWith(".mcap")).toBe(true);
      expect(key).toContain("my.complex.recording-test-id-");
    });

    test("should handle filename without extension", () => {
      const deviceId = "device-789";
      const filename = "noextension";

      const key = storageService.generateKey(deviceId, filename);

      expect(key).toContain(`devices/${deviceId}/`);
      expect(key).toContain("noextension-test-id-");
      // No extension appended
      expect(key.endsWith("noextension-test-id-1")).toBe(true);
    });

    test("should generate unique keys for same filename", () => {
      const deviceId = "device-123";
      const filename = "recording.mcap";

      const key1 = storageService.generateKey(deviceId, filename);
      const key2 = storageService.generateKey(deviceId, filename);

      expect(key1).not.toBe(key2);
    });
  });

  describe("initMultipartUpload", () => {
    test("should create directory and return upload info", async () => {
      const key = "devices/device-123/2024/01/15/recording-abc.mcap";

      const result = await storageService.initMultipartUpload(key);

      expect(result.key).toBe(key);
      expect(result.uploadId).toBeDefined();
      expect(result.uploadId.length).toBeGreaterThan(0);

      // Should have created directory
      expect(mockCalls.mkdir.length).toBe(1);
      expect(mockCalls.mkdir[0]!.path).toContain("devices/device-123/2024/01/15");
      expect(mockCalls.mkdir[0]!.options).toEqual({ recursive: true });
    });
  });

  describe("uploadPart", () => {
    test("should write chunk to storage", async () => {
      const key = "devices/device-123/recording.mcap";
      const uploadId = "upload-123";
      const partNumber = 1;
      const data = new Uint8Array([1, 2, 3, 4, 5]);

      const result = await storageService.uploadPart(key, uploadId, partNumber, data);

      expect(result.partNumber).toBe(partNumber);
      expect(result.etag).toBeDefined();
      // ETag should be MD5 hash in quotes
      expect(result.etag.startsWith('"')).toBe(true);
      expect(result.etag.endsWith('"')).toBe(true);

      // Should have created directory and written file
      expect(mockCalls.mkdir.length).toBe(1);
      expect(mockCalls.writeFile.length).toBe(1);
      expect(mockCalls.writeFile[0]!.path).toContain(`${key}.part${partNumber}`);
    });

    test("should generate consistent etag for same data", async () => {
      const key = "devices/device-123/recording.mcap";
      const uploadId = "upload-123";
      const data = new Uint8Array([10, 20, 30, 40, 50]);

      const result1 = await storageService.uploadPart(key, uploadId, 1, data);
      const result2 = await storageService.uploadPart(key, uploadId, 2, data);

      // Same data should produce same etag
      expect(result1.etag).toBe(result2.etag);
    });

    test("should generate different etag for different data", async () => {
      const key = "devices/device-123/recording.mcap";
      const uploadId = "upload-123";

      const result1 = await storageService.uploadPart(key, uploadId, 1, new Uint8Array([1, 2, 3]));
      const result2 = await storageService.uploadPart(key, uploadId, 2, new Uint8Array([4, 5, 6]));

      expect(result1.etag).not.toBe(result2.etag);
    });
  });

  describe("completeMultipartUpload", () => {
    test("should combine chunks and create final file", async () => {
      const key = "devices/device-123/recording.mcap";
      const uploadId = "upload-123";
      const parts = [
        { partNumber: 1, etag: '"etag1"' },
        { partNumber: 2, etag: '"etag2"' },
      ];

      // Setup mock file data for chunks
      const chunk1Path = path.join("./data/recordings", `${key}.part1`);
      const chunk2Path = path.join("./data/recordings", `${key}.part2`);
      mockFileData.set(chunk1Path, Buffer.from("AAAA"));
      mockFileData.set(chunk2Path, Buffer.from("BBBB"));

      const result = await storageService.completeMultipartUpload(key, uploadId, parts);

      expect(result.key).toBe(key);
      expect(result.location).toContain("file://");
      expect(result.location).toContain(key);

      // Should have read chunks
      expect(mockCalls.readFile.length).toBe(2);

      // Should have deleted chunks
      expect(mockCalls.unlink.length).toBe(2);

      // Should have written final file
      expect(mockCalls.writeFile.length).toBe(1);
      const writeCall = mockCalls.writeFile[0]!;
      expect(writeCall.path).toContain(key);
      // Combined data should be AAAABBBB
      expect(Buffer.from(writeCall.data as Buffer).toString()).toBe("AAAABBBB");
    });

    test("should sort parts by part number before combining", async () => {
      const key = "devices/device-123/recording.mcap";
      const uploadId = "upload-123";
      // Parts in wrong order
      const parts = [
        { partNumber: 3, etag: '"c"' },
        { partNumber: 1, etag: '"a"' },
        { partNumber: 2, etag: '"b"' },
      ];

      // Setup mock file data
      mockFileData.set(path.join("./data/recordings", `${key}.part1`), Buffer.from("1"));
      mockFileData.set(path.join("./data/recordings", `${key}.part2`), Buffer.from("2"));
      mockFileData.set(path.join("./data/recordings", `${key}.part3`), Buffer.from("3"));

      await storageService.completeMultipartUpload(key, uploadId, parts);

      // Verify the combined file is in correct order
      const writeCall = mockCalls.writeFile[0]!;
      expect(Buffer.from(writeCall.data as Buffer).toString()).toBe("123");
    });
  });

  describe("abortMultipartUpload", () => {
    test("should attempt to delete all chunk files", async () => {
      const key = "devices/device-123/recording.mcap";
      const uploadId = "upload-123";
      const totalChunks = 3;

      // Setup some chunks exist
      mockFileData.set(path.join("./data/recordings", `${key}.part0`), Buffer.from("data"));
      mockFileData.set(path.join("./data/recordings", `${key}.part1`), Buffer.from("data"));
      // part2 doesn't exist - should not throw

      await storageService.abortMultipartUpload(key, uploadId, totalChunks);

      // Should have attempted to delete all chunks
      expect(mockCalls.unlink.length).toBe(totalChunks);
    });

    test("should ignore errors for non-existent chunks", async () => {
      const key = "devices/device-123/recording.mcap";
      const uploadId = "upload-123";
      const totalChunks = 2;

      // No chunks exist - all deletes will "fail" but should not throw
      await expect(
        storageService.abortMultipartUpload(key, uploadId, totalChunks)
      ).resolves.toBeUndefined();
    });
  });

  describe("upload", () => {
    test("should write file and return local URL", async () => {
      const key = "devices/device-123/simple.mcap";
      const data = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

      const result = await storageService.upload(key, data);

      expect(result.startsWith("file://")).toBe(true);
      expect(result).toContain(key);

      // Should have created directory and written file
      expect(mockCalls.mkdir.length).toBe(1);
      expect(mockCalls.writeFile.length).toBe(1);
      expect(mockCalls.writeFile[0]!.data).toEqual(data);
    });
  });

  describe("delete", () => {
    test("should delete file from storage", async () => {
      const key = "devices/device-123/to-delete.mcap";
      const fullPath = path.join("./data/recordings", key);
      mockFileData.set(fullPath, Buffer.from("data"));

      await storageService.delete(key);

      expect(mockCalls.unlink.length).toBe(1);
      expect(mockCalls.unlink[0]!.path).toContain(key);
    });

    test("should throw error if file does not exist", async () => {
      const key = "devices/device-123/nonexistent.mcap";

      await expect(storageService.delete(key)).rejects.toThrow();
    });
  });

  describe("getPresignedUrl", () => {
    test("should return null for local storage", async () => {
      const key = "devices/device-123/recording.mcap";

      const result = await storageService.getPresignedUrl(key);

      expect(result).toBeNull();
    });

    test("should return null regardless of expiresIn parameter", async () => {
      const key = "devices/device-123/recording.mcap";

      const result = await storageService.getPresignedUrl(key, 7200);

      expect(result).toBeNull();
    });
  });

  describe("getSignedUrl", () => {
    test("should return local file URL", async () => {
      const key = "devices/device-123/recording.mcap";

      const result = await storageService.getSignedUrl(key);

      expect(result.startsWith("file://")).toBe(true);
      expect(result).toContain(key);
    });

    test("should ignore expiresIn parameter for local storage", async () => {
      const key = "devices/device-123/recording.mcap";

      const result1 = await storageService.getSignedUrl(key, 3600);
      const result2 = await storageService.getSignedUrl(key, 7200);

      // Should be same since expiration doesn't matter for local files
      expect(result1).toBe(result2);
    });
  });

  describe("download", () => {
    test("should read and return file contents", async () => {
      const key = "devices/device-123/recording.mcap";
      const fullPath = path.join("./data/recordings", key);
      const fileContent = Buffer.from("test file content here");
      mockFileData.set(fullPath, fileContent);

      const result = await storageService.download(key);

      expect(result).toBeInstanceOf(Uint8Array);
      expect(Buffer.from(result).toString()).toBe("test file content here");
      expect(mockCalls.readFile.length).toBe(1);
    });

    test("should throw error if file does not exist", async () => {
      const key = "devices/device-123/nonexistent.mcap";

      await expect(storageService.download(key)).rejects.toThrow();
    });
  });
});

describe("StorageService - Key Generation Edge Cases", () => {
  let storageService: typeof import("../../../src/services/storage.service").storageService;

  beforeEach(async () => {
    mock.module("../../../src/config", () => ({
      env: {
        S3_ENDPOINT: undefined,
        S3_ACCESS_KEY_ID: undefined,
        S3_SECRET_ACCESS_KEY: undefined,
      },
    }));

    let idCounter = 100;
    mock.module("../../../src/utils", () => ({
      generateId: () => `unique-${++idCounter}`,
    }));

    const module = await import("../../../src/services/storage.service");
    storageService = module.storageService;
  });

  test("should handle special characters in filename", () => {
    const deviceId = "device-123";
    const filename = "recording with spaces.mcap";

    const key = storageService.generateKey(deviceId, filename);

    expect(key).toContain("recording with spaces-unique-");
    expect(key.endsWith(".mcap")).toBe(true);
  });

  test("should handle very long filename", () => {
    const deviceId = "device-123";
    const longName = "a".repeat(200) + ".mcap";

    const key = storageService.generateKey(deviceId, longName);

    expect(key).toContain("a".repeat(200));
    expect(key.endsWith(".mcap")).toBe(true);
  });

  test("should handle hidden file (dot-prefixed)", () => {
    const deviceId = "device-123";
    const filename = ".mcap"; // Treated as hidden file, not extension

    const key = storageService.generateKey(deviceId, filename);

    expect(key).toContain(`devices/${deviceId}/`);
    // path.extname('.mcap') returns '' (empty), so no extension is appended
    // The basename '.mcap' is kept
    expect(key).toContain(".mcap-unique-");
  });
});
