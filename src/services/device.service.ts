import { deviceRepository } from "../repositories";
import { AppError } from "../middleware";
import { generateId, generateToken } from "../utils";
import type { Device, DeviceTopic } from "../db/schema";
import type {
  DeviceResponse,
  DeviceTopicResponse,
  DeviceListResponse,
  CreateDeviceInput,
  UpdateDeviceInput,
  DeviceListQuery,
  AgentHeartbeatInput,
  HeartbeatResponse,
  AgentRegisterInput,
  AgentRegisterResponse,
} from "../types";

// ===== Helper Functions =====

function toDeviceResponse(device: Device): DeviceResponse {
  return {
    id: device.id,
    name: device.name,
    type: device.type,
    model: device.model,
    serialNumber: device.serialNumber,
    firmwareVersion: device.firmwareVersion,
    location: device.location,
    ipAddress: device.ipAddress,
    status: device.status,
    enabled: device.enabled,
    lastSeen: device.lastSeen?.toISOString() ?? null,
    agentVersion: device.agentVersion,
    agentStatus: device.agentStatus,
    agentUptime: device.agentUptime,
    cpuUsage: device.cpuUsage,
    memoryUsage: device.memoryUsage,
    diskUsage: device.diskUsage,
    rosDistro: device.rosDistro,
    rosNodeCount: device.rosNodeCount,
    rosTopicCount: device.rosTopicCount,
    createdAt: device.createdAt.toISOString(),
    updatedAt: device.updatedAt.toISOString(),
  };
}

function toTopicResponse(topic: DeviceTopic): DeviceTopicResponse {
  return {
    id: topic.id,
    name: topic.name,
    type: topic.type,
    frequency: topic.frequency,
  };
}

// ===== Service =====

