/**
 * Unit tests for device.service.ts
 */

import { describe, test, expect, beforeEach, mock } from "bun:test";
import "../../setup";
import { AppError } from "../../../src/middleware/error";
import {
  resetMockStore,
  getMockStore,
} from "../../mocks";
import { createTestUser, createTestDevice } from "../../mocks/factories";
import { generateId } from "../../../src/utils";
import type { Device, DeviceTopic } from "../../../src/db/schema";

// Mock device repository
const mockDeviceRepository = {
  findAll: async (options: {
    userId: string;
    search?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const store = getMockStore();
    let devices = Array.from(store.devices.values()).filter(
      (d) => d.userId === options.userId
    );

    if (options.status) {
      devices = devices.filter((d) => d.status === options.status);
    }

    if (options.search) {
      const search = options.search.toLowerCase();
      devices = devices.filter(
        (d) =>
          d.name.toLowerCase().includes(search) ||
          d.type.toLowerCase().includes(search)
      );
    }

    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;
    const start = (page - 1) * pageSize;
    const data = devices.slice(start, start + pageSize);

    return { data, total: devices.length, page, pageSize };
  },

  findById: async (id: string) => {
    return getMockStore().devices.get(id) ?? null;
  },

  findByIdAndUserId: async (id: string, userId: string) => {
    const device = getMockStore().devices.get(id);
    if (!device || device.userId !== userId) {
      return null;
    }
    return device;
  },

  findByDeviceToken: async (token: string) => {
    for (const device of getMockStore().devices.values()) {
      if (device.deviceToken === token) {
        return device;
      }
    }
    return null;
  },

  findByMachineIdAndUserId: async (machineId: string, userId: string) => {
    for (const device of getMockStore().devices.values()) {
      if (device.machineId === machineId && device.userId === userId) {
        return device;
      }
    }
    return null;
  },

  create: async (data: Partial<Device> & { id: string; userId: string; name: string; type: string }) => {
    const device: Device = {
      id: data.id,
      userId: data.userId,
      orgId: data.orgId ?? null,
      machineId: data.machineId ?? null,
      name: data.name,
      type: data.type,
      model: data.model ?? null,
      serialNumber: data.serialNumber ?? null,
      firmwareVersion: data.firmwareVersion ?? null,
      location: data.location ?? null,
      ipAddress: data.ipAddress ?? null,
      status: data.status ?? "offline",
      enabled: data.enabled ?? true,
      lastSeen: data.lastSeen ?? null,
      deviceToken: data.deviceToken ?? null,
      deviceTokenExpiresAt: data.deviceTokenExpiresAt ?? null,
      agentVersion: data.agentVersion ?? null,
      agentStatus: data.agentStatus ?? "stopped",
      agentUptime: data.agentUptime ?? null,
      cpuUsage: data.cpuUsage ?? null,
      memoryUsage: data.memoryUsage ?? null,
      diskUsage: data.diskUsage ?? null,
      rosDistro: data.rosDistro ?? null,
      rosNodeCount: data.rosNodeCount ?? null,
      rosTopicCount: data.rosTopicCount ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    getMockStore().devices.set(device.id, device);
    return device;
  },

  update: async (id: string, userId: string, data: Partial<Device>) => {
    const device = getMockStore().devices.get(id);
    if (!device || device.userId !== userId) {
      return null;
    }
    const updated = { ...device, ...data, updatedAt: new Date() };
    getMockStore().devices.set(id, updated);
    return updated;
  },

  updateById: async (id: string, data: Partial<Device>) => {
    const device = getMockStore().devices.get(id);
    if (!device) {
      return null;
    }
    const updated = { ...device, ...data, updatedAt: new Date() };
    getMockStore().devices.set(id, updated);
    return updated;
  },

  delete: async (id: string, userId: string) => {
    const device = getMockStore().devices.get(id);
    if (!device || device.userId !== userId) {
      return false;
    }
    return getMockStore().devices.delete(id);
  },

  getTopics: async (deviceId: string): Promise<DeviceTopic[]> => {
    return Array.from(getMockStore().deviceTopics.values()).filter(
      (t) => t.deviceId === deviceId
    );
  },

  updateTopics: async (
    deviceId: string,
    topics: { id: string; name: string; type: string; frequency?: number }[]
  ) => {
    // Delete existing
    for (const [key, topic] of getMockStore().deviceTopics.entries()) {
      if (topic.deviceId === deviceId) {
        getMockStore().deviceTopics.delete(key);
      }
    }
    // Add new
    for (const t of topics) {
      const topic: DeviceTopic = {
        id: t.id,
        deviceId,
        name: t.name,
        type: t.type,
        frequency: t.frequency ?? null,
        updatedAt: new Date(),
      };
      getMockStore().deviceTopics.set(t.id, topic);
    }
  },
};

// Type for the device service module
type DeviceServiceModule = typeof import("../../src/services/device.service");

describe("DeviceService", () => {
  let deviceService: DeviceServiceModule["deviceService"];
  let testUser: ReturnType<typeof createTestUser>;

  beforeEach(async () => {
    resetMockStore();

    // Create test user
    testUser = createTestUser();
    getMockStore().users.set(testUser.id, testUser);

    // Mock the device repository
    mock.module("../../../src/repositories", () => ({
      deviceRepository: mockDeviceRepository,
    }));

    // Re-import device service
    const module = await import("../../../src/services/device.service");
    deviceService = module.deviceService;
  });

  describe("getDevices", () => {
    test("should return empty list for user with no devices", async () => {
      const result = await deviceService.getDevices(testUser.id, {});

      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
    });

    test("should return all devices for user", async () => {
      // Create devices for test user
      const device1 = createTestDevice({ userId: testUser.id, name: "Device 1" });
      const device2 = createTestDevice({ userId: testUser.id, name: "Device 2" });
      getMockStore().devices.set(device1.id, device1);
      getMockStore().devices.set(device2.id, device2);

      const result = await deviceService.getDevices(testUser.id, {});

      expect(result.data.length).toBe(2);
      expect(result.total).toBe(2);
    });

    test("should not return devices from other users", async () => {
      const otherUser = createTestUser();
      getMockStore().users.set(otherUser.id, otherUser);

      const ownDevice = createTestDevice({ userId: testUser.id, name: "Own Device" });
      const otherDevice = createTestDevice({ userId: otherUser.id, name: "Other Device" });
      getMockStore().devices.set(ownDevice.id, ownDevice);
      getMockStore().devices.set(otherDevice.id, otherDevice);

      const result = await deviceService.getDevices(testUser.id, {});

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.name).toBe("Own Device");
    });

    test("should filter by status", async () => {
      const onlineDevice = createTestDevice({ userId: testUser.id, status: "online" });
      const offlineDevice = createTestDevice({ userId: testUser.id, status: "offline" });
      getMockStore().devices.set(onlineDevice.id, onlineDevice);
      getMockStore().devices.set(offlineDevice.id, offlineDevice);

      const result = await deviceService.getDevices(testUser.id, { status: "online" });

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.status).toBe("online");
    });

    test("should filter by search term", async () => {
      const robotDevice = createTestDevice({ userId: testUser.id, name: "Robot Arm" });
      const sensorDevice = createTestDevice({ userId: testUser.id, name: "Temperature Sensor" });
      getMockStore().devices.set(robotDevice.id, robotDevice);
      getMockStore().devices.set(sensorDevice.id, sensorDevice);

      const result = await deviceService.getDevices(testUser.id, { search: "robot" });

      expect(result.data.length).toBe(1);
      expect(result.data[0]!.name).toBe("Robot Arm");
    });

    test("should handle pagination", async () => {
      // Create 25 devices
      for (let i = 0; i < 25; i++) {
        const device = createTestDevice({ userId: testUser.id, name: `Device ${i}` });
        getMockStore().devices.set(device.id, device);
      }

      const result = await deviceService.getDevices(testUser.id, { page: 1, pageSize: 10 });

      expect(result.data.length).toBe(10);
      expect(result.total).toBe(25);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(10);
    });
  });

  describe("getDevice", () => {
    test("should return device for valid ID and user", async () => {
      const device = createTestDevice({ userId: testUser.id, name: "Test Device" });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.getDevice(device.id, testUser.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(device.id);
      expect(result.name).toBe("Test Device");
    });

    test("should throw error for non-existent device", async () => {
      try {
        await deviceService.getDevice("non-existent-id", testUser.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should throw error for device owned by another user", async () => {
      const otherUser = createTestUser();
      const device = createTestDevice({ userId: otherUser.id });
      getMockStore().devices.set(device.id, device);

      try {
        await deviceService.getDevice(device.id, testUser.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });
  });

  describe("createDevice", () => {
    test("should create a new device", async () => {
      const input = {
        name: "New Device",
        type: "ROS 2",
        model: "Custom",
        location: "Lab 1",
      };

      const result = await deviceService.createDevice(testUser.id, input);

      expect(result).toBeDefined();
      expect(result.name).toBe("New Device");
      expect(result.type).toBe("ROS 2");
      expect(result.model).toBe("Custom");
      expect(result.location).toBe("Lab 1");
      expect(result.id).toBeDefined();
      expect(result.createdAt).toBeDefined();
    });

    test("should create device with minimal input", async () => {
      const input = {
        name: "Minimal Device",
        type: "Custom",
      };

      const result = await deviceService.createDevice(testUser.id, input);

      expect(result.name).toBe("Minimal Device");
      expect(result.type).toBe("Custom");
      expect(result.model).toBeNull();
      expect(result.location).toBeNull();
    });
  });

  describe("updateDevice", () => {
    test("should update device fields", async () => {
      const device = createTestDevice({ userId: testUser.id, name: "Old Name" });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.updateDevice(device.id, testUser.id, {
        name: "New Name",
        location: "Updated Location",
      });

      expect(result.name).toBe("New Name");
      expect(result.location).toBe("Updated Location");
    });

    test("should throw error for non-existent device", async () => {
      try {
        await deviceService.updateDevice("non-existent", testUser.id, { name: "New" });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });

    test("should throw error for device owned by another user", async () => {
      const otherUser = createTestUser();
      const device = createTestDevice({ userId: otherUser.id });
      getMockStore().devices.set(device.id, device);

      try {
        await deviceService.updateDevice(device.id, testUser.id, { name: "New" });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });
  });

  describe("deleteDevice", () => {
    test("should delete existing device", async () => {
      const device = createTestDevice({ userId: testUser.id });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.deleteDevice(device.id, testUser.id);

      expect(result).toBe(true);
      expect(getMockStore().devices.has(device.id)).toBe(false);
    });

    test("should return false for non-existent device", async () => {
      const result = await deviceService.deleteDevice("non-existent", testUser.id);
      expect(result).toBe(false);
    });

    test("should not delete device owned by another user", async () => {
      const otherUser = createTestUser();
      const device = createTestDevice({ userId: otherUser.id });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.deleteDevice(device.id, testUser.id);

      expect(result).toBe(false);
      expect(getMockStore().devices.has(device.id)).toBe(true);
    });
  });

  describe("generateDeviceToken", () => {
    test("should generate a token for valid device", async () => {
      const device = createTestDevice({ userId: testUser.id });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.generateDeviceToken(device.id, testUser.id);

      expect(result.token).toBeDefined();
      expect(result.token.length).toBeGreaterThan(0);
      expect(result.expiresAt).toBeDefined();

      // Verify token was stored
      const updatedDevice = getMockStore().devices.get(device.id);
      expect(updatedDevice!.deviceToken).toBe(result.token);
    });

    test("should throw error for non-existent device", async () => {
      try {
        await deviceService.generateDeviceToken("non-existent", testUser.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });
  });

  describe("registerDevice", () => {
    test("should create new device for new machineId", async () => {
      const input = {
        name: "New Robot",
        type: "ROS 2",
        machineId: "machine-123",
        ipAddress: "192.168.1.100",
      };

      const result = await deviceService.registerDevice(testUser.id, input);

      expect(result.isNew).toBe(true);
      expect(result.device.name).toBe("New Robot");
      expect(result.token).toBeDefined();
    });

    test("should return existing device for same machineId", async () => {
      const existingDevice = createTestDevice({
        userId: testUser.id,
        machineId: "machine-existing",
        name: "Existing Device",
      });
      getMockStore().devices.set(existingDevice.id, existingDevice);

      const input = {
        name: "New Name",
        type: "ROS 2",
        machineId: "machine-existing",
        ipAddress: "192.168.1.200",
      };

      const result = await deviceService.registerDevice(testUser.id, input);

      expect(result.isNew).toBe(false);
      expect(result.device.id).toBe(existingDevice.id);
      expect(result.token).toBeDefined();
    });
  });

  describe("setDeviceEnabled", () => {
    test("should enable a disabled device", async () => {
      const device = createTestDevice({ userId: testUser.id, enabled: false });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.setDeviceEnabled(device.id, testUser.id, true);

      expect(result.enabled).toBe(true);
    });

    test("should disable an enabled device", async () => {
      const device = createTestDevice({ userId: testUser.id, enabled: true });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.setDeviceEnabled(device.id, testUser.id, false);

      expect(result.enabled).toBe(false);
    });

    test("should throw error for non-existent device", async () => {
      try {
        await deviceService.setDeviceEnabled("non-existent", testUser.id, true);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });
  });

  describe("getDeviceByToken", () => {
    test("should return device for valid token", async () => {
      const device = createTestDevice({
        userId: testUser.id,
        deviceToken: "valid-token",
        deviceTokenExpiresAt: new Date(Date.now() + 100000),
      });
      // Need to update the device in store with these fields
      const deviceWithToken = {
        ...device,
        deviceToken: "valid-token",
        deviceTokenExpiresAt: new Date(Date.now() + 100000),
      };
      getMockStore().devices.set(device.id, deviceWithToken);

      const result = await deviceService.getDeviceByToken("valid-token");

      expect(result).not.toBeNull();
      expect(result!.id).toBe(device.id);
    });

    test("should return null for invalid token", async () => {
      const result = await deviceService.getDeviceByToken("invalid-token");
      expect(result).toBeNull();
    });

    test("should return null for expired token", async () => {
      const device = createTestDevice({
        userId: testUser.id,
      });
      const deviceWithExpiredToken = {
        ...device,
        deviceToken: "expired-token",
        deviceTokenExpiresAt: new Date(Date.now() - 1000), // Expired
      };
      getMockStore().devices.set(device.id, deviceWithExpiredToken);

      const result = await deviceService.getDeviceByToken("expired-token");

      expect(result).toBeNull();
    });
  });

  describe("getDeviceAgentInfo", () => {
    test("should return agent info for valid device", async () => {
      const device = createTestDevice({
        userId: testUser.id,
        agentVersion: "1.0.0",
        agentStatus: "running",
        agentUptime: 3600,
        cpuUsage: 45.5,
        memoryUsage: 60.0,
        diskUsage: 25.0,
        rosDistro: "humble",
        rosNodeCount: 5,
        rosTopicCount: 10,
        lastSeen: new Date(),
      });
      getMockStore().devices.set(device.id, device);

      const result = await deviceService.getDeviceAgentInfo(device.id, testUser.id);

      expect(result.agentInfo.version).toBe("1.0.0");
      expect(result.agentInfo.status).toBe("running");
      expect(result.agentInfo.uptime).toBe(3600);
      expect(result.systemInfo.cpuUsage).toBe(45.5);
      expect(result.systemInfo.memoryUsage).toBe(60.0);
      expect(result.systemInfo.rosDistro).toBe("humble");
    });

    test("should throw error for non-existent device", async () => {
      try {
        await deviceService.getDeviceAgentInfo("non-existent", testUser.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });
  });

  describe("getDeviceTopics", () => {
    test("should return topics for valid device", async () => {
      const device = createTestDevice({ userId: testUser.id });
      getMockStore().devices.set(device.id, device);

      // Add some topics
      const topic1: DeviceTopic = {
        id: generateId(),
        deviceId: device.id,
        name: "/camera/image",
        type: "sensor_msgs/Image",
        frequency: 30,
        updatedAt: new Date(),
      };
      const topic2: DeviceTopic = {
        id: generateId(),
        deviceId: device.id,
        name: "/odom",
        type: "nav_msgs/Odometry",
        frequency: 50,
        updatedAt: new Date(),
      };
      getMockStore().deviceTopics.set(topic1.id, topic1);
      getMockStore().deviceTopics.set(topic2.id, topic2);

      const result = await deviceService.getDeviceTopics(device.id, testUser.id);

      expect(result.length).toBe(2);
      expect(result[0]!.name).toBeDefined();
      expect(result[0]!.type).toBeDefined();
    });

    test("should throw error for non-existent device", async () => {
      try {
        await deviceService.getDeviceTopics("non-existent", testUser.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DEVICE_NOT_FOUND");
      }
    });
  });
});
