import {
  derivePalette,
  formatDate,
  formatTime,
  parseHourFromTimeString,
  parseStoryDateTime,
  seasonFromStoryDate,
} from "./time-utils";
import { normalizeForecast } from "./forecast-utils";
import type {
  CustomAmbientTrackConfig,
  CustomAmbientTrackRouting,
  ReducedMotionMode,
  SidecarTriggerMode,
  SoundscapeBiomeOverride,
  SoundscapeHearthMode,
  SoundscapeMixPreset,
  TemperatureUnit,
  WeatherCalendarMode,
  WeatherClockMode,
  WeatherCondition,
  WeatherExposure,
  WeatherFpsCap,
  WeatherLayerMode,
  WeatherPalette,
  WeatherPerformancePreset,
  WeatherPhenomenon,
  WeatherPrefs,
  WeatherSeason,
  WeatherSourceMode,
  WeatherState,
  WeatherTrackingMode,
  WeatherWindDirection,
} from "./types";

export {
  formatDate,
  formatTime,
  parseHourFromTimeString,
  parseStoryDateTime,
  resolveLunarPhase,
} from "./time-utils";

export const WEATHER_STATE_VAR = "weather_state_json";
export const WEATHER_MANUAL_STATE_VAR = "weather_manual_state_json";
export const WEATHER_WORLD_CONFIG_VAR = "lumi_weather_world_v1";
export const WEATHER_LOCATION_MEMORY_VAR = "lumi_weather_location_memory_v1";
export const WEATHER_CUSTOM_TRACK_VAR = "lumi_weather_custom_track_v1";
export const WEATHER_TAG_NAME = "weather-state";

export const WEATHER_CONDITIONS: WeatherCondition[] = ["clear", "cloudy", "rain", "storm", "snow", "fog"];
export const WEATHER_LAYERS: WeatherLayerMode[] = ["back", "front", "both"];
export const WEATHER_PERFORMANCE_PRESETS: WeatherPerformancePreset[] = ["high", "balanced", "performance", "eco"];
export const WEATHER_FPS_CAPS: WeatherFpsCap[] = ["auto", 60, 30, 20, 15];
export const WEATHER_PALETTES: WeatherPalette[] = ["dawn", "day", "dusk", "night", "storm", "mist", "snow"];
export const WEATHER_EXPOSURES: WeatherExposure[] = [
  "outdoor",
  "sheltered",
  "indoor",
  "underground",
  "underwater",
  "vehicle",
];
export const WEATHER_PHENOMENA: WeatherPhenomenon[] = [
  "none",
  "aurora",
  "blossoms",
  "embers",
  "ashfall",
  "fireflies",
  "sandstorm",
  "autumn-leaves",
  "meteor-shower",
  "rainbow",
  "eclipse",
  "blood-moon",
  "heat-haze",
  "hail",
];
export const WEATHER_CALENDAR_MODES: WeatherCalendarMode[] = [
  "gregorian",
  "day-counter",
  "fantasy",
  "stardate",
];
export const SIDECAR_TRIGGER_MODES: SidecarTriggerMode[] = [
  "every-turn",
  "smart",
  "every-n-turns",
  "manual-only",
];
export const WEATHER_WIND_DIRECTIONS: WeatherWindDirection[] = [
  "none",
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
];
export const REDUCED_MOTION_VALUES: ReducedMotionMode[] = ["system", "always", "never"];
export const TEMPERATURE_UNITS: TemperatureUnit[] = ["fahrenheit", "celsius"];
export const WEATHER_SEASONS: WeatherSeason[] = ["spring", "summer", "autumn", "winter"];
export const WEATHER_CLOCK_MODES: WeatherClockMode[] = ["auto", "live", "story"];
export const WEATHER_TRACKING_MODES: WeatherTrackingMode[] = ["sidecar", "tags"];
export const SOUNDSCAPE_BIOME_OVERRIDES: SoundscapeBiomeOverride[] = [
  "auto",
  "none",
  "coastal",
  "forest",
  "water",
  "urban",
  "cozy-interior",
  "alpine",
  "desert",
  "nautical",
];
export const SOUNDSCAPE_HEARTH_MODES: SoundscapeHearthMode[] = ["auto", "on", "off"];
export const SOUNDSCAPE_MIX_PRESETS: SoundscapeMixPreset[] = ["balanced", "asmr", "cinematic", "study"];

