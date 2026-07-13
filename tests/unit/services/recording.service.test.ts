/**
 * Unit tests for recording.service.ts
 */

import { describe, test, expect, beforeEach, mock, spyOn } from "bun:test";
import "../../setup";
import { AppError } from "../../../src/middleware/error";
import {
  createMockRecordingRepository,
  createMockDeviceRepository,
  resetMockStore,
  getMockStore,
} from "../../mocks";
import {
  createTestRecording,
  createTestDevice,
  createTestUser,
} from "../../mocks/factories";
import { generateId } from "../../../src/utils";

// Type for the recording service module
type RecordingServiceModule = typeof import("../../../src/services/recording.service");

// Mock storage service
const mockStorageService = {
  generateKey: mock((deviceId: string, filename: string) => `recordings/${deviceId}/${Date.now()}-${filename}`),
  upload: mock(async (key: string, _data: Uint8Array) => `https://storage.example.com/${key}`),
  download: mock(async (_key: string) => new Uint8Array([1, 2, 3, 4])),
  delete: mock(async (_key: string) => {}),
  getSignedUrl: mock(async (key: string) => `https://storage.example.com/${key}?signed=true`),
  isS3Enabled: mock(() => false),
  initMultipartUpload: mock(async (key: string) => ({ uploadId: "upload-123", key })),
  uploadPart: mock(async (_key: string, _uploadId: string, partIndex: number, _data: Uint8Array) => ({
    etag: `etag-${partIndex}`,
    partNumber: partIndex,
  })),
  completeMultipartUpload: mock(async (key: string, _uploadId: string, _parts: unknown[]) => ({
    key,
    location: `https://storage.example.com/${key}`,
  })),
  abortMultipartUpload: mock(async (_key: string, _uploadId: string, _totalChunks: number) => {}),
};

// Mock env
const mockEnv = {
  UPLOAD_CHUNK_SIZE: 5 * 1024 * 1024, // 5MB
  UPLOAD_MAX_CONCURRENT: 3,
  UPLOAD_MAX_FILE_SIZE: 1024 * 1024 * 1024, // 1GB
  UPLOAD_SESSION_EXPIRY_HOURS: 24,
  SERVER_URL: "http://localhost:3000",
};

