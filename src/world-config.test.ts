import { describe, expect, test } from "bun:test";
import { makeDefaultWeatherState } from "./shared";
import { formatSolarHour, resolveLunarPhase, resolveSolarArc, seasonFromStoryDate } from "./time-utils";
import {
  DEFAULT_WORLD_CONFIG,
  diffCalendarDays,
  formatLocationMemoryHint,
  formatWorldDate,
  normalizeWorldConfig,
  recordLocationClimate,
} from "./world-config";

describe("world config, custom calendars, and hemisphere astronomy", () => {
  test("inverts seasons in the Southern Hemisphere and resolves polar extremes", () => {
    expect(seasonFromStoryDate("2026-01-15", "12:00 PM", 45)).toBe("winter");
    expect(seasonFromStoryDate("2026-01-15", "12:00 PM", -35)).toBe("summer");
    expect(seasonFromStoryDate("2026-07-15", "12:00 PM", -35)).toBe("winter");

    const arcticSummer = resolveSolarArc("2026-06-21", "11:30 PM", 75);
    expect(arcticSummer.polar).toBe("day");
    expect(arcticSummer.phase).toBe("day");
    expect(formatSolarHour(arcticSummer.sunriseHour, arcticSummer.polar)).toBe("Polar day");

    const midLat = resolveSolarArc("2026-03-21", "12:00 PM", 45);
    expect(midLat.sunriseHour).not.toBeNull();
    expect(midLat.sunsetHour).not.toBeNull();
    expect(formatSolarHour(midLat.sunriseHour)).toMatch(/AM$/);
    expect(formatSolarHour(midLat.sunsetHour)).toMatch(/PM$/);
  });

  test("formats Gregorian, Day Counter, Fantasy, and Stardate calendars cleanly", () => {
    expect(formatWorldDate("2026-01-15", DEFAULT_WORLD_CONFIG)).toBe("2026-01-15");

    const dayCounter = normalizeWorldConfig({
      calendarMode: "day-counter",
      calendarEraLabel: "Expedition",
      dayCounterAnchorDate: "2026-01-10",
      dayCounterStart: 1,
    });
    expect(formatWorldDate("2026-01-15", dayCounter)).toBe("Expedition · Day 6");

    const fantasy = normalizeWorldConfig({
      calendarMode: "fantasy",
      calendarEraLabel: "Age of Ash",
    });
    expect(formatWorldDate("2026-01-15", fantasy)).toBe("15 Frostfall, Age of Ash");

    const stardate = normalizeWorldConfig({
      calendarMode: "stardate",
      calendarEraLabel: "SD",
    });
    expect(formatWorldDate("2026-01-15", stardate)).toMatch(/^SD 2026\.\d{3}$/);
    expect(diffCalendarDays("2026-01-10", "2026-01-15")).toBe(5);
  });

  test("supports custom lunar cycle periods for fantasy moons", () => {
    const earth = resolveLunarPhase("2026-01-15", "10:00 PM", 29.5306);
    const fastMoon = resolveLunarPhase("2026-01-15", "10:00 PM", 12);
    expect(fastMoon.ageDays).toBeLessThan(12);
    expect(earth.ageDays).toBeLessThan(29.54);
  });

  test("records per-chat location climate memory and formats concise hints", () => {
    const base = makeDefaultWeatherState();
    let memory = recordLocationClimate([], {
      ...base,
      location: "Frostpeak Citadel",
      date: "2026-01-15",
      condition: "snow",
      temperature: "18F",
      exposure: "outdoor",
    });
    memory = recordLocationClimate(memory, {
      ...base,
      location: "Sunken Bazaar",
      date: "2026-01-16",
      condition: "clear",
      temperature: "92F",
      phenomenon: "heat-haze",
    });
    expect(memory).toHaveLength(2);
    expect(memory[0]!.location).toBe("Sunken Bazaar");
    const hint = formatLocationMemoryHint(memory);
    expect(hint).toContain("Sunken Bazaar (clear, 92F, outdoor, heat-haze)");
    expect(hint).toContain("Frostpeak Citadel (snow, 18F, outdoor)");
  });
});
