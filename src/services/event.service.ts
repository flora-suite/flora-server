import { eventRepository, deviceRepository } from "../repositories";
import type { EventWithDevice } from "../repositories/event.repository";
import { AppError } from "../middleware";
import { generateId } from "../utils";
import type { DeviceEvent } from "../db/schema";
import type {
  DeviceEventResponse,
  EventListResponse,
  CreateEventInput,
  UpdateEventInput,
  EventListQuery,
} from "../types";

// ===== Global Event Types =====

export interface GlobalEventListQuery {
  orgId?: string;
  deviceId?: string;
  eventType?: "maintenance" | "upgrade" | "repair" | "replacement" | "inspection" | "other";
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface GlobalEventResponse {
  id: string;
  deviceId: string;
  deviceName: string | null;
  eventType: "maintenance" | "upgrade" | "repair" | "replacement" | "inspection" | "other";
  description: string;
  startTime: string;
  duration: number;
  metadata: Record<string, string>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GlobalEventListResponse {
  data: GlobalEventResponse[];
  total: number;
  page: number;
  pageSize: number;
}

// ===== Helper Functions =====

function toEventResponse(event: DeviceEvent): DeviceEventResponse {
  return {
    id: event.id,
    deviceId: event.deviceId,
    eventType: event.eventType,
    description: event.description,
    startTime: event.startTime.toISOString(),
    duration: event.duration,
    metadata: event.metadata ?? {},
    createdBy: event.createdBy,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

function toGlobalEventResponse(event: EventWithDevice): GlobalEventResponse {
  return {
    id: event.id,
    deviceId: event.deviceId,
    deviceName: event.deviceName,
    eventType: event.eventType,
    description: event.description,
    startTime: event.startTime.toISOString(),
    duration: event.duration,
    metadata: event.metadata ?? {},
    createdBy: event.createdBy,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

// ===== Service =====

export const eventService = {
  /**
   * Get all events for a device with filtering and pagination
   */
  async getEvents(
    deviceId: string,
    userId: string,
    query: EventListQuery
  ): Promise<EventListResponse> {
    // Verify device ownership
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const result = await eventRepository.findAll({
      deviceId,
      eventType: query.eventType,
      startDate: query.startDate ? new Date(query.startDate) : undefined,
      endDate: query.endDate ? new Date(query.endDate) : undefined,
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      data: result.data.map(toEventResponse),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    };
  },

  /**
   * Get a specific event by ID
   */
  async getEvent(
    eventId: string,
    deviceId: string,
    userId: string
  ): Promise<DeviceEventResponse> {
    // Verify device ownership
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const event = await eventRepository.findByIdAndDeviceId(eventId, deviceId);
    if (!event) {
      throw new AppError("EVENT_NOT_FOUND", "Event not found", 404);
    }

    return toEventResponse(event);
  },

  /**
   * Create a new event
   */
  async createEvent(
    deviceId: string,
    userId: string,
    input: CreateEventInput
  ): Promise<DeviceEventResponse> {
    // Verify device ownership
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const event = await eventRepository.create({
      id: generateId(),
      deviceId,
      eventType: input.eventType,
      description: input.description,
      startTime: new Date(input.startTime),
      duration: input.duration,
      metadata: input.metadata ?? {},
      createdBy: userId,
    });

    return toEventResponse(event);
  },

  /**
   * Update an existing event
   */
  async updateEvent(
    eventId: string,
    deviceId: string,
    userId: string,
    input: UpdateEventInput
  ): Promise<DeviceEventResponse> {
    // Verify device ownership
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const updateData: Parameters<typeof eventRepository.update>[2] = {};

    if (input.eventType !== undefined) {
      updateData.eventType = input.eventType;
    }
    if (input.description !== undefined) {
      updateData.description = input.description;
    }
    if (input.startTime !== undefined) {
      updateData.startTime = new Date(input.startTime);
    }
    if (input.duration !== undefined) {
      updateData.duration = input.duration;
    }
    if (input.metadata !== undefined) {
      updateData.metadata = input.metadata;
    }

    const updated = await eventRepository.update(eventId, deviceId, updateData);
    if (!updated) {
      throw new AppError("EVENT_NOT_FOUND", "Event not found", 404);
    }

    return toEventResponse(updated);
  },

  /**
   * Delete an event
   */
  async deleteEvent(
    eventId: string,
    deviceId: string,
    userId: string
  ): Promise<boolean> {
    // Verify device ownership
    const device = await deviceRepository.findByIdAndUserId(deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const deleted = await eventRepository.delete(eventId, deviceId);
    return deleted;
  },

  // ===== Global Event Methods =====

  /**
   * Get all events for a user (across all their devices)
   */
  async getAllEvents(
    userId: string,
    query: GlobalEventListQuery
  ): Promise<GlobalEventListResponse> {
    const result = await eventRepository.findAllForUser({
      userId,
      orgId: query.orgId,
      deviceId: query.deviceId,
      eventType: query.eventType,
      startDate: query.startDate ? new Date(query.startDate) : undefined,
      endDate: query.endDate ? new Date(query.endDate) : undefined,
      search: query.search,
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      data: result.data.map(toGlobalEventResponse),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    };
  },

  /**
   * Get a specific event by ID (for global endpoint)
   */
  async getEventById(
    eventId: string,
    userId: string
  ): Promise<GlobalEventResponse> {
    const event = await eventRepository.findByIdForUser(eventId, userId);
    if (!event) {
      throw new AppError("EVENT_NOT_FOUND", "Event not found", 404);
    }

    return toGlobalEventResponse(event);
  },

  /**
   * Create a new event (for global endpoint - deviceId comes from input)
   */
  async createGlobalEvent(
    userId: string,
    input: {
      deviceId: string;
      eventType: "maintenance" | "upgrade" | "repair" | "replacement" | "inspection" | "other";
      description: string;
      startTime: string;
      duration: number;
      metadata?: Record<string, string>;
    }
  ): Promise<GlobalEventResponse> {
    // Verify device ownership
    const device = await deviceRepository.findByIdAndUserId(input.deviceId, userId);
    if (!device) {
      throw new AppError("DEVICE_NOT_FOUND", "Device not found", 404);
    }

    const event = await eventRepository.create({
      id: generateId(),
      deviceId: input.deviceId,
      eventType: input.eventType,
      description: input.description,
      startTime: new Date(input.startTime),
      duration: input.duration,
      metadata: input.metadata ?? {},
      createdBy: userId,
    });

    return {
      ...toEventResponse(event),
      deviceName: device.name,
    };
  },

  /**
   * Update an event (for global endpoint)
   */
  async updateGlobalEvent(
    eventId: string,
    userId: string,
    input: UpdateEventInput
  ): Promise<GlobalEventResponse> {
    const updateData: Parameters<typeof eventRepository.updateForUser>[2] = {};

    if (input.eventType !== undefined) {
      updateData.eventType = input.eventType;
    }
    if (input.description !== undefined) {
      updateData.description = input.description;
    }
    if (input.startTime !== undefined) {
      updateData.startTime = new Date(input.startTime);
    }
    if (input.duration !== undefined) {
      updateData.duration = input.duration;
    }
    if (input.metadata !== undefined) {
      updateData.metadata = input.metadata;
    }

    const updated = await eventRepository.updateForUser(eventId, userId, updateData);
    if (!updated) {
      throw new AppError("EVENT_NOT_FOUND", "Event not found", 404);
    }

    return toGlobalEventResponse(updated);
  },

  /**
   * Delete an event (for global endpoint)
   */
  async deleteGlobalEvent(
    eventId: string,
    userId: string
  ): Promise<boolean> {
    const deleted = await eventRepository.deleteForUser(eventId, userId);
    return deleted;
  },
};