export const DEFAULT_PREFS: WeatherPrefs = {
  effectsEnabled: true,
  lightningFlashEnabled: true,
  layerMode: "both",
  performancePreset: "balanced",
  fpsCap: "auto",
  intensity: 1,
  reducedMotion: "system",
  temperatureUnit: "fahrenheit",
  pauseEffects: false,
  widgetPosition: null,
  clockMode: "auto",
  showForecast: true,
  transitionsEnabled: true,
  trackingMode: "sidecar",
  sidecarConnectionId: null,
  sidecarModel: null,
  sidecarTriggerMode: "every-turn",
  sidecarIntervalTurns: 2,
  includeSensoryCues: true,
  indoorWarmthEnabled: true,
  parallaxEnabled: true,
  soundEnabled: false,
  soundWarmthEnabled: true,
  soundBiomeOverride: "auto",
  soundHearthMode: "auto",
  soundMixPreset: "balanced",
  soundDuckOnTts: true,
  soundPlayInBackground: false,
  waterEnabled: true,
  wildlifeEnabled: true,
  airBedEnabled: true,
  phenomenaAudioEnabled: true,
  soundVolume: 0.45,
  rainVolume: 1,
  windVolume: 1,
  thunderVolume: 1,
  ambienceVolume: 1,
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed ? trimmed.slice(0, maxLength) : fallback;
}

/**
 * Truncation used to be silent, so a model summary longer than the limit simply
 * lost its tail with no signal. Returns whether the value was actually cut so the
 * caller can surface it.
 */
function normalizeTextWithTruncation(
  value: unknown,
  fallback: string,
  maxLength: number,
): { text: string; truncated: boolean } {
  if (typeof value !== "string") return { text: fallback, truncated: false };
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return { text: fallback, truncated: false };
  const truncated = trimmed.length > maxLength;
  return { text: trimmed.slice(0, truncated ? maxLength - 1 : maxLength), truncated };
}

export const SUMMARY_MAX_LENGTH = 96;

const CONDITION_ALIASES: Record<string, WeatherCondition> = {
  clear: "clear",
  sunny: "clear",
  bright: "clear",
  cloudy: "cloudy",
  overcast: "cloudy",
  "partly cloudy": "cloudy",
  rain: "rain",
  rainy: "rain",
  drizzle: "rain",
  storm: "storm",
  stormy: "storm",
  thunderstorm: "storm",
  snow: "snow",
  snowy: "snow",
  flurries: "snow",
  fog: "fog",
  mist: "fog",
  hazy: "fog",
};

function normalizeCondition(value: unknown, fallback: WeatherCondition): WeatherCondition {
  if (typeof value !== "string") return fallback;
  return CONDITION_ALIASES[value.trim().toLowerCase()] ?? fallback;
}

function normalizePalette(value: unknown, fallback: WeatherPalette): WeatherPalette {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return WEATHER_PALETTES.includes(normalized as WeatherPalette)
    ? (normalized as WeatherPalette)
    : fallback;
}

export function normalizeWindDirection(value: unknown, fallback: WeatherWindDirection): WeatherWindDirection {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, "");
  const aliases: Record<string, WeatherWindDirection> = {
    none: "none",
    calm: "none",
    n: "north",
    north: "north",
    ne: "northeast",
    northeast: "northeast",
    e: "east",
    east: "east",
    se: "southeast",
    southeast: "southeast",
    s: "south",
    south: "south",
    sw: "southwest",
    southwest: "southwest",
    w: "west",
    west: "west",
    nw: "northwest",
    northwest: "northwest",
  };
  return aliases[normalized] ?? fallback;
}

function normalizeReducedMotion(value: unknown, fallback: ReducedMotionMode): ReducedMotionMode {
  return typeof value === "string" && REDUCED_MOTION_VALUES.includes(value as ReducedMotionMode)
    ? (value as ReducedMotionMode)
    : fallback;
}