describe("RecordingService", () => {
  let recordingService: RecordingServiceModule["recordingService"];
  let mockRecordingRepository: ReturnType<typeof createMockRecordingRepository>;
  let mockDeviceRepository: ReturnType<typeof createMockDeviceRepository>;

  beforeEach(async () => {
    // Reset mock store before each test
    resetMockStore();
    mockRecordingRepository = createMockRecordingRepository();
    mockDeviceRepository = createMockDeviceRepository();

    // Reset mock functions
    mockStorageService.generateKey.mockClear();
    mockStorageService.upload.mockClear();
    mockStorageService.download.mockClear();
    mockStorageService.delete.mockClear();
    mockStorageService.isS3Enabled.mockClear();

    // Mock the repositories and storage modules
    mock.module("../../../src/repositories", () => ({
      recordingRepository: mockRecordingRepository,
      deviceRepository: mockDeviceRepository,
    }));

    mock.module("../../../src/services/storage.service", () => ({
      storageService: mockStorageService,
    }));

    mock.module("../../../src/config/env", () => ({
      env: mockEnv,
    }));

    // Re-import recording service to use mocked dependencies
    const module = await import("../../../src/services/recording.service");
    recordingService = module.recordingService;
  });

  describe("getAgentConfig", () => {
    test("should return agent configuration", () => {
      const config = recordingService.getAgentConfig();

      expect(config).toBeDefined();
      expect(config.uploadChunkSize).toBe(mockEnv.UPLOAD_CHUNK_SIZE);
      expect(config.maxConcurrentUploads).toBe(mockEnv.UPLOAD_MAX_CONCURRENT);
      expect(config.heartbeatInterval).toBe(30);
      expect(config.allowedFileTypes).toContain(".mcap");
      expect(config.allowedFileTypes).toContain(".bag");
      expect(config.allowedFileTypes).toContain(".db3");
      expect(config.maxFileSize).toBe(mockEnv.UPLOAD_MAX_FILE_SIZE);
    });
  });

  describe("getRecordings", () => {
    test("should return empty list when no recordings exist", async () => {
      const userId = generateId();

      const result = await recordingService.getRecordings(userId);

      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
    });

    test("should return all recordings for user", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const recording1 = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        name: "recording1.mcap",
      });
      const recording2 = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        name: "recording2.mcap",
      });
      getMockStore().recordings.set(recording1.id, recording1);
      getMockStore().recordings.set(recording2.id, recording2);

      const result = await recordingService.getRecordings(user.id);

      expect(result.data.length).toBe(2);
      expect(result.total).toBe(2);
    });

    test("should not return recordings from other users", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const device1 = createTestDevice({ userId: user1.id });
      const device2 = createTestDevice({ userId: user2.id });
      getMockStore().devices.set(device1.id, device1);
      getMockStore().devices.set(device2.id, device2);

      const recording1 = createTestRecording({
        userId: user1.id,
        deviceId: device1.id,
        name: "user1-recording.mcap",
      });
      const recording2 = createTestRecording({
        userId: user2.id,
        deviceId: device2.id,
        name: "user2-recording.mcap",
      });
      getMockStore().recordings.set(recording1.id, recording1);
      getMockStore().recordings.set(recording2.id, recording2);

      const result = await recordingService.getRecordings(user1.id);

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.name).toBe("user1-recording.mcap");
    });

    test("should filter recordings by deviceId", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device1 = createTestDevice({ userId: user.id, name: "Device 1" });
      const device2 = createTestDevice({ userId: user.id, name: "Device 2" });
      getMockStore().devices.set(device1.id, device1);
      getMockStore().devices.set(device2.id, device2);

      const recording1 = createTestRecording({
        userId: user.id,
        deviceId: device1.id,
        name: "device1-recording.mcap",
      });
      const recording2 = createTestRecording({
        userId: user.id,
        deviceId: device2.id,
        name: "device2-recording.mcap",
      });
      getMockStore().recordings.set(recording1.id, recording1);
      getMockStore().recordings.set(recording2.id, recording2);

      const result = await recordingService.getRecordings(user.id, { deviceId: device1.id });

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.name).toBe("device1-recording.mcap");
    });

    test("should support pagination", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      // Create 5 recordings
      for (let i = 0; i < 5; i++) {
        const recording = createTestRecording({
          userId: user.id,
          deviceId: device.id,
          name: `recording-${i}.mcap`,
        });
        getMockStore().recordings.set(recording.id, recording);
      }

      const result = await recordingService.getRecordings(user.id, { page: 2, pageSize: 2 });

      expect(result.data.length).toBe(2);
      expect(result.total).toBe(5);
      expect(result.page).toBe(2);
      expect(result.pageSize).toBe(2);
    });
  });

  describe("getRecording", () => {
    test("should return recording for valid id and user", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id, name: "Test Device" });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        name: "test-recording.mcap",
        format: "mcap",
        size: 1024 * 1024,
        duration: 120,
        status: "ready",
      });
      getMockStore().recordings.set(recording.id, recording);

      const result = await recordingService.getRecording(recording.id, user.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(recording.id);
      expect(result.name).toBe("test-recording.mcap");
      expect(result.format).toBe("mcap");
      expect(result.size).toBe(1024 * 1024);
      expect(result.duration).toBe(120);
      expect(result.status).toBe("ready");
    });

    test("should throw error for non-existent recording", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await recordingService.getRecording("nonexistent-id", user.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should throw error for recording belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const device = createTestDevice({ userId: user1.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user1.id,
        deviceId: device.id,
      });
      getMockStore().recordings.set(recording.id, recording);

      try {
        await recordingService.getRecording(recording.id, user2.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NOT_FOUND");
      }
    });
  });

  describe("deleteRecording", () => {
    test("should delete recording and storage file", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        storagePath: "recordings/test/file.mcap",
      });
      getMockStore().recordings.set(recording.id, recording);

      const result = await recordingService.deleteRecording(recording.id, user.id);

      expect(result).toBe(true);
      expect(getMockStore().recordings.has(recording.id)).toBe(false);
    });

    test("should throw error for non-existent recording", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await recordingService.deleteRecording("nonexistent-id", user.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should throw error for recording belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const device = createTestDevice({ userId: user1.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user1.id,
        deviceId: device.id,
      });
      getMockStore().recordings.set(recording.id, recording);

      try {
        await recordingService.deleteRecording(recording.id, user2.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NOT_FOUND");
      }
    });
  });

  describe("userUpload", () => {
    test("should upload file and create recording", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const filename = "test-upload.mcap";
      const data = new Uint8Array(1024);

      const result = await recordingService.userUpload(user.id, filename, data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(filename);
      expect(result.format).toBe("mcap");
      expect(result.size).toBe(1024);
      expect(result.status).toBe("ready");
    });

    test("should associate recording with device if provided", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id, name: "Test Robot" });
      getMockStore().devices.set(device.id, device);

      const filename = "robot-recording.mcap";
      const data = new Uint8Array(1024);

      const result = await recordingService.userUpload(user.id, filename, data, device.id);

      expect(result.deviceId).toBe(device.id);
      expect(result.deviceName).toBe("Test Robot");
    });

    test("should throw error for oversized file", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      // Create data larger than max file size
      const oversizedData = new Uint8Array(mockEnv.UPLOAD_MAX_FILE_SIZE + 1);

      try {
        await recordingService.userUpload(user.id, "large.mcap", oversizedData);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("FILE_TOO_LARGE");
        expect((error as AppError).statusCode).toBe(413);
      }
    });

    test("should throw error for invalid file type", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const data = new Uint8Array(1024);

      try {
        await recordingService.userUpload(user.id, "invalid.txt", data);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("INVALID_FILE_TYPE");
        expect((error as AppError).statusCode).toBe(400);
      }
    });

    test("should support different file formats", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const data = new Uint8Array(1024);

      // Test .bag format
      const bagResult = await recordingService.userUpload(user.id, "test.bag", data);
      expect(bagResult.format).toBe("bag");

      // Test .db3 format
      const db3Result = await recordingService.userUpload(user.id, "test.db3", data);
      expect(db3Result.format).toBe("db3");

      // Test .mcap format
      const mcapResult = await recordingService.userUpload(user.id, "test.mcap", data);
      expect(mcapResult.format).toBe("mcap");
    });
  });

  describe("getDownloadUrl", () => {
    test("should return download URL for local storage", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        name: "download-test.mcap",
        storagePath: "recordings/test/file.mcap",
      });
      getMockStore().recordings.set(recording.id, recording);

      mockStorageService.isS3Enabled.mockReturnValue(false);

      const url = await recordingService.getDownloadUrl(recording.id, user.id);

      expect(url).toBeDefined();
      expect(url).toContain(mockEnv.SERVER_URL);
      expect(url).toContain("/api/recordings/stream/");
    });

    test("should return signed URL for S3 storage", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        storagePath: "recordings/test/file.mcap",
      });
      getMockStore().recordings.set(recording.id, recording);

      mockStorageService.isS3Enabled.mockReturnValue(true);
      mockStorageService.getSignedUrl.mockResolvedValue("https://s3.example.com/signed-url");

      const url = await recordingService.getDownloadUrl(recording.id, user.id);

      expect(url).toBe("https://s3.example.com/signed-url");
    });

    test("should throw error for non-existent recording", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await recordingService.getDownloadUrl("nonexistent-id", user.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NOT_FOUND");
      }
    });

    test("should throw error for recording without storage path", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        storagePath: undefined,
      });
      // Manually set storagePath to null
      (recording as Record<string, unknown>).storagePath = null;
      getMockStore().recordings.set(recording.id, recording);

      try {
        await recordingService.getDownloadUrl(recording.id, user.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NO_FILE");
      }
    });
  });

  describe("downloadRecording", () => {
    test("should return file data and metadata", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user.id,
        deviceId: device.id,
        name: "download.mcap",
        format: "mcap",
        storagePath: "recordings/test/download.mcap",
      });
      getMockStore().recordings.set(recording.id, recording);

      const fileData = new Uint8Array([1, 2, 3, 4, 5]);
      mockStorageService.download.mockResolvedValue(fileData);

      const result = await recordingService.downloadRecording(recording.id, user.id);

      expect(result.data).toEqual(fileData);
      expect(result.filename).toBe("download.mcap");
      expect(result.contentType).toBe("application/octet-stream");
    });

    test("should throw error for non-existent recording", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await recordingService.downloadRecording("nonexistent-id", user.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NOT_FOUND");
      }
    });

    test("should throw error for recording without storage path", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const recording = createTestRecording({
        userId: user.id,
        deviceId: device.id,
      });
      (recording as Record<string, unknown>).storagePath = null;
      getMockStore().recordings.set(recording.id, recording);

      try {
        await recordingService.downloadRecording(recording.id, user.id);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("RECORDING_NO_FILE");
      }
    });
  });

  describe("simpleUpload", () => {
    test("should upload small file successfully", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const device = createTestDevice({ userId: user.id });
      getMockStore().devices.set(device.id, device);

      const filename = "small-file.mcap";
      const data = new Uint8Array(1024);
      const checksum = "abc123";

      mockStorageService.upload.mockResolvedValue("https://storage.example.com/recordings/test/small-file.mcap");

      const result = await recordingService.simpleUpload(device.id, user.id, filename, data, checksum);

      expect(result).toBeDefined();
      expect(result.recordingId).toBeDefined();
      expect(result.size).toBe(1024);
      expect(result.url).toContain("storage.example.com");
    });

    test("should throw error for oversized file", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      // Create data larger than chunk size (simple upload limit)
      const oversizedData = new Uint8Array(mockEnv.UPLOAD_CHUNK_SIZE + 1);

      try {
        await recordingService.simpleUpload(device.id, user.id, "large.mcap", oversizedData);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("FILE_TOO_LARGE");
        expect((error as AppError).statusCode).toBe(413);
      }
    });

    test("should throw error for invalid file type", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const data = new Uint8Array(1024);

      try {
        await recordingService.simpleUpload(device.id, user.id, "invalid.exe", data);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("INVALID_FILE_TYPE");
        expect((error as AppError).statusCode).toBe(400);
      }
    });
  });

  describe("initMultipartUpload", () => {
    test("should initialize multipart upload successfully", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const input = {
        filename: "large-file.mcap",
        size: 100 * 1024 * 1024, // 100MB
        checksum: "abc123",
        fileType: "mcap" as const,
      };

      const result = await recordingService.initMultipartUpload(device.id, user.id, input);

      expect(result).toBeDefined();
      expect(result.uploadId).toBeDefined();
      expect(result.chunkSize).toBe(mockEnv.UPLOAD_CHUNK_SIZE);
      expect(result.totalChunks).toBe(Math.ceil(input.size / mockEnv.UPLOAD_CHUNK_SIZE));
    });

    test("should throw error for file exceeding max size", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const input = {
        filename: "huge-file.mcap",
        size: mockEnv.UPLOAD_MAX_FILE_SIZE + 1,
        checksum: "abc123",
        fileType: "mcap" as const,
      };

      try {
        await recordingService.initMultipartUpload(device.id, user.id, input);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("FILE_TOO_LARGE");
        expect((error as AppError).statusCode).toBe(413);
      }
    });

    test("should throw error for invalid file type", async () => {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);

      const input = {
        filename: "invalid.xyz",
        size: 100 * 1024 * 1024,
        checksum: "abc123",
        fileType: "xyz" as unknown as "mcap",
      };

      try {
        await recordingService.initMultipartUpload(device.id, user.id, input);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("INVALID_FILE_TYPE");
        expect((error as AppError).statusCode).toBe(400);
      }
    });
  });

  describe("multipart upload lifecycle", () => {
    async function createSession() {
      const user = createTestUser();
      const device = createTestDevice({ userId: user.id });
      getMockStore().users.set(user.id, user);
      getMockStore().devices.set(device.id, device);
      const result = await recordingService.initMultipartUpload(device.id, user.id, {
        filename: "recording.mcap",
        size: 2,
        checksum: "sha256:a12871fee210fb8619291eaea194581cbd2531e4b23759d225f6806923f63222",
        fileType: "mcap",
      });
      return { user, device, uploadId: result.uploadId };
    }

    test("tracks chunks idempotently and completes a verified upload", async () => {
      const { device, uploadId } = await createSession();
      mockStorageService.download.mockResolvedValue(new Uint8Array([1, 2]));

      const first = await recordingService.uploadChunk(uploadId, device.id, 0, new Uint8Array([1, 2]));
      await recordingService.uploadChunk(uploadId, device.id, 0, new Uint8Array([1, 2]));
      const status = await recordingService.getUploadStatus(uploadId, device.id);
      const result = await recordingService.completeMultipartUpload(uploadId, device.id, {
        parts: [{ index: 0, etag: first.etag }],
      });

      expect(status.uploadedChunks).toEqual([0]);
      expect(result.recordingId).toBeDefined();
      expect(getMockStore().uploadSessions.get(uploadId)?.status).toBe("completed");
    });

    test("rejects a completion request with mismatched parts", async () => {
      const { device, uploadId } = await createSession();
      await recordingService.uploadChunk(uploadId, device.id, 0, new Uint8Array([1, 2]));

      await expect(recordingService.completeMultipartUpload(uploadId, device.id, {
        parts: [{ index: 0, etag: "incorrect" }],
      })).rejects.toMatchObject({ code: "INVALID_UPLOAD_PARTS" });
    });

    test("aborts and removes the final object when checksum verification fails", async () => {
      const { device, uploadId } = await createSession();
      const part = await recordingService.uploadChunk(uploadId, device.id, 0, new Uint8Array([1, 2]));
      mockStorageService.download.mockResolvedValue(new Uint8Array([9, 9]));

      await expect(recordingService.completeMultipartUpload(uploadId, device.id, {
        parts: [{ index: 0, etag: part.etag }],
      })).rejects.toMatchObject({ code: "CHECKSUM_MISMATCH" });

      expect(mockStorageService.delete).toHaveBeenCalled();
      expect(getMockStore().uploadSessions.get(uploadId)?.status).toBe("aborted");
    });

    test("does not expose sessions to a different device", async () => {
      const { uploadId } = await createSession();
      await expect(recordingService.getUploadStatus(uploadId, "other-device"))
        .rejects.toMatchObject({ code: "UPLOAD_NOT_FOUND" });
    });

    test("aborts an in-progress upload", async () => {
      const { device, uploadId } = await createSession();
      await recordingService.abortMultipartUpload(uploadId, device.id);
      expect(mockStorageService.abortMultipartUpload).toHaveBeenCalled();
      expect(getMockStore().uploadSessions.get(uploadId)?.status).toBe("aborted");
    });
  });
});