export const deviceService = {
  /**
   * Get all devices for a user with filtering and pagination
   * If orgId is provided, get devices for that organization
   * If orgId is not provided, get user's personal devices (no org)
   */
  async getDevices(
    userId: string,
    query: DeviceListQuery
  ): Promise<DeviceListResponse> {
    const result = await deviceRepository.findAll({
      userId,
      orgId: query.orgId,
      search: query.search,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      data: result.data.map(toDeviceResponse),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    };
  },

  /**
   * Get a specific device by ID
   */
  async getDevice(deviceId: string, userId: string): Promise<DeviceResponse> {
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }
    return toDeviceResponse(device);
  },

  /**
   * Get device topics
   */
  async getDeviceTopics(
    deviceId: string,
    userId: string
  ): Promise<DeviceTopicResponse[]> {
    // Verify ownership
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const topics = await deviceRepository.getTopics(deviceId);
    return topics.map(toTopicResponse);
  },

  /**
   * Create a new device
   */
  async createDevice(
    userId: string,
    input: CreateDeviceInput
  ): Promise<DeviceResponse> {
    const device = await deviceRepository.create({
      id: generateId(),
      userId,
      orgId: input.orgId,
      name: input.name,
      type: input.type,
      model: input.model,
      serialNumber: input.serialNumber,
      firmwareVersion: input.firmwareVersion,
      location: input.location,
      ipAddress: input.ipAddress,
    });

    return toDeviceResponse(device);
  },

  /**
   * Update an existing device
   */
  async updateDevice(
    deviceId: string,
    userId: string,
    input: UpdateDeviceInput
  ): Promise<DeviceResponse> {
    const updated = await deviceRepository.update(deviceId, userId, input);
    if (!updated) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    return toDeviceResponse(updated);
  },

  /**
   * Delete a device
   */
  async deleteDevice(deviceId: string, userId: string): Promise<boolean> {
    const deleted = await deviceRepository.delete(deviceId, userId);
    return deleted;
  },

  /**
   * Generate a new device token for agent authentication
   */
  async generateDeviceToken(
    deviceId: string,
    userId: string
  ): Promise<{ token: string; expiresAt: string }> {
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const token = generateToken();
    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

    await deviceRepository.update(deviceId, userId, {
      deviceToken: token,
      deviceTokenExpiresAt: expiresAt,
    });

    return {
      token,
      expiresAt: expiresAt.toISOString(),
    };
  },

  /**
   * Register a device via Agent
   * If device with same machineId exists for the user, returns existing device with new token
   */
  async registerDevice(
    userId: string,
    input: AgentRegisterInput
  ): Promise<AgentRegisterResponse> {
    // Check if device with same machineId already exists for this user
    const existingDevice = await deviceRepository.findByMachineIdAndUserId(
      input.machineId,
      userId
    );

    const token = generateToken();
    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

    if (existingDevice) {
      // Update existing device with new token and IP
      const updated = await deviceRepository.updateById(existingDevice.id, {
        deviceToken: token,
        deviceTokenExpiresAt: expiresAt,
        ipAddress: input.ipAddress,
        status: "online",
        lastSeen: new Date(),
      });

      return {
        device: toDeviceResponse(updated!),
        token,
        isNew: false,
      };
    }

    // Create new device
    const device = await deviceRepository.create({
      id: generateId(),
      userId,
      machineId: input.machineId,
      name: input.name,
      type: input.type,
      ipAddress: input.ipAddress,
      deviceToken: token,
      deviceTokenExpiresAt: expiresAt,
      status: "online",
      lastSeen: new Date(),
    });

    return {
      device: toDeviceResponse(device),
      token,
      isNew: true,
    };
  },

  /**
   * Handle agent heartbeat (called by device agent, device already verified by middleware)
   */
  async handleHeartbeat(
    deviceId: string,
    input: AgentHeartbeatInput
  ): Promise<HeartbeatResponse> {
    // Extract data from structured input
    const { status, topics } = input;

    // Update device with heartbeat data
    const updateData: Parameters<typeof deviceRepository.updateById>[1] = {
      status: status.online ? "online" : "offline",
      lastSeen: new Date(),
      agentVersion: status.agent.version,
      agentStatus: "running", // Agent sending heartbeat means it's running
      agentUptime: status.system.uptime,
      cpuUsage: status.system.cpuUsage,
      memoryUsage: status.system.memoryUsage,
      diskUsage: status.system.diskUsage,
      rosDistro: status.ros?.distro,
      rosNodeCount: status.ros?.nodeCount,
      rosTopicCount: status.ros?.topicCount,
    };

    const updated = await deviceRepository.updateById(deviceId, updateData);
    if (!updated) {
      throw new AppError("DEVICE_UPDATE_FAILED", "Failed to update device", 500);
    }

    // Update topics if provided
    if (topics) {
      await deviceRepository.updateTopics(
        deviceId,
        topics.map((t) => ({
          id: t.id,
          name: t.name,
          type: t.type,
          frequency: t.frequency,
        }))
      );
    }

    return {
      ack: true,
      serverTime: new Date().toISOString(),
    };
  },

  /**
   * Get device by token (for agent authentication middleware)
   */
  async getDeviceByToken(token: string): Promise<Device | null> {
    const device = await deviceRepository.findByDeviceToken(token);
    if (!device) {
      return null;
    }

    // Check token expiry
    if (
      device.deviceTokenExpiresAt &&
      device.deviceTokenExpiresAt < new Date()
    ) {
      return null;
    }

    return device;
  },

  /**
   * Enable or disable a device
   */
  async setDeviceEnabled(
    deviceId: string,
    userId: string,
    enabled: boolean
  ): Promise<DeviceResponse> {
    const updated = await deviceRepository.update(deviceId, userId, { enabled });
    if (!updated) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }
    return toDeviceResponse(updated);
  },

  /**
   * Get device agent info
   */
  async getDeviceAgentInfo(
    deviceId: string,
    userId: string
  ): Promise<{
    agentInfo: {
      version: string | null;
      status: "running" | "stopped" | "error" | null;
      uptime: number | null;
      lastHeartbeat: string | null;
    };
    systemInfo: {
      cpuUsage: number | null;
      memoryUsage: number | null;
      diskUsage: number | null;
      rosDistro: string | null;
      rosNodeCount: number | null;
      rosTopicCount: number | null;
    };
  }> {
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    return {
      agentInfo: {
        version: device.agentVersion,
        status: device.agentStatus,
        uptime: device.agentUptime,
        lastHeartbeat: device.lastSeen?.toISOString() ?? null,
      },
      systemInfo: {
        cpuUsage: device.cpuUsage,
        memoryUsage: device.memoryUsage,
        diskUsage: device.diskUsage,
        rosDistro: device.rosDistro,
        rosNodeCount: device.rosNodeCount,
        rosTopicCount: device.rosTopicCount,
      },
    };
  },
};