function normalizeTemperatureUnit(value: unknown, fallback: TemperatureUnit): TemperatureUnit {
  return typeof value === "string" && TEMPERATURE_UNITS.includes(value as TemperatureUnit)
    ? (value as TemperatureUnit)
    : fallback;
}

function normalizeSource(value: unknown, fallback: WeatherSourceMode): WeatherSourceMode {
  return value === "manual" || value === "story" ? value : fallback;
}

function normalizeSeason(value: unknown): WeatherSeason | null {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return WEATHER_SEASONS.includes(normalized as WeatherSeason) ? (normalized as WeatherSeason) : null;
}

function normalizeClockMode(value: unknown, fallback: WeatherClockMode): WeatherClockMode {
  return typeof value === "string" && WEATHER_CLOCK_MODES.includes(value as WeatherClockMode)
    ? (value as WeatherClockMode)
    : fallback;
}

function normalizeTrackingMode(value: unknown, fallback: WeatherTrackingMode): WeatherTrackingMode {
  return typeof value === "string" && WEATHER_TRACKING_MODES.includes(value as WeatherTrackingMode)
    ? (value as WeatherTrackingMode)
    : fallback;
}

function normalizeSidecarTriggerMode(value: unknown, fallback: SidecarTriggerMode): SidecarTriggerMode {
  return typeof value === "string" && SIDECAR_TRIGGER_MODES.includes(value as SidecarTriggerMode)
    ? (value as SidecarTriggerMode)
    : fallback;
}

function normalizeBiomeOverride(value: unknown, fallback: SoundscapeBiomeOverride): SoundscapeBiomeOverride {
  return typeof value === "string" && SOUNDSCAPE_BIOME_OVERRIDES.includes(value as SoundscapeBiomeOverride)
    ? (value as SoundscapeBiomeOverride)
    : fallback;
}

function normalizeHearthMode(value: unknown, fallback: SoundscapeHearthMode): SoundscapeHearthMode {
  return typeof value === "string" && SOUNDSCAPE_HEARTH_MODES.includes(value as SoundscapeHearthMode)
    ? (value as SoundscapeHearthMode)
    : fallback;
}

function normalizeMixPreset(value: unknown, fallback: SoundscapeMixPreset): SoundscapeMixPreset {
  return typeof value === "string" && SOUNDSCAPE_MIX_PRESETS.includes(value as SoundscapeMixPreset)
    ? (value as SoundscapeMixPreset)
    : fallback;
}

export function normalizeCustomAmbientTrackConfig(input: unknown): CustomAmbientTrackConfig | null {
  if (!isRecord(input)) return null;
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ").slice(0, 96) : "";
  if (!name) return null;
  const routing: CustomAmbientTrackRouting = input.routing === "exterior" ? "exterior" : "room";
  const volume = clamp(parseNumeric(input.volume) ?? 0.65, 0, 1);
  const enabled = typeof input.enabled === "boolean" ? input.enabled : true;
  const sizeBytes = Math.max(0, Math.round(parseNumeric(input.sizeBytes) ?? 0));
  return { name, enabled, volume, routing, sizeBytes };
}

const EXPOSURE_ALIASES: Record<string, WeatherExposure> = {
  outdoor: "outdoor",
  outdoors: "outdoor",
  outside: "outdoor",
  exterior: "outdoor",
  open: "outdoor",
  exposed: "outdoor",
  "open air": "outdoor",
  sheltered: "sheltered",
  porch: "sheltered",
  canopy: "sheltered",
  awning: "sheltered",
  covered: "sheltered",
  veranda: "sheltered",
  balcony: "sheltered",
  gazebo: "sheltered",
  eaves: "sheltered",
  overhang: "sheltered",
  indoor: "indoor",
  indoors: "indoor",
  inside: "indoor",
  interior: "indoor",
  room: "indoor",
  cabin: "indoor",
  house: "indoor",
  building: "indoor",
  tavern: "indoor",
  hall: "indoor",
  underground: "underground",
  subterranean: "underground",
  cave: "underground",
  cavern: "underground",
  dungeon: "underground",
  cellar: "underground",
  tunnel: "underground",
  bunker: "underground",
  basement: "underground",
  crypt: "underground",
  mine: "underground",
  underwater: "underwater",
  submerged: "underwater",
  undersea: "underwater",
  diving: "underwater",
  "ocean floor": "underwater",
  reef: "underwater",
  abyss: "underwater",
  aquatic: "underwater",
  vehicle: "vehicle",
  train: "vehicle",
  carriage: "vehicle",
  car: "vehicle",
  bus: "vehicle",
  coach: "vehicle",
  cockpit: "vehicle",
  airship: "vehicle",
  subway: "vehicle",
  tram: "vehicle",
  "cabin window": "vehicle",
};

