import { isRealCalendarDate } from "./forecast-utils";
import {
  WEATHER_CALENDAR_MODES,
  clamp,
  normalizeExposure,
  normalizePhenomenon,
} from "./shared";
import {
  DEFAULT_LATITUDE,
  SYNODIC_MONTH_DAYS,
  parseStoryDateTime,
} from "./time-utils";
import type {
  LocationClimateMemoryEntry,
  WeatherCalendarMode,
  WeatherCondition,
  WeatherPalette,
  WeatherState,
  WeatherWorldConfig,
} from "./types";

const DAY_MS = 86_400_000;
const MAX_LOCATION_MEMORY = 24;

export const DEFAULT_FANTASY_MONTHS = [
  "Frostfall",
  "Snowmelt",
  "Rainseed",
  "Blossomtide",
  "Suncrest",
  "Highsummer",
  "Goldleaf",
  "Harvestmoon",
  "Emberfall",
  "Duskveil",
  "Deepchill",
  "Starrest",
] as const;

export const LATITUDE_PRESETS = [
  { id: "northern", label: "Northern Mid-Lat (45°N)", latitude: 45 },
  { id: "southern", label: "Southern Mid-Lat (35°S)", latitude: -35 },
  { id: "equatorial", label: "Equatorial (0°)", latitude: 0 },
  { id: "arctic", label: "Arctic / Polar (70°N)", latitude: 70 },
  { id: "antarctic", label: "Antarctic (70°S)", latitude: -70 },
] as const;

