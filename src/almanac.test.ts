import { describe, expect, test } from "bun:test";
import { buildWeatherAlmanac } from "./almanac";
import { makeDefaultWeatherState } from "./shared";
import { buildMessageWeatherMetadata } from "./story-history";
import { normalizeWorldConfig } from "./world-config";

describe("weather chronicle / almanac", () => {
  test("collapses duplicate scenes, calculates elapsed days, and records transition deltas", () => {
    const s1 = {
      ...makeDefaultWeatherState(1000),
      location: "Moon Harbor",
      date: "2026-01-10",
      time: "5:00 PM",
      condition: "rain" as const,
      palette: "dusk" as const,
      temperature: "58F",
    };
    const s2 = {
      ...s1,
      updatedAt: 2000,
    };
    const s3 = {
      ...s1,
      location: "Highland Inn",
      date: "2026-01-12",
      time: "8:00 AM",
      condition: "snow" as const,
      palette: "snow" as const,
      exposure: "indoor" as const,
      temperature: "29F",
      updatedAt: 3000,
    };

    const messages = [
      { id: "m1", index_in_chat: 0, is_user: false, content: "Arrival.", metadata: buildMessageWeatherMetadata({}, 0, s1) },
      { id: "m2", index_in_chat: 1, is_user: false, content: "Still raining.", metadata: buildMessageWeatherMetadata({}, 0, s2) },
      { id: "m3", index_in_chat: 2, is_user: false, content: "Two days later.", metadata: buildMessageWeatherMetadata({}, 0, s3) },
    ];

    const worldConfig = normalizeWorldConfig({ calendarMode: "day-counter", dayCounterStart: 1 });
    const almanac = buildWeatherAlmanac(messages, worldConfig);

    expect(almanac.entries).toHaveLength(2);
    expect(almanac.daysElapsed).toBe(2);
    expect(almanac.firstDate).toBe("2026-01-10");
    expect(almanac.locationsVisited).toEqual(["Moon Harbor", "Highland Inn"]);
    expect(almanac.entries[0]!.displayDate).toBe("Day 1");
    expect(almanac.entries[1]!.displayDate).toBe("Day 3");
    expect(almanac.entries[1]!.deltaSummary).toContain("Moved to Highland Inn");
    expect(almanac.entries[1]!.deltaSummary).toContain("+2d");
    expect(almanac.entries[1]!.deltaSummary).toContain("rain → snow");
  });
});