export function normalizeExposure(value: unknown, fallback: WeatherExposure = "outdoor"): WeatherExposure {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  return EXPOSURE_ALIASES[normalized] ?? fallback;
}

const PHENOMENON_ALIASES: Record<string, WeatherPhenomenon> = {
  none: "none",
  normal: "none",
  off: "none",
  clear: "none",
  aurora: "aurora",
  "aurora borealis": "aurora",
  "northern lights": "aurora",
  "polar lights": "aurora",
  "southern lights": "aurora",
  aether: "aurora",
  blossoms: "blossoms",
  blossom: "blossoms",
  "cherry blossoms": "blossoms",
  petals: "blossoms",
  sakura: "blossoms",
  "flower petals": "blossoms",
  floral: "blossoms",
  embers: "embers",
  ember: "embers",
  cinders: "embers",
  sparks: "embers",
  wildfire: "embers",
  ashfall: "ashfall",
  ash: "ashfall",
  "volcanic ash": "ashfall",
  soot: "ashfall",
  fallout: "ashfall",
  fireflies: "fireflies",
  firefly: "fireflies",
  "lightning bugs": "fireflies",
  bioluminescence: "fireflies",
  glowworms: "fireflies",
  wisps: "fireflies",
  spores: "fireflies",
  sandstorm: "sandstorm",
  "dust storm": "sandstorm",
  duststorm: "sandstorm",
  dust: "sandstorm",
  haboob: "sandstorm",
  sand: "sandstorm",
  grit: "sandstorm",
  "autumn leaves": "autumn-leaves",
  "autumn-leaves": "autumn-leaves",
  "falling leaves": "autumn-leaves",
  leaves: "autumn-leaves",
  "maple leaves": "autumn-leaves",
  foliage: "autumn-leaves",
  "meteor shower": "meteor-shower",
  "meteor-shower": "meteor-shower",
  meteors: "meteor-shower",
  "shooting stars": "meteor-shower",
  "falling stars": "meteor-shower",
  starfall: "meteor-shower",
  rainbow: "rainbow",
  sunshower: "rainbow",
  "double rainbow": "rainbow",
  prism: "rainbow",
  eclipse: "eclipse",
  "solar eclipse": "eclipse",
  totality: "eclipse",
  "black sun": "eclipse",
  "blood moon": "blood-moon",
  "blood-moon": "blood-moon",
  "lunar eclipse": "blood-moon",
  "crimson moon": "blood-moon",
  "red moon": "blood-moon",
  "heat haze": "heat-haze",
  "heat-haze": "heat-haze",
  heatwave: "heat-haze",
  mirage: "heat-haze",
  "heat shimmer": "heat-haze",
  shimmer: "heat-haze",
  hail: "hail",
  hailstorm: "hail",
  sleet: "hail",
  "ice pellets": "hail",
};

export function normalizePhenomenon(value: unknown, fallback: WeatherPhenomenon = "none"): WeatherPhenomenon {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  return PHENOMENON_ALIASES[normalized] ?? fallback;
}

function parseNumeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function makeDefaultWeatherState(now = Date.now()): WeatherState {
  const date = new Date(now);
  const dateValue = formatDate(date);
  const timeValue = formatTime(date);
  return {
    location: "Story setting",
    date: dateValue,
    time: timeValue,
    condition: "clear",
    summary: "Calm skies",
    temperature: "68F",
    intensity: 0.3,
    wind: "still",
    windDirection: "none",
    palette: derivePalette("clear", dateValue, timeValue),
    season: seasonFromStoryDate(dateValue, timeValue) ?? "spring",
    seasonOverride: null,
    exposure: "outdoor",
    phenomenon: "none",
    forecast: [],
    updatedAt: now,
    source: "story",
  };
}

export function normalizeWeatherState(
  input: unknown,
  previous?: WeatherState | null,
  latitude?: number,
): WeatherState {
  const fallback = previous ?? makeDefaultWeatherState();
  const source = isRecord(input) ? input : {};
  const candidateDate = normalizeText(source.date, fallback.date, 24);
  const candidateTime = normalizeText(source.time, fallback.time, 16);
  const hasValidDateTime = parseStoryDateTime(candidateDate, candidateTime) !== null;
  const date = hasValidDateTime ? candidateDate : fallback.date;
  const time = hasValidDateTime ? candidateTime : fallback.time;
  const condition = normalizeCondition(source.condition, fallback.condition);
  const palette = normalizePalette(source.palette, derivePalette(condition, date, time));
  const intensity = clamp(parseNumeric(source.intensity) ?? fallback.intensity, 0, 1);
  const updatedAt = parseNumeric(source.updatedAt) ?? Date.now();
  const windDirectionValue = source.windDirection ?? source.winddirection ?? source.wind_direction ?? source["wind-direction"];
  const exposureValue = source.exposure ?? source.shelter ?? source.setting;
  const phenomenonValue = source.phenomenon ?? source.phenomena ?? source.anomaly;

  // A tag that omits the projection keeps the one already in play, so a single
  // day-to-day tag does not erase a multi-day outlook.
  const forecastValue = source.forecast ?? source.forecast_days ?? source.forecastDays ?? source.forecastdays;
  const forecast = forecastValue === undefined ? fallback.forecast : normalizeForecast(forecastValue);
  const derivedSeason = seasonFromStoryDate(date, time, latitude);
  const seasonOverride = normalizeSeason(
    source.seasonOverride === undefined ? source.season : source.seasonOverride,
  );
  const summary = normalizeTextWithTruncation(source.summary, fallback.summary, SUMMARY_MAX_LENGTH);

  return {
    location: normalizeText(source.location, fallback.location, 72),
    date,
    time,
    condition,
    summary: summary.truncated ? `${summary.text.trimEnd()}\u2026` : summary.text,
    temperature: normalizeText(source.temperature, fallback.temperature, 16),
    intensity,
    wind: normalizeText(source.wind, fallback.wind, 32),
    windDirection: normalizeWindDirection(windDirectionValue, fallback.windDirection),
    palette,
    season: seasonOverride ?? derivedSeason ?? fallback.season,
    seasonOverride,
    exposure: normalizeExposure(exposureValue, fallback.exposure ?? "outdoor"),
    phenomenon: normalizePhenomenon(phenomenonValue, fallback.phenomenon ?? "none"),
    forecast,
    updatedAt,
    source: normalizeSource(source.source, fallback.source),
  };
}

export function normalizeWeatherTag(attrs: Record<string, string>, previous?: WeatherState | null): WeatherState {
  const normalizedAttrs = Object.fromEntries(Object.entries(attrs).map(([name, value]) => [name.toLowerCase(), value]));
  return normalizeWeatherState({ ...normalizedAttrs, updatedAt: Date.now(), source: "story" }, previous);
}

/** Upgrade persisted scenes without mistaking their resolved season for intent. */
export function normalizeStoredWeatherState(input: unknown): WeatherState {
  const state = normalizeWeatherState(input);
  if (isRecord(input) && input.seasonOverride === undefined) {
    const derived = seasonFromStoryDate(state.date, state.time);
    state.seasonOverride = state.season === derived ? null : state.season;
  }
  return state;
}