export const DEFAULT_WORLD_CONFIG: WeatherWorldConfig = {
  latitude: DEFAULT_LATITUDE,
  calendarMode: "gregorian",
  calendarEraLabel: "",
  dayCounterAnchorDate: null,
  dayCounterStart: 1,
  fantasyMonths: [...DEFAULT_FANTASY_MONTHS],
  lunarCycleDays: Number(SYNODIC_MONTH_DAYS.toFixed(4)),
  secondMoonEnabled: false,
  secondMoonCycleDays: 13.5,
  climateRule: "",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseFinite(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value.trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function normalizeWorldConfig(input: unknown): WeatherWorldConfig {
  const source = isRecord(input) ? input : {};
  const latitude = clamp(
    Math.round((parseFinite(source.latitude) ?? DEFAULT_WORLD_CONFIG.latitude) * 10) / 10,
    -89,
    89,
  );
  const calendarMode: WeatherCalendarMode =
    typeof source.calendarMode === "string" && WEATHER_CALENDAR_MODES.includes(source.calendarMode as WeatherCalendarMode)
      ? (source.calendarMode as WeatherCalendarMode)
      : DEFAULT_WORLD_CONFIG.calendarMode;
  const calendarEraLabel =
    typeof source.calendarEraLabel === "string"
      ? source.calendarEraLabel.trim().replace(/\s+/g, " ").slice(0, 48)
      : "";
  const rawAnchor = typeof source.dayCounterAnchorDate === "string" ? source.dayCounterAnchorDate.trim() : "";
  const dayCounterAnchorDate = rawAnchor && isRealCalendarDate(rawAnchor) ? rawAnchor : null;
  const dayCounterStart = Math.max(
    1,
    Math.round(clamp(parseFinite(source.dayCounterStart) ?? DEFAULT_WORLD_CONFIG.dayCounterStart, 1, 99999)),
  );

  let fantasyMonths: string[] = [...DEFAULT_FANTASY_MONTHS];
  if (Array.isArray(source.fantasyMonths)) {
    const cleaned = source.fantasyMonths
      .map((entry) => (typeof entry === "string" ? entry.trim().replace(/\s+/g, " ").slice(0, 28) : ""))
      .filter(Boolean);
    if (cleaned.length > 0) {
      fantasyMonths = Array.from({ length: 12 }, (_, i) => cleaned[i % cleaned.length] ?? DEFAULT_FANTASY_MONTHS[i]!);
    }
  } else if (typeof source.fantasyMonths === "string" && source.fantasyMonths.trim()) {
    const parts = source.fantasyMonths
      .split(",")
      .map((entry) => entry.trim().replace(/\s+/g, " ").slice(0, 28))
      .filter(Boolean);
    if (parts.length > 0) {
      fantasyMonths = Array.from({ length: 12 }, (_, i) => parts[i % parts.length] ?? DEFAULT_FANTASY_MONTHS[i]!);
    }
  }

  const lunarCycleDays = Number(
    clamp(parseFinite(source.lunarCycleDays) ?? DEFAULT_WORLD_CONFIG.lunarCycleDays, 4, 120).toFixed(4),
  );
  const secondMoonEnabled =
    typeof source.secondMoonEnabled === "boolean"
      ? source.secondMoonEnabled
      : DEFAULT_WORLD_CONFIG.secondMoonEnabled;
  const secondMoonCycleDays = Number(
    clamp(parseFinite(source.secondMoonCycleDays) ?? DEFAULT_WORLD_CONFIG.secondMoonCycleDays, 4, 120).toFixed(4),
  );
  const climateRule =
    typeof source.climateRule === "string"
      ? source.climateRule.trim().replace(/\s+/g, " ").slice(0, 240)
      : "";

  return {
    latitude,
    calendarMode,
    calendarEraLabel,
    dayCounterAnchorDate,
    dayCounterStart,
    fantasyMonths,
    lunarCycleDays,
    secondMoonEnabled,
    secondMoonCycleDays,
    climateRule,
  };
}

/** Whole calendar days from `startDate` to `endDate` (can be negative if end precedes start). */
export function diffCalendarDays(startDate: string, endDate: string): number | null {
  const startMs = parseStoryDateTime(startDate, "12:00 PM");
  const endMs = parseStoryDateTime(endDate, "12:00 PM");
  if (startMs === null || endMs === null) return null;
  return Math.round((endMs - startMs) / DAY_MS);
}

/**
 * Formats a canonical `YYYY-MM-DD` story date according to the chat's world calendar.
 * Canonical ISO dates remain the storage format so forecasting, sorting, and astronomy stay exact.
 */
export function formatWorldDate(
  dateValue: string,
  config: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
  fallbackAnchorDate?: string | null,
): string {
  if (!isRealCalendarDate(dateValue)) return dateValue;

  const match = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateValue;
  const year = Number.parseInt(match[1]!, 10);
  const monthIdx = Number.parseInt(match[2]!, 10) - 1;
  const day = Number.parseInt(match[3]!, 10);

  switch (config.calendarMode) {
    case "day-counter": {
      const anchor = config.dayCounterAnchorDate ?? (fallbackAnchorDate && isRealCalendarDate(fallbackAnchorDate) ? fallbackAnchorDate : dateValue);
      const delta = diffCalendarDays(anchor, dateValue) ?? 0;
      const dayNumber = Math.max(1, config.dayCounterStart + delta);
      const prefix = config.calendarEraLabel ? `${config.calendarEraLabel} · ` : "";
      return `${prefix}Day ${dayNumber}`;
    }

    case "fantasy": {
      const monthName = config.fantasyMonths[monthIdx] ?? DEFAULT_FANTASY_MONTHS[monthIdx] ?? `Month ${monthIdx + 1}`;
      const era = config.calendarEraLabel ? `, ${config.calendarEraLabel}` : "";
      return `${day} ${monthName}${era}`;
    }

    case "stardate": {
      const ts = parseStoryDateTime(dateValue, "12:00 PM");
      const startOfYear = Date.UTC(year, 0, 1, 12, 0, 0);
      const dayOfYear = ts !== null ? Math.max(0, Math.round((ts - startOfYear) / DAY_MS)) : 0;
      const frac = Math.floor((dayOfYear / 365) * 1000);
      const prefix = config.calendarEraLabel || "SD";
      return `${prefix} ${year}.${String(frac).padStart(3, "0")}`;
    }

    case "gregorian":
    default: {
      return config.calendarEraLabel ? `${dateValue} (${config.calendarEraLabel})` : dateValue;
    }
  }
}

export function normalizeLocationKey(location: string): string {
  return location.trim().toLowerCase().replace(/\s+/g, " ");
}

const VALID_CONDITIONS = new Set<WeatherCondition>(["clear", "cloudy", "rain", "storm", "snow", "fog"]);
const VALID_PALETTES = new Set<WeatherPalette>(["dawn", "day", "dusk", "night", "storm", "mist", "snow"]);

export function normalizeLocationMemory(input: unknown): LocationClimateMemoryEntry[] {
  if (!Array.isArray(input)) return [];
  const deduped = new Map<string, LocationClimateMemoryEntry>();
  for (const raw of input) {
    if (!isRecord(raw)) continue;
    const location = typeof raw.location === "string" ? raw.location.trim().replace(/\s+/g, " ").slice(0, 72) : "";
    if (!location) continue;
    const key = normalizeLocationKey(location);
    if (key === "story setting") continue;
    const condition: WeatherCondition =
      typeof raw.condition === "string" && VALID_CONDITIONS.has(raw.condition as WeatherCondition)
        ? (raw.condition as WeatherCondition)
        : "clear";
    const palette: WeatherPalette =
      typeof raw.palette === "string" && VALID_PALETTES.has(raw.palette as WeatherPalette)
        ? (raw.palette as WeatherPalette)
        : "day";
    const temperature = typeof raw.temperature === "string" && raw.temperature.trim() ? raw.temperature.trim().slice(0, 16) : "68F";
    const lastVisitedDate =
      typeof raw.lastVisitedDate === "string" && isRealCalendarDate(raw.lastVisitedDate.trim())
        ? raw.lastVisitedDate.trim()
        : "";
    const visits = Math.max(1, Math.round(parseFinite(raw.visits) ?? 1));
    deduped.set(key, {
      location,
      condition,
      temperature,
      palette,
      exposure: normalizeExposure(raw.exposure, "outdoor"),
      phenomenon: normalizePhenomenon(raw.phenomenon, "none"),
      lastVisitedDate,
      visits,
    });
  }
  return [...deduped.values()].slice(0, MAX_LOCATION_MEMORY);
}

/** Updates per-chat location climate memory with the latest observed scene state. */
export function recordLocationClimate(
  existing: LocationClimateMemoryEntry[],
  state: WeatherState | null,
): LocationClimateMemoryEntry[] {
  if (!state) return existing;
  const location = state.location.trim();
  const key = normalizeLocationKey(location);
  if (!location || key === "story setting") return existing;

  const next = [...existing];
  const existingIdx = next.findIndex((entry) => normalizeLocationKey(entry.location) === key);
  const prev = existingIdx >= 0 ? next[existingIdx]! : null;
  const updated: LocationClimateMemoryEntry = {
    location,
    condition: state.condition,
    temperature: state.temperature,
    palette: state.palette,
    exposure: state.exposure ?? "outdoor",
    phenomenon: state.phenomenon ?? "none",
    lastVisitedDate: isRealCalendarDate(state.date) ? state.date : (prev?.lastVisitedDate ?? ""),
    visits: prev ? prev.visits + (prev.lastVisitedDate !== state.date || prev.condition !== state.condition ? 1 : 0) : 1,
  };

  if (existingIdx >= 0) {
    next.splice(existingIdx, 1);
  }
  next.unshift(updated);
  return next.slice(0, MAX_LOCATION_MEMORY);
}

export function formatLocationMemoryHint(
  memory: LocationClimateMemoryEntry[],
  limit = 8,
): string {
  if (memory.length === 0) return "";
  return memory
    .slice(0, limit)
    .map((entry) => {
      const phen = entry.phenomenon !== "none" ? `, ${entry.phenomenon}` : "";
      return `${entry.location} (${entry.condition}, ${entry.temperature}, ${entry.exposure}${phen})`;
    })
    .join("; ");
}
