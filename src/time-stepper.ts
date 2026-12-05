import { MAX_FORECAST_DAYS, isRealCalendarDate } from "./forecast-utils";
import { normalizeWeatherState } from "./shared";
import {
  formatUtcDate,
  formatUtcTime,
  parseStoryDateTime,
  resolveSolarArc,
  seasonFromStoryDate,
} from "./time-utils";
import type {
  ForecastEntry,
  WeatherCondition,
  WeatherPalette,
  WeatherState,
  WeatherTimeStep,
  WeatherWorldConfig,
} from "./types";
import { DEFAULT_WORLD_CONFIG } from "./world-config";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function deriveSteppedPalette(
  condition: WeatherCondition,
  dateValue: string,
  timeValue: string,
  latitude: number,
): WeatherPalette {
  if (condition === "storm") return "storm";
  if (condition === "fog") return "mist";
  if (condition === "snow") return "snow";
  return resolveSolarArc(dateValue, timeValue, latitude).phase;
}

function defaultSummaryForCondition(condition: WeatherCondition): string {
  switch (condition) {
    case "cloudy":
      return "Overcast skies";
    case "rain":
      return "Steady rain";
    case "storm":
      return "Rolling thunderstorm";
    case "snow":
      return "Falling snow";
    case "fog":
      return "Low-lying fog";
    case "clear":
    default:
      return "Clear skies";
  }
}

function defaultIntensityForCondition(condition: WeatherCondition, fallback: number): number {
  switch (condition) {
    case "storm":
      return 0.88;
    case "rain":
      return 0.68;
    case "snow":
      return 0.65;
    case "fog":
      return 0.62;
    case "cloudy":
      return 0.52;
    case "clear":
    default:
      return Math.min(0.45, Math.max(0.25, fallback));
  }
}

