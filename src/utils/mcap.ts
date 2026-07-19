import { McapIndexedReader } from "@mcap/core";
import { Bag } from "@lichtblick/rosbag";

const MCAP_MAGIC = new Uint8Array([0x89, 0x4d, 0x43, 0x41, 0x50, 0x30, 0x0d, 0x0a]);
const ROSBAG_MAGIC = new TextEncoder().encode("#ROSBAG V2.0\n");

function hasHeader(data: Uint8Array, header: Uint8Array): boolean {
  return data.length >= header.length && header.every((byte, index) => data[index] === byte);
}

/**
 * Metadata extracted from a recording file
 */
export interface RecordingFileMetadata {
  startTime: Date | undefined;
  endTime: Date | undefined;
  duration: number; // in seconds
  messageCount: number;
  topics: Array<{
    name: string;
    messageCount: number;
    schemaName: string | undefined;
  }>;
}

/**
 * Helper class to read data from a Uint8Array (for MCAP)
 */
class Uint8ArrayReadable {
  #data: Uint8Array;

  constructor(data: Uint8Array) {
    this.#data = data;
  }

  async size(): Promise<bigint> {
    return BigInt(this.#data.length);
  }

  async read(offset: bigint, size: bigint): Promise<Uint8Array> {
    const start = Number(offset);
    const end = start + Number(size);
    return this.#data.slice(start, end);
  }
}

/**
 * Helper class to read Bag data from a Uint8Array
 * Implements the Filelike interface expected by @lichtblick/rosbag
 */
class Uint8ArrayBagReader {
  #data: Uint8Array;

  constructor(data: Uint8Array) {
    this.#data = data;
  }

  size(): number {
    return this.#data.length;
  }

  async read(offset: number, length: number): Promise<Uint8Array> {
    return this.#data.slice(offset, offset + length);
  }
}

/**
 * Extract metadata from an MCAP file
 * @param data - The MCAP file data as Uint8Array
 * @returns Extracted metadata or undefined if parsing fails
 */
export async function extractMcapMetadata(
  data: Uint8Array
): Promise<RecordingFileMetadata | undefined> {
  if (!hasHeader(data, MCAP_MAGIC)) {
    return undefined;
  }

  try {
    const readable = new Uint8ArrayReadable(data);
    const reader = await McapIndexedReader.Initialize({ readable });

    // Get statistics from the reader
    const statistics = reader.statistics;

    let startTime: Date | undefined;
    let endTime: Date | undefined;
    let duration = 0;
    let messageCount = 0;

    if (statistics) {
      // MCAP timestamps are in nanoseconds
      if (statistics.messageStartTime > 0n) {
        startTime = new Date(Number(statistics.messageStartTime / 1_000_000n));
      }
      if (statistics.messageEndTime > 0n) {
        endTime = new Date(Number(statistics.messageEndTime / 1_000_000n));
      }
      if (startTime && endTime) {
        duration = (endTime.getTime() - startTime.getTime()) / 1000; // Convert to seconds
      }
      messageCount = Number(statistics.messageCount);
    }

    // Extract topic information from channels
    const topics: RecordingFileMetadata["topics"] = [];
    const channelsInfo = reader.channelsById;
    const schemasInfo = reader.schemasById;

    for (const [, channel] of channelsInfo) {
      const schema = channel.schemaId ? schemasInfo.get(channel.schemaId) : undefined;

      // Get message count for this channel from statistics
      let channelMessageCount = 0;
      if (statistics?.channelMessageCounts) {
        const count = statistics.channelMessageCounts.get(channel.id);
        if (count !== undefined) {
          channelMessageCount = Number(count);
        }
      }

      topics.push({
        name: channel.topic,
        messageCount: channelMessageCount,
        schemaName: schema?.name,
      });
    }

    return {
      startTime,
      endTime,
      duration,
      messageCount,
      topics,
    };
  } catch (error) {
    console.error("Failed to extract MCAP metadata:", error);
    return undefined;
  }
}

/**
 * Extract metadata from a ROS bag file
 * @param data - The bag file data as Uint8Array
 * @returns Extracted metadata or undefined if parsing fails
 */
export async function extractBagMetadata(
  data: Uint8Array
): Promise<RecordingFileMetadata | undefined> {
  if (!hasHeader(data, ROSBAG_MAGIC)) {
    return undefined;
  }

  try {
    const reader = new Uint8ArrayBagReader(data);
    const bag = new Bag(reader);
    await bag.open();

    // Calculate message counts per topic
    const numMessagesByConnectionIndex = Array.from(bag.connections.values(), () => 0n);
    let totalMessages = 0n;

    for (const chunk of bag.chunkInfos) {
      for (const { conn, count } of chunk.connections) {
        const current = numMessagesByConnectionIndex[conn];
        if (current != undefined) {
          numMessagesByConnectionIndex[conn] = current + BigInt(count);
        }
        totalMessages += BigInt(count);
      }
    }

    // Build topic information
    const topicInfosByTopic = new Map<string, { name: string; messageCount: number; schemaName: string | undefined }>();

    for (const { topic, type: schemaName, conn } of bag.connections.values()) {
      const info = topicInfosByTopic.get(topic);
      const numMessages = numMessagesByConnectionIndex[conn];

      if (info != undefined) {
        if (numMessages != undefined) {
          info.messageCount += Number(numMessages);
        }
      } else {
        topicInfosByTopic.set(topic, {
          name: topic,
          schemaName: schemaName ?? undefined,
          messageCount: numMessages != undefined ? Number(numMessages) : 0,
        });
      }
    }

    const topics = [...topicInfosByTopic.values()].sort((a, b) => a.name.localeCompare(b.name));

    // Convert bag time to Date
    // Bag time is { sec: number, nsec: number }
    let startTime: Date | undefined;
    let endTime: Date | undefined;
    let duration = 0;

    if (bag.startTime) {
      startTime = new Date(bag.startTime.sec * 1000 + bag.startTime.nsec / 1_000_000);
    }
    if (bag.endTime) {
      endTime = new Date(bag.endTime.sec * 1000 + bag.endTime.nsec / 1_000_000);
    }
    if (startTime && endTime) {
      duration = (endTime.getTime() - startTime.getTime()) / 1000;
    }

    return {
      startTime,
      endTime,
      duration,
      messageCount: Number(totalMessages),
      topics,
    };
  } catch (error) {
    console.error("Failed to extract bag metadata:", error);
    return undefined;
  }
}

/**
 * Extract metadata from a recording file based on its extension
 * @param data - The file data as Uint8Array
 * @param filename - The filename to determine the file type
 * @returns Extracted metadata or undefined if parsing fails
 */
export async function extractRecordingMetadata(
  data: Uint8Array,
  filename: string
): Promise<RecordingFileMetadata | undefined> {
  const ext = filename.split(".").pop()?.toLowerCase();

  if (ext === "mcap") {
    return extractMcapMetadata(data);
  } else if (ext === "bag") {
    return extractBagMetadata(data);
  }

  // db3 files (ROS 2 SQLite bags) would require a different parser
  // For now, return undefined for unsupported formats
  return undefined;
}

// Re-export for backward compatibility
export { RecordingFileMetadata as McapMetadata };
