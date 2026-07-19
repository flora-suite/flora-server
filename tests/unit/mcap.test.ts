import { describe, expect, spyOn, test } from "bun:test";
import { extractBagMetadata, extractMcapMetadata } from "../../src/utils/mcap";

describe("recording metadata extraction", () => {
  test("returns undefined without logging for an invalid MCAP header", async () => {
    const errorSpy = spyOn(console, "error");

    const result = await extractMcapMetadata(new Uint8Array(1024));

    expect(result).toBeUndefined();
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  test("returns undefined without logging for an invalid ROS bag header", async () => {
    const errorSpy = spyOn(console, "error");

    const result = await extractBagMetadata(new Uint8Array(1024));

    expect(result).toBeUndefined();
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