function rollForecastForward(
  forecast: ForecastEntry[],
  newDate: string,
  activeCondition: WeatherCondition,
  activeTemperature: string,
  activeSummary: string,
): ForecastEntry[] {
  const kept = forecast
    .filter((entry) => isRealCalendarDate(entry.date) && entry.date > newDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (kept.length >= 3 || !isRealCalendarDate(newDate)) {
    return kept.slice(0, MAX_FORECAST_DAYS);
  }

  const baseMs = parseStoryDateTime(newDate, "12:00 PM");
  if (baseMs === null) return kept;

  const existingDates = new Set(kept.map((entry) => entry.date));
  const lastKnown = kept[kept.length - 1];
  const result = [...kept];

  for (let offset = 1; offset <= 5 && result.length < 3; offset += 1) {
    const candidateDate = formatUtcDate(baseMs + offset * DAY_MS);
    if (existingDates.has(candidateDate)) continue;
    existingDates.add(candidateDate);
    result.push({
      date: candidateDate,
      condition: lastKnown?.condition ?? activeCondition,
      temperature: lastKnown?.temperature || activeTemperature,
      summary: lastKnown?.summary || activeSummary || defaultSummaryForCondition(activeCondition),
    });
  }

  return result.sort((a, b) => a.date.localeCompare(b.date)).slice(0, MAX_FORECAST_DAYS);
}

/**
 * Advances a WeatherState by a quick time step (`+15m`, `+1h`, `+6h`, `next-dawn`, `next-day`).
 * When crossing into a new calendar date that exists in `forecast`, adopts that forecast day's
 * condition, temperature, and summary automatically and rolls the remaining outlook forward.
 */
export function advanceWeatherStateByStep(
  state: WeatherState,
  step: WeatherTimeStep,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
  now = Date.now(),
): WeatherState {
  const currentMs = parseStoryDateTime(state.date, state.time) ?? parseStoryDateTime(state.date, "12:00 PM") ?? now;
  const arc = resolveSolarArc(state.date, state.time, worldConfig.latitude);

  let nextMs = currentMs;
  switch (step) {
    case "+15m":
      nextMs = currentMs + 15 * MINUTE_MS;
      break;
    case "+1h":
      nextMs = currentMs + HOUR_MS;
      break;
    case "+6h":
      nextMs = currentMs + 6 * HOUR_MS;
      break;
    case "next-day":
      nextMs = currentMs + DAY_MS;
      break;
    case "next-dawn": {
      const dawnHour = arc.sunriseHour !== null ? arc.sunriseHour : 6.5;
      const d = new Date(currentMs);
      const currentHour = d.getUTCHours() + d.getUTCMinutes() / 60;
      const targetDayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0);
      const targetOffsetMs = Math.round(dawnHour * HOUR_MS);
      nextMs = currentHour < dawnHour - 0.15 ? targetDayStart + targetOffsetMs : targetDayStart + DAY_MS + targetOffsetMs;
      break;
    }
  }

  const nextDate = formatUtcDate(nextMs);
  const nextTime = formatUtcTime(nextMs);
  const dateChanged = nextDate !== state.date;

  let nextCondition = state.condition;
  let nextTemp = state.temperature;
  let nextSummary = state.summary;
  let nextIntensity = state.intensity;

  if (dateChanged) {
    const matchedForecast = state.forecast.find((entry) => entry.date === nextDate);
    if (matchedForecast) {
      nextCondition = matchedForecast.condition;
      if (matchedForecast.temperature) nextTemp = matchedForecast.temperature;
      if (matchedForecast.summary) nextSummary = matchedForecast.summary;
      nextIntensity = defaultIntensityForCondition(matchedForecast.condition, state.intensity);
    }
  }

  const nextPalette = deriveSteppedPalette(nextCondition, nextDate, nextTime, worldConfig.latitude);
  const derivedSeason = seasonFromStoryDate(nextDate, nextTime, worldConfig.latitude);
  const nextForecast = dateChanged
    ? rollForecastForward(state.forecast, nextDate, nextCondition, nextTemp, nextSummary)
    : state.forecast;

  return normalizeWeatherState(
    {
      ...state,
      date: nextDate,
      time: nextTime,
      condition: nextCondition,
      temperature: nextTemp,
      summary: nextSummary,
      intensity: nextIntensity,
      palette: nextPalette,
      season: state.seasonOverride ?? derivedSeason ?? state.season,
      seasonOverride: state.seasonOverride ?? null,
      forecast: nextForecast,
      updatedAt: now,
      source: "manual",
    },
    state,
    worldConfig.latitude,
  );
}

/**
 * Jumps the active WeatherState directly to a clicked ForecastEntry, keeping the
 * current clock time (or morning 9:00 AM if invalid), updating season/palette, and rolling forecast forward.
 */
export function applyForecastDayToState(
  state: WeatherState,
  entry: ForecastEntry,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
  now = Date.now(),
): WeatherState {
  if (!isRealCalendarDate(entry.date)) return state;
  const targetTime = parseStoryDateTime(entry.date, state.time) !== null ? state.time : "9:00 AM";
  const nextCondition = entry.condition;
  const nextTemp = entry.temperature || state.temperature;
  const nextSummary = entry.summary || defaultSummaryForCondition(nextCondition);
  const nextIntensity = defaultIntensityForCondition(nextCondition, state.intensity);
  const nextPalette = deriveSteppedPalette(nextCondition, entry.date, targetTime, worldConfig.latitude);
  const derivedSeason = seasonFromStoryDate(entry.date, targetTime, worldConfig.latitude);
  const nextForecast = rollForecastForward(state.forecast, entry.date, nextCondition, nextTemp, nextSummary);

  return normalizeWeatherState(
    {
      ...state,
      date: entry.date,
      time: targetTime,
      condition: nextCondition,
      temperature: nextTemp,
      summary: nextSummary,
      intensity: nextIntensity,
      palette: nextPalette,
      season: state.seasonOverride ?? derivedSeason ?? state.season,
      seasonOverride: state.seasonOverride ?? null,
      forecast: nextForecast,
      updatedAt: now,
      source: "manual",
    },
    state,
    worldConfig.latitude,
  );
}
