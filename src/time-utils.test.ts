import { describe, expect, test } from "bun:test";
import {
  DEFAULT_LATITUDE,
  formatDate,
  isTimePhasePalette,
  parseStoryDateTime,
  phaseFromHour,
  resolveDayHalfAngle,
  resolveDayOfYear,
  resolveHudTimePhase,
  resolveLunarPhase,
  resolveSeasonFromDayOfYear,
  resolveSolarArc,
  resolveSolarDeclination,
  seasonFromStoryDate,
} from "./time-utils";
import { WEATHER_PALETTES } from "./shared";

describe("weather time model", () => {
  test("preserves narrative wall-clock times across timezone daylight-saving gaps", () => {
    expect(parseStoryDateTime("2026-03-08", "2:30 AM")).toBe(Date.UTC(2026, 2, 8, 2, 30));
    expect(parseStoryDateTime("2026-11-01", "1:30 AM")).toBe(Date.UTC(2026, 10, 1, 1, 30));
    expect(parseStoryDateTime("2026-03-08", "2:30 : 15 AM")).toBe(Date.UTC(2026, 2, 8, 2, 30, 15));
    expect(resolveSolarArc("2026-03-08", "2:30 AM").phase).toBe("night");
  });

  test("supports early story years without the Date constructor's 1900 offset", () => {
    const timestamp = parseStoryDateTime("0004-02-29", "12:00 PM");
    expect(timestamp).not.toBeNull();
    expect(new Date(timestamp!).getUTCFullYear()).toBe(4);
    expect(resolveDayOfYear(timestamp!)).toBe(60);
    expect(parseStoryDateTime("0001-02-29", "12:00 PM")).toBeNull();
    expect(parseStoryDateTime("0000-01-01", "12:00 PM")).toBeNull();
    const localDate = new Date(0);
    localDate.setFullYear(4, 1, 29);
    expect(formatDate(localDate)).toBe("0004-02-29");
  });

  test("recognizes only the palettes that already encode a phase", () => {
    expect(isTimePhasePalette("dawn")).toBe(true);
    expect(isTimePhasePalette("day")).toBe(true);
    expect(isTimePhasePalette("dusk")).toBe(true);
    expect(isTimePhasePalette("night")).toBe(true);
    expect(isTimePhasePalette("storm")).toBe(false);
    expect(isTimePhasePalette("mist")).toBe(false);
    expect(isTimePhasePalette("snow")).toBe(false);
    expect(WEATHER_PALETTES.length).toBe(13);
  });

  test("keeps the coarse hour table stable for dates that cannot be parsed", () => {
    expect(phaseFromHour(null)).toBe("day");
    expect(phaseFromHour(0)).toBe("night");
    expect(phaseFromHour(5)).toBe("night");
    expect(phaseFromHour(6)).toBe("dawn");
    expect(phaseFromHour(9)).toBe("dawn");
    expect(phaseFromHour(10)).toBe("day");
    expect(phaseFromHour(17)).toBe("day");
    expect(phaseFromHour(18)).toBe("dusk");
    expect(phaseFromHour(20)).toBe("dusk");
    expect(phaseFromHour(21)).toBe("night");
    expect(phaseFromHour(23)).toBe("night");
  });

  test("returns day for a story time that is not a real calendar value", () => {
    expect(resolveSolarArc("2026-02-30", "3:00 PM").phase).toBe("day");
    expect(resolveSolarArc("2026-01-15", "25:00").phase).toBe("day");
    expect(resolveSolarArc("not-a-date", "3:00 PM").phase).toBe("day");
    expect(resolveSolarArc("2026-01-15", "3:00 PM").phase).toBe("day");
  });

  test("places a mid-latitude winter day inside the daylight band", () => {
    // January at the default latitude: dawn near 07:00, earlier than the coarse
    // table, which is the whole point of moving palettes onto the solar model.
    expect(resolveSolarArc("2026-01-15", "2:00 AM").phase).toBe("night");
    expect(resolveSolarArc("2026-01-15", "7:00 AM").phase).toBe("dawn");
    expect(resolveSolarArc("2026-01-15", "2:00 PM").phase).toBe("day");
    expect(resolveSolarArc("2026-01-15", "3:00 PM").phase).toBe("day");
    expect(resolveSolarArc("2026-01-15", "8:00 PM").phase).toBe("night");
    expect(resolveSolarArc("2026-01-15", "10:00 PM").phase).toBe("night");
  });

  test("holds the daylight band across all twenty-four hours in midsummer", () => {
    const phases = Array.from({ length: 24 }, (_, hour) =>
      resolveSolarArc("2026-06-21", `${String(hour).padStart(2, "0")}:00`).phase,
    );
    expect(phases.filter((phase) => phase === "day").length).toBeGreaterThanOrEqual(12);
    expect(phases.filter((phase) => phase === "night").length).toBeLessThanOrEqual(8);
  });

  test("keeps solstice day length on the correct side of the equinox", () => {
    const daylight = (date: string) =>
      Array.from({ length: 24 }, (_, hour) =>
        resolveSolarArc(date, `${String(hour).padStart(2, "0")}:00`).phase,
      ).filter((phase) => phase === "day" || phase === "dawn" || phase === "dusk").length;

    expect(daylight("2026-06-21")).toBeGreaterThan(daylight("2026-03-20"));
    expect(daylight("2026-03-20")).toBeGreaterThan(daylight("2026-12-21"));
  });

  test("treats polar night and midnight sun as unambiguous", () => {
    // 80N in midwinter: the sun never rises, so every hour is night.
    const polarNight = Array.from({ length: 24 }, (_, hour) =>
      resolveSolarArc("2026-12-21", `${String(hour).padStart(2, "0")}:00`, 80).phase,
    );
    expect(polarNight.every((phase) => phase === "night")).toBe(true);

    // 80N in midsummer: the sun never sets, so no hour is night.
    const midnightSun = Array.from({ length: 24 }, (_, hour) =>
      resolveSolarArc("2026-06-21", `${String(hour).padStart(2, "0")}:00`, 80).phase,
    );
    expect(midnightSun.includes("night")).toBe(false);
  });

  test("sweeps the sun altitude through the day", () => {
    const midnight = resolveSolarArc("2026-03-20", "12:00 AM").sunAltitude;
    const noon = resolveSolarArc("2026-03-20", "12:00 PM").sunAltitude;
    const evening = resolveSolarArc("2026-03-20", "6:00 PM").sunAltitude;

    expect(noon).toBeGreaterThan(60);
    expect(midnight).toBeLessThan(-60);
    expect(Math.abs(evening)).toBeLessThan(10);
  });

  test("reports declination, day of year, and seasons consistently", () => {
    expect(resolveSolarDeclination(81)).toBeCloseTo(0, 5);
    expect(resolveSolarDeclination(172)).toBeGreaterThan(23);
    expect(resolveSolarDeclination(355)).toBeLessThan(-23);

    const leapDay = Date.UTC(2024, 1, 29);
    expect(resolveDayOfYear(leapDay)).toBe(60);
    expect(resolveDayOfYear(Number.NaN)).toBeNull();

    expect(resolveSeasonFromDayOfYear(15)).toBe("winter");
    expect(resolveSeasonFromDayOfYear(120)).toBe("spring");
    expect(resolveSeasonFromDayOfYear(200)).toBe("summer");
    expect(resolveSeasonFromDayOfYear(300)).toBe("autumn");
  });

  test("returns no hour-angle solution when the sun never crosses the horizon", () => {
    const summerDeclination = resolveSolarDeclination(172);
    expect(resolveDayHalfAngle(80, summerDeclination)).toBeNull();
    expect(resolveDayHalfAngle(DEFAULT_LATITUDE, summerDeclination)).not.toBeNull();
  });

  test("lets an explicit phase palette win over the hour", () => {
    expect(resolveHudTimePhase("night", 14)).toBe("night");
    expect(resolveHudTimePhase("dawn", 12)).toBe("dawn");
    expect(resolveHudTimePhase("dusk", 2)).toBe("dusk");
    expect(resolveHudTimePhase("day", 23)).toBe("day");
  });

  test("exposes a season and sun altitude for non-phase palettes", () => {
    const arc = resolveSolarArc("2026-07-15", "1:00 PM");
    expect(arc.season).toBe("summer");
    expect(arc.sunAltitude).toBeGreaterThan(55);
    expect(seasonFromStoryDate("2026-01-15", "1:00 PM")).toBe("winter");
    expect(seasonFromStoryDate("2026-01-15", "bad time")).toBeNull();
  });

  test("computes astronomical lunar phases across the synodic cycle", () => {
    const newMoon = resolveLunarPhase("2000-01-06", "6:14 PM");
    expect(newMoon.phase).toBe("new");
    expect(newMoon.illumination).toBeLessThan(0.02);

    const firstQuarter = resolveLunarPhase("2000-01-14", "12:00 PM");
    expect(firstQuarter.phase).toBe("first-quarter");
    expect(firstQuarter.illumination).toBeGreaterThan(0.4);
    expect(firstQuarter.illumination).toBeLessThan(0.65);

    const fullMoon = resolveLunarPhase("2000-01-21", "4:00 AM");
    expect(fullMoon.phase).toBe("full");
    expect(fullMoon.illumination).toBeGreaterThan(0.95);

    const fallback = resolveLunarPhase("not-a-date", "12:00 PM");
    expect(fallback.phase).toBe("full");
    expect(fallback.illumination).toBe(1);
  });
});