/** Apply a transport-safe manual patch while preserving untouched fields. */
export function applyManualWeatherState(previous: WeatherState, patch: Partial<WeatherState>, now = Date.now()): WeatherState {
  const merged = { ...previous, ...patch, updatedAt: now, source: "manual" };
  // Older callers can still set an explicit season without the new metadata.
  if (patch.seasonOverride === undefined && patch.season !== undefined) {
    merged.seasonOverride = patch.season;
  }
  return normalizeWeatherState(merged, previous);
}

export function formatTemperatureForUnit(value: string, unit: TemperatureUnit): string {
  const trimmed = value.trim();
  const match = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*\u00b0?\s*(F(?:ahrenheit)?|C(?:elsius)?)$/i);
  if (!match) return trimmed;

  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount)) return trimmed;

  const sourceUnit = match[2][0].toUpperCase() === "C" ? "celsius" : "fahrenheit";
  if (sourceUnit === unit) {
    return `${Math.round(amount)}${unit === "celsius" ? "C" : "F"}`;
  }

  const converted = unit === "celsius" ? (amount - 32) * (5 / 9) : amount * (9 / 5) + 32;
  return `${Math.round(converted)}${unit === "celsius" ? "C" : "F"}`;
}

export function normalizePrefs(input: unknown): WeatherPrefs {
  const source = isRecord(input) ? input : {};
  const position = isRecord(source.widgetPosition)
    ? {
        x: clamp(parseNumeric(source.widgetPosition.x) ?? 24, 0, 5000),
        y: clamp(parseNumeric(source.widgetPosition.y) ?? 96, 0, 5000),
      }
    : null;

  const layerMode = typeof source.layerMode === "string" && WEATHER_LAYERS.includes(source.layerMode as WeatherLayerMode)
    ? (source.layerMode as WeatherLayerMode)
    : DEFAULT_PREFS.layerMode;

  const performancePreset =
    typeof source.performancePreset === "string" &&
    WEATHER_PERFORMANCE_PRESETS.includes(source.performancePreset as WeatherPerformancePreset)
      ? (source.performancePreset as WeatherPerformancePreset)
      : (DEFAULT_PREFS.performancePreset ?? "balanced");

  const rawFpsCap = source.fpsCap === "auto" ? "auto" : parseNumeric(source.fpsCap);
  const fpsCap: WeatherFpsCap =
    rawFpsCap === "auto" || rawFpsCap === 60 || rawFpsCap === 30 || rawFpsCap === 20 || rawFpsCap === 15
      ? rawFpsCap
      : (DEFAULT_PREFS.fpsCap ?? "auto");

  return {
    effectsEnabled: typeof source.effectsEnabled === "boolean" ? source.effectsEnabled : DEFAULT_PREFS.effectsEnabled,
    lightningFlashEnabled:
      typeof source.lightningFlashEnabled === "boolean"
        ? source.lightningFlashEnabled
        : DEFAULT_PREFS.lightningFlashEnabled,
    layerMode,
    performancePreset,
    fpsCap,
    intensity: clamp(parseNumeric(source.intensity) ?? DEFAULT_PREFS.intensity, 0.25, 1.5),
    reducedMotion: normalizeReducedMotion(source.reducedMotion, DEFAULT_PREFS.reducedMotion),
    temperatureUnit: normalizeTemperatureUnit(source.temperatureUnit, DEFAULT_PREFS.temperatureUnit),
    pauseEffects: typeof source.pauseEffects === "boolean" ? source.pauseEffects : DEFAULT_PREFS.pauseEffects,
    widgetPosition: position,
    clockMode: normalizeClockMode(source.clockMode, DEFAULT_PREFS.clockMode),
    showForecast: typeof source.showForecast === "boolean" ? source.showForecast : DEFAULT_PREFS.showForecast,
    transitionsEnabled:
      typeof source.transitionsEnabled === "boolean" ? source.transitionsEnabled : DEFAULT_PREFS.transitionsEnabled,
    trackingMode: normalizeTrackingMode(source.trackingMode, DEFAULT_PREFS.trackingMode ?? "sidecar"),
    sidecarConnectionId:
      typeof source.sidecarConnectionId === "string" && source.sidecarConnectionId.trim()
        ? source.sidecarConnectionId.trim()
        : null,
    sidecarModel:
      typeof source.sidecarModel === "string" && source.sidecarModel.trim()
        ? source.sidecarModel.trim()
        : null,
    sidecarTriggerMode: normalizeSidecarTriggerMode(
      source.sidecarTriggerMode,
      DEFAULT_PREFS.sidecarTriggerMode ?? "every-turn",
    ),
    sidecarIntervalTurns: Math.round(
      clamp(parseNumeric(source.sidecarIntervalTurns) ?? (DEFAULT_PREFS.sidecarIntervalTurns ?? 2), 2, 10),
    ),
    includeSensoryCues:
      typeof source.includeSensoryCues === "boolean"
        ? source.includeSensoryCues
        : Boolean(DEFAULT_PREFS.includeSensoryCues ?? true),
    indoorWarmthEnabled:
      typeof source.indoorWarmthEnabled === "boolean"
        ? source.indoorWarmthEnabled
        : Boolean(DEFAULT_PREFS.indoorWarmthEnabled ?? true),
    parallaxEnabled:
      typeof source.parallaxEnabled === "boolean"
        ? source.parallaxEnabled
        : Boolean(DEFAULT_PREFS.parallaxEnabled ?? true),
    soundEnabled:
      typeof source.soundEnabled === "boolean" ? source.soundEnabled : Boolean(DEFAULT_PREFS.soundEnabled),
    soundWarmthEnabled:
      typeof source.soundWarmthEnabled === "boolean"
        ? source.soundWarmthEnabled
        : Boolean(DEFAULT_PREFS.soundWarmthEnabled ?? true),
    soundBiomeOverride: normalizeBiomeOverride(source.soundBiomeOverride, DEFAULT_PREFS.soundBiomeOverride ?? "auto"),
    soundHearthMode: normalizeHearthMode(source.soundHearthMode, DEFAULT_PREFS.soundHearthMode ?? "auto"),
    soundMixPreset: normalizeMixPreset(source.soundMixPreset, DEFAULT_PREFS.soundMixPreset ?? "balanced"),
    soundDuckOnTts:
      typeof source.soundDuckOnTts === "boolean"
        ? source.soundDuckOnTts
        : Boolean(DEFAULT_PREFS.soundDuckOnTts ?? true),
    soundPlayInBackground:
      typeof source.soundPlayInBackground === "boolean"
        ? source.soundPlayInBackground
        : Boolean(DEFAULT_PREFS.soundPlayInBackground ?? false),
    waterEnabled:
      typeof source.waterEnabled === "boolean" ? source.waterEnabled : Boolean(DEFAULT_PREFS.waterEnabled ?? true),
    wildlifeEnabled:
      typeof source.wildlifeEnabled === "boolean" ? source.wildlifeEnabled : Boolean(DEFAULT_PREFS.wildlifeEnabled ?? true),
    airBedEnabled:
      typeof source.airBedEnabled === "boolean" ? source.airBedEnabled : Boolean(DEFAULT_PREFS.airBedEnabled ?? true),
    phenomenaAudioEnabled:
      typeof source.phenomenaAudioEnabled === "boolean"
        ? source.phenomenaAudioEnabled
        : Boolean(DEFAULT_PREFS.phenomenaAudioEnabled ?? true),
    soundVolume: clamp(parseNumeric(source.soundVolume) ?? (DEFAULT_PREFS.soundVolume ?? 0.45), 0, 1),
    rainVolume: clamp(parseNumeric(source.rainVolume) ?? (DEFAULT_PREFS.rainVolume ?? 1), 0, 1),
    windVolume: clamp(parseNumeric(source.windVolume) ?? (DEFAULT_PREFS.windVolume ?? 1), 0, 1),
    thunderVolume: clamp(parseNumeric(source.thunderVolume) ?? (DEFAULT_PREFS.thunderVolume ?? 1), 0, 1),
    ambienceVolume: clamp(parseNumeric(source.ambienceVolume) ?? (DEFAULT_PREFS.ambienceVolume ?? 1), 0, 1),
  };
}
