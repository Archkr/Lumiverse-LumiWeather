import type { WeatherPalette } from "./types";

export type SolarPhase = "night" | "dawn" | "day" | "dusk";
export type WeatherSeasonName = "spring" | "summer" | "autumn" | "winter";
export type LunarPhaseName =
  | "new"
  | "waxing-crescent"
  | "first-quarter"
  | "waxing-gibbous"
  | "full"
  | "waning-gibbous"
  | "last-quarter"
  | "waning-crescent";

export interface LunarCycle {
  phase: LunarPhaseName;
  label: string;
  /** Days since new moon in `[0, 29.53)`. */
  ageDays: number;
  /** Normalized synodic progress in `[0, 1)`. */
  cycleFraction: number;
  /** Illuminated disc fraction in `[0, 1]`. */
  illumination: number;
}

/**
 * Palettes that already encode a time-of-day phase. When a scene uses one of
 * these, the palette wins over any hour-derived phase so an explicit tag choice
 * is never overridden by arithmetic.
 */
export const TIME_PHASE_PALETTES = ["dawn", "day", "dusk", "night"] as const;

/** Mid-latitude default used when a scene date carries no latitude. */
export const DEFAULT_LATITUDE = 45;

const DAY_MS = 86_400_000;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDate(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatTime(date: Date): string {
  const hours24 = date.getHours();
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${pad2(date.getMinutes())} ${suffix}`;
}

export function parseHourFromTimeString(timeValue: string): number | null {
  const normalizedTime = timeValue.trim();
  const time12 = normalizedTime.match(/^(\d{1,2}):(\d{2})(?:\s*:\s*(\d{2}))?\s*([AP]M)$/i);
  if (time12) {
    let hours = Number.parseInt(time12[1], 10);
    if (hours < 1 || hours > 12) return null;
    const minutes = Number.parseInt(time12[2], 10);
    const seconds = time12[3] ? Number.parseInt(time12[3], 10) : 0;
    if (minutes > 59 || seconds > 59) return null;
    const meridiem = time12[4].toUpperCase();
    if (meridiem === "PM" && hours < 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
    return hours;
  }

  const time24 = normalizedTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!time24) return null;
  const hours = Number.parseInt(time24[1], 10);
  const minutes = Number.parseInt(time24[2], 10);
  const seconds = time24[3] ? Number.parseInt(time24[3], 10) : 0;
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return hours;
}

/**
 * Encodes the story's calendar and wall-clock fields in UTC. This is not a real
 * instant in the user's timezone: fictional times must survive daylight-saving
 * gaps, and the same tag must resolve identically on every device.
 */
export function parseStoryDateTime(dateValue: string, timeValue: string): number | null {
  const dateMatch = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) return null;

  const normalizedTime = timeValue.trim();
  const time12 = normalizedTime.match(/^(\d{1,2}):(\d{2})(?:\s*:\s*(\d{2}))?\s*([AP]M)$/i);
  const time24 = normalizedTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (time12) {
    hours = Number.parseInt(time12[1], 10);
    minutes = Number.parseInt(time12[2], 10);
    seconds = time12[3] ? Number.parseInt(time12[3], 10) : 0;
    if (hours < 1 || hours > 12 || minutes > 59 || seconds > 59) return null;
    const meridiem = time12[4].toUpperCase();
    if (meridiem === "PM" && hours < 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
  } else if (time24) {
    hours = Number.parseInt(time24[1], 10);
    minutes = Number.parseInt(time24[2], 10);
    seconds = time24[3] ? Number.parseInt(time24[3], 10) : 0;
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
  } else {
    return null;
  }

  const year = Number.parseInt(dateMatch[1], 10);
  const month = Number.parseInt(dateMatch[2], 10);
  const day = Number.parseInt(dateMatch[3], 10);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  // setUTCFullYear avoids the Date constructor's special 1900 offset for 0-99.
  const parsed = new Date(0);
  parsed.setUTCFullYear(year, month - 1, day);
  parsed.setUTCHours(hours, minutes, seconds, 0);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day ||
    parsed.getUTCHours() !== hours ||
    parsed.getUTCMinutes() !== minutes ||
    parsed.getUTCSeconds() !== seconds
  ) {
    return null;
  }
  return parsed.getTime();
}

export function isTimePhasePalette(palette: WeatherPalette): boolean {
  return (TIME_PHASE_PALETTES as readonly string[]).includes(palette);
}

/** UTC day of year in the range 1-366, or null for an invalid timestamp. */
export function resolveDayOfYear(timestamp: number): number | null {
  if (!Number.isFinite(timestamp)) return null;
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  if (!Number.isFinite(year)) return null;
  const startOfYear = new Date(0);
  startOfYear.setUTCFullYear(year, 0, 1);
  const current = new Date(0);
  current.setUTCFullYear(year, date.getUTCMonth(), date.getUTCDate());
  const day = Math.round((current.getTime() - startOfYear.getTime()) / DAY_MS) + 1;
  return Number.isFinite(day) ? day : null;
}

/**
 * Solar declination in degrees. A standard low-order approximation that is
 * accurate to well under a degree across a calendar year, which is far tighter
 * than this scene model needs.
 */
export function resolveSolarDeclination(dayOfYear: number): number {
  const clamped = Math.min(Math.max(dayOfYear, 1), 366);
  return 23.44 * Math.sin(toRadians((360 / 365) * (clamped - 81)));
}

/**
 * Sunrise/sunset half-angle in degrees: the standard hour-angle solution.
 * Returns null for polar day/night, where the sun never crosses the horizon;
 * `resolvePolarState` distinguishes those two cases.
 */
export function resolveDayHalfAngle(latitude: number, declination: number): number | null {
  const cosHourAngle = -Math.tan(toRadians(latitude)) * Math.tan(toRadians(declination));
  if (!Number.isFinite(cosHourAngle) || cosHourAngle >= 1 || cosHourAngle <= -1) return null;
  return toDegrees(Math.acos(cosHourAngle));
}

export type PolarState = "day" | "night" | null;

/**
 * Distinguishes polar day (`cosHourAngle <= -1`: the sun stays up) from polar
 * night (`cosHourAngle >= 1`: the sun never rises). Returns null outside the
 * polar cases, where the regular hour-angle bands apply.
 */
export function resolvePolarState(latitude: number, declination: number): PolarState {
  const cosHourAngle = -Math.tan(toRadians(latitude)) * Math.tan(toRadians(declination));
  if (!Number.isFinite(cosHourAngle)) return null;
  if (cosHourAngle <= -1) return "day";
  if (cosHourAngle >= 1) return "night";
  return null;
}

export function resolveSeasonFromDayOfYear(dayOfYear: number, latitude = DEFAULT_LATITUDE): WeatherSeasonName {
  let season: WeatherSeasonName;
  if (dayOfYear < 80 || dayOfYear >= 355) season = "winter";
  else if (dayOfYear < 172) season = "spring";
  else if (dayOfYear < 266) season = "summer";
  else season = "autumn";

  if (latitude < 0) {
    const inverted: Record<WeatherSeasonName, WeatherSeasonName> = {
      winter: "summer",
      spring: "autumn",
      summer: "winter",
      autumn: "spring",
    };
    return inverted[season];
  }
  return season;
}

export interface SolarArc {
  phase: SolarPhase;
  /** Approximate sun altitude in degrees; negative below the horizon. */
  sunAltitude: number;
  season: WeatherSeasonName;
  /** Sunrise time in decimal hours [0..24], or null during polar day/night. */
  sunriseHour: number | null;
  /** Sunset time in decimal hours [0..24], or null during polar day/night. */
  sunsetHour: number | null;
  /** Normalized sun screen coordinate [0..1, 0..1] sweeping east (left) to west (right). */
  sunSkyPos: { x: number; y: number };
  /** Normalized moon screen coordinate [0..1, 0..1] sweeping across the nocturnal sky. */
  moonSkyPos: { x: number; y: number };
  polar: PolarState;
}

export function formatSolarHour(hour: number | null, polar?: PolarState): string {
  if (hour === null || !Number.isFinite(hour)) {
    if (polar === "day") return "Polar day";
    if (polar === "night") return "Polar night";
    return "—";
  }
  const totalMinutes = ((Math.round(hour * 60) % 1440) + 1440) % 1440;
  const h24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${pad2(mins)} ${suffix}`;
}

export function formatUtcDate(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function formatUtcTime(timestamp: number): string {
  const d = new Date(timestamp);
  const hours24 = d.getUTCHours();
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${pad2(d.getUTCMinutes())} ${suffix}`;
}

function computeSkyArcPosition(progress01: number, peakAltitudeFactor: number): { x: number; y: number } {
  const t = Math.min(1, Math.max(0, progress01));
  const x = 0.1 + t * 0.8;
  const arch = Math.sin(t * Math.PI);
  const zenithY = 0.44 - Math.min(0.32, Math.max(0.08, peakAltitudeFactor * 0.30));
  const y = 0.46 - arch * (0.46 - zenithY);
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
  };
}

/**
 * Resolves the solar phase, sunrise/sunset hours, and sky coordinates for a story date and time.
 *
 * `dateValue`/`timeValue` are the story strings from a weather tag, so this
 * shares `parseStoryDateTime` validation with the rest of normalization. The
 * `day` phase is returned when the pair cannot be parsed, matching the fallback
 * that `derivePalette` already used.
 */
export function resolveSolarArc(
  dateValue: string,
  timeValue: string,
  latitude = DEFAULT_LATITUDE,
): SolarArc {
  const clampedLat = Math.min(89, Math.max(-89, Number.isFinite(latitude) ? latitude : DEFAULT_LATITUDE));
  const timestamp = parseStoryDateTime(dateValue, timeValue);
  if (timestamp === null) {
    return {
      phase: "day",
      sunAltitude: 0,
      season: "spring",
      sunriseHour: 6,
      sunsetHour: 18,
      sunSkyPos: { x: 0.5, y: 0.18 },
      moonSkyPos: { x: 0.78, y: 0.18 },
      polar: null,
    };
  }

  const when = new Date(timestamp);
  const dayOfYear = resolveDayOfYear(timestamp) ?? 1;
  const declination = resolveSolarDeclination(dayOfYear);
  const polar = resolvePolarState(clampedLat, declination);
  const halfAngle = resolveDayHalfAngle(clampedLat, declination);

  const hourDecimal = when.getUTCHours() + when.getUTCMinutes() / 60 + when.getUTCSeconds() / 3600;
  const hourFraction = hourDecimal / 24;
  const sunAltitude = 90 * Math.cos(2 * Math.PI * (hourFraction - 0.5));
  const season = resolveSeasonFromDayOfYear(dayOfYear, clampedLat);

  // Peak solar elevation factor based on latitude & declination (higher near tropics/summer).
  const maxNoonElevDeg = Math.max(8, 90 - Math.abs(clampedLat - declination));
  const peakFactor = Math.min(1, Math.max(0.2, maxNoonElevDeg / 90));

  // Night progress wraps from ~6 PM (18h) -> midnight (0h) -> ~6 AM (6h) into [0..1].
  const nightProgress = (((hourDecimal - 18) % 24) + 24) % 24 / 12;
  const moonSkyPos = computeSkyArcPosition(Math.min(1, Math.max(0, nightProgress)), 0.78);

  // Polar day and polar night collapse to a single unambiguous phase.
  if (polar === "day" || polar === "night") {
    const sunSkyPos = computeSkyArcPosition(hourFraction, polar === "day" ? 0.32 : 0.05);
    return {
      phase: polar,
      sunAltitude,
      season,
      sunriseHour: null,
      sunsetHour: null,
      sunSkyPos,
      moonSkyPos,
      polar,
    };
  }

  // Fraction of the day from solar noon to sunrise/sunset. The hour angle is in
  // degrees, so 15 degrees equals one hour; dividing by 360 yields a day fraction.
  const halfDayFraction = (halfAngle ?? 0) / 360;
  const sunriseHour = Number(((0.5 - halfDayFraction) * 24).toFixed(2));
  const sunsetHour = Number(((0.5 + halfDayFraction) * 24).toFixed(2));
  const daySpan = Math.max(1, sunsetHour - sunriseHour);
  const sunProgress = (hourDecimal - sunriseHour) / daySpan;
  const sunSkyPos = computeSkyArcPosition(sunProgress, peakFactor);

  // Twilight tracks the seasonal swing in day length (broad near the solstices,
  // narrow near the equinoxes). Around half an hour at mid-latitude, which reads
  // as dawn/dusk without swallowing the daylight phase.
  const twilight = Math.min(0.02 + halfDayFraction * 0.16, 0.06);

  const dawnStart = 0.5 - halfDayFraction - twilight;
  const sunriseEnd = 0.5 - halfDayFraction + twilight;
  const sunsetStart = 0.5 + halfDayFraction - twilight;
  const duskEnd = 0.5 + halfDayFraction + twilight;

  let phase: SolarPhase;
  if (hourFraction < dawnStart || hourFraction >= duskEnd) phase = "night";
  else if (hourFraction < sunriseEnd) phase = "dawn";
  else if (hourFraction < sunsetStart) phase = "day";
  else phase = "dusk";

  return {
    phase,
    sunAltitude,
    season,
    sunriseHour,
    sunsetHour,
    sunSkyPos,
    moonSkyPos,
    polar,
  };
}

/**
 * Coarse 24-hour phase used only when a scene has no usable calendar date. Kept
 * deliberately separate from `resolveSolarArc` so the midnight-boundary behavior
 * that existing tags rely on cannot drift.
 */
export function phaseFromHour(hour: number | null): SolarPhase {
  if (hour === null) return "day";
  if (hour < 6) return "night";
  if (hour < 10) return "dawn";
  if (hour < 18) return "day";
  if (hour < 21) return "dusk";
  return "night";
}

/**
 * Single source of truth for the HUD's time phase. An explicit phase palette
 * always wins; otherwise the hour falls back to the coarse table.
 */
export function resolveHudTimePhase(palette: WeatherPalette, hour: number | null): SolarPhase {
  if (isTimePhasePalette(palette)) return palette as SolarPhase;
  return phaseFromHour(hour);
}

export function hourFromStoryTime(timeValue: string): number | null {
  return parseHourFromTimeString(timeValue);
}

/** Maps a coarse phase onto its phase palette. */
export function phaseToPalette(phase: SolarPhase): WeatherPalette {
  return phase;
}

/**
 * Derives a palette when the tag does not name one. Conditions with a dedicated
 * palette win; otherwise the hour resolves through `phaseFromHour`, so the
 * palette and the HUD's phase label share exactly one set of boundaries.
 */
export function derivePalette(condition: string, dateValue: string, timeValue: string): WeatherPalette {
  if (condition === "storm") return "storm";
  if (condition === "fog") return "mist";
  if (condition === "snow") return "snow";

  const hour = parseHourFromTimeString(timeValue);
  if (parseStoryDateTime(dateValue, timeValue) === null && hour === null) {
    return condition === "cloudy" || condition === "rain" ? "dusk" : "day";
  }
  return phaseToPalette(phaseFromHour(hour));
}

/** Season for a story date, or null when the pair is not a real calendar value. */
export function seasonFromStoryDate(
  dateValue: string,
  timeValue: string,
  latitude = DEFAULT_LATITUDE,
): WeatherSeasonName | null {
  const timestamp = parseStoryDateTime(dateValue, timeValue);
  if (timestamp === null) return null;
  const dayOfYear = resolveDayOfYear(timestamp);
  return dayOfYear === null ? null : resolveSeasonFromDayOfYear(dayOfYear, latitude);
}

/** Astronomical J2000 reference new moon: 2000-01-06 18:14 UTC. */
export const SYNODIC_MONTH_DAYS = 29.530588853;
const SYNODIC_MONTH_MS = SYNODIC_MONTH_DAYS * DAY_MS;
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

const LUNAR_PHASE_LABELS: Record<LunarPhaseName, string> = {
  "new": "New moon",
  "waxing-crescent": "Waxing crescent",
  "first-quarter": "First quarter",
  "waxing-gibbous": "Waxing gibbous",
  "full": "Full moon",
  "waning-gibbous": "Waning gibbous",
  "last-quarter": "Last quarter",
  "waning-crescent": "Waning crescent",
};

export function lunarPhaseFromFraction(cycleFraction: number): LunarPhaseName {
  const normalized = (((cycleFraction % 1) + 1) % 1);
  if (normalized < 0.0625 || normalized >= 0.9375) return "new";
  if (normalized < 0.1875) return "waxing-crescent";
  if (normalized < 0.3125) return "first-quarter";
  if (normalized < 0.4375) return "waxing-gibbous";
  if (normalized < 0.5625) return "full";
  if (normalized < 0.6875) return "waning-gibbous";
  if (normalized < 0.8125) return "last-quarter";
  return "waning-crescent";
}

export interface DiurnalState {
  phase: SolarPhase;
  /** 0 at deep night, 1 at full midday daylight. */
  daylight: number;
  /** 0 away from twilight, 1 at peak dawn/dusk golden-hour transition. */
  twilight: number;
  /** 0 at midday, 1 at deep night. */
  night: number;
  /** Decimal hour [0..24). */
  hour: number;
  /** True during quiet post-midnight hours (00:00-04:59). */
  isLateNight: boolean;
}

const PHASE_DEFAULT_HOURS: Record<SolarPhase, number> = {
  dawn: 6.25,
  day: 13.0,
  dusk: 19.25,
  night: 22.5,
};

/**
 * Resolves a continuous diurnal state (`phase`, `daylight`, `twilight`, `night`,
 * `hour`, `isLateNight`) from a scene's palette, story date/time, and latitude.
 * Explicit time-phase palettes (`dawn`, `day`, `dusk`, `night`) anchor the phase
 * while mood/weather palettes (`festival`, `neon`, `storm`, `mist`, `snow`, etc.)
 * track the story clock smoothly across the full 24-hour cycle.
 */
export function resolveDiurnalState(
  palette: WeatherPalette,
  dateValue: string,
  timeValue: string,
  latitude = DEFAULT_LATITUDE,
): DiurnalState {
  const arc = resolveSolarArc(dateValue, timeValue, latitude);
  const parsedTs = parseStoryDateTime(dateValue, timeValue);
  let hourDecimal: number;
  if (parsedTs !== null) {
    const d = new Date(parsedTs);
    hourDecimal = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  } else {
    const coarseHour = parseHourFromTimeString(timeValue);
    hourDecimal = coarseHour !== null ? coarseHour + 0.25 : PHASE_DEFAULT_HOURS[isTimePhasePalette(palette) ? (palette as SolarPhase) : "day"];
  }

  let phase: SolarPhase;
  if (isTimePhasePalette(palette)) {
    phase = palette as SolarPhase;
  } else if (palette === "golden-hour") {
    phase = hourDecimal < 12 ? "dawn" : "dusk";
  } else if (palette === "twilight") {
    phase = hourDecimal < 12 ? "dawn" : "dusk";
  } else if (parsedTs !== null) {
    phase = arc.phase;
  } else {
    phase = phaseFromHour(parseHourFromTimeString(timeValue));
  }

  // Compute smooth daylight/twilight/night weights anchored to the resolved phase & clock.
  let daylight = 0;
  let twilight = 0;
  let night = 0;

  if (isTimePhasePalette(palette)) {
    if (phase === "day") {
      daylight = 1;
      twilight = 0;
      night = 0;
    } else if (phase === "night") {
      daylight = 0;
      twilight = 0;
      night = 1;
    } else {
      // dawn or dusk
      daylight = 0.42;
      twilight = 1;
      night = 0.35;
    }
  } else if (arc.polar === "day") {
    daylight = 0.92;
    twilight = 0.22;
    night = 0;
  } else if (arc.polar === "night") {
    daylight = 0;
    twilight = 0.1;
    night = 1;
  } else {
    const sunrise = arc.sunriseHour ?? 6;
    const sunset = arc.sunsetHour ?? 18;
    const smooth = (edge0: number, edge1: number, x: number): number => {
      const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(1e-4, edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };
    const riseBlend = smooth(sunrise - 1.1, sunrise + 1.2, hourDecimal);
    const setBlend = 1 - smooth(sunset - 1.2, sunset + 1.1, hourDecimal);
    daylight = Number(Math.min(1, Math.max(0, riseBlend * setBlend)).toFixed(3));
    const dawnGlow = Math.exp(-Math.pow((hourDecimal - sunrise) / 1.15, 2));
    const duskGlow = Math.exp(-Math.pow((hourDecimal - sunset) / 1.15, 2));
    twilight = Number(Math.min(1, Math.max(dawnGlow, duskGlow)).toFixed(3));
    night = Number(Math.min(1, Math.max(0, 1 - daylight - twilight * 0.42)).toFixed(3));

    if (palette === "golden-hour" || palette === "twilight") {
      twilight = Math.max(twilight, 0.88);
      daylight = palette === "golden-hour" ? Math.max(daylight, 0.55) : Math.min(daylight, 0.35);
      night = palette === "twilight" ? Math.max(night, 0.45) : Math.min(night, 0.25);
    }
  }

  const isLateNight = (hourDecimal >= 0 && hourDecimal < 5) && phase === "night";

  return {
    phase,
    daylight,
    twilight,
    night,
    hour: Number(hourDecimal.toFixed(2)),
    isLateNight,
  };
}

/**
 * Picks a natural representative clock string for a requested diurnal phase,
 * respecting the story date and latitude's sunrise/sunset curve.
 */
export function timeForDiurnalPhase(
  phase: SolarPhase,
  dateValue: string,
  latitude = DEFAULT_LATITUDE,
): string {
  const arc = resolveSolarArc(dateValue, "12:00 PM", latitude);
  let targetHour: number;
  switch (phase) {
    case "dawn":
      targetHour = arc.sunriseHour !== null ? arc.sunriseHour + 0.15 : 6.25;
      break;
    case "day":
      targetHour = 13.5;
      break;
    case "dusk":
      targetHour = arc.sunsetHour !== null ? arc.sunsetHour - 0.15 : 19.25;
      break;
    case "night":
    default:
      targetHour = arc.sunsetHour !== null ? Math.min(23.25, Math.max(21.25, arc.sunsetHour + 2.5)) : 22.25;
      break;
  }
  const totalMinutes = ((Math.round(targetHour * 60) % 1440) + 1440) % 1440;
  const h24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${pad2(mins)} ${suffix}`;
}

/**
 * Resolves the astronomical lunar phase and disc illumination for a story date.
 * Supports custom fantasy lunar periods and phase offsets for secondary moons.
 * Falls back to a full moon when the date is not a parseable calendar value so
 * legacy or dateless night scenes retain their full moonlight intensity.
 */
export function resolveLunarPhase(
  dateValue: string,
  timeValue = "12:00 PM",
  cycleDays = SYNODIC_MONTH_DAYS,
  phaseOffsetDays = 0,
): LunarCycle {
  const safeCycleDays = Number.isFinite(cycleDays) && cycleDays >= 2 ? cycleDays : SYNODIC_MONTH_DAYS;
  const safeCycleMs = safeCycleDays * DAY_MS;
  const timestamp =
    parseStoryDateTime(dateValue, timeValue) ??
    parseStoryDateTime(dateValue, "12:00 PM");
  if (timestamp === null) {
    return {
      phase: "full",
      label: LUNAR_PHASE_LABELS.full,
      ageDays: Number((safeCycleDays / 2).toFixed(2)),
      cycleFraction: 0.5,
      illumination: 1,
    };
  }

  const elapsedMs = timestamp - NEW_MOON_EPOCH_MS + phaseOffsetDays * DAY_MS;
  const cycleFraction = (((elapsedMs / safeCycleMs) % 1) + 1) % 1;
  const ageDays = Number((cycleFraction * safeCycleDays).toFixed(2));
  const illumination = Number(((1 - Math.cos(2 * Math.PI * cycleFraction)) / 2).toFixed(3));
  const phase = lunarPhaseFromFraction(cycleFraction);

  return {
    phase,
    label: LUNAR_PHASE_LABELS[phase],
    ageDays,
    cycleFraction: Number(cycleFraction.toFixed(4)),
    illumination,
  };
}
