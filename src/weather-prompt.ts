import {
  WEATHER_CONDITIONS,
  WEATHER_EXPOSURES,
  WEATHER_PALETTES,
  WEATHER_PHENOMENA,
  WEATHER_SEASONS,
} from "./shared";
import { formatForecastEntry } from "./forecast-utils";
import { formatSolarHour, resolveLunarPhase, resolveSolarArc } from "./time-utils";
import type { WeatherState, WeatherWorldConfig } from "./types";
import { DEFAULT_WORLD_CONFIG, formatWorldDate, normalizeLocationKey } from "./world-config";

export interface ScenePromptOptions {
  previousState?: WeatherState | null;
  includeSensoryCues?: boolean;
  worldConfig?: WeatherWorldConfig;
  firstStoryDate?: string | null;
}

export function buildWeatherTagExample(): string {
  return '<weather-state location="Example Location" date="2026-01-15" time="3:00 PM" condition="rain" summary="Steady afternoon rain" temperature="60F" intensity="0.65" wind="breezy" windDirection="west" palette="storm" season="winter" exposure="outdoor" phenomenon="none" forecast="2026-01-16: rain, 58F, lingering showers | 2026-01-17: cloudy, 56F, cool overcast skies | 2026-01-18: clear, 57F, mild winter sunshine"></weather-state>';
}

/**
 * Generates concise environmental sensory notes and transition diffs so the main
 * narrative model reacts naturally to sudden shifts without over-describing static skies.
 */
export function buildSensoryCues(
  current: WeatherState | null,
  previous?: WeatherState | null,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
): string {
  if (!current) return "";

  const cues: string[] = [];
  const exposure = current.exposure ?? "outdoor";
  const phenomenon = current.phenomenon ?? "none";

  // 1. Transition diff when something notable shifted since the prior turn
  if (previous) {
    const shifts: string[] = [];
    if (normalizeLocationKey(previous.location) !== normalizeLocationKey(current.location)) {
      shifts.push(`location moved to ${current.location}`);
    }
    if (previous.condition !== current.condition) {
      shifts.push(`weather shifted from ${previous.condition} to ${current.condition}`);
    } else if (Math.abs(current.intensity - previous.intensity) >= 0.25) {
      shifts.push(
        current.intensity > previous.intensity
          ? `${current.condition} intensified`
          : `${current.condition} eased`,
      );
    }
    if ((previous.exposure ?? "outdoor") !== exposure) {
      shifts.push(`moved from ${previous.exposure ?? "outdoor"} to ${exposure}`);
    }
    if ((previous.phenomenon ?? "none") !== phenomenon) {
      shifts.push(
        phenomenon === "none"
          ? `${previous.phenomenon} subsided`
          : `${phenomenon} began`,
      );
    }
    if (previous.palette !== current.palette && previous.condition === current.condition) {
      shifts.push(`light shifted from ${previous.palette} to ${current.palette}`);
    }
    if (shifts.length > 0) {
      cues.push(`Recent shift: ${shifts.join("; ")}.`);
    }
  }

  // 2. Concise atmospheric cues grounded in exposure, condition, moon, and phenomenon
  const sensory: string[] = [];
  if (exposure === "underwater") {
    sensory.push("submerged beneath shimmering water with muted acoustics and drifting currents");
  } else if (exposure === "underground") {
    sensory.push("sheltered underground where surface sky and precipitation are unseen");
  } else if (exposure === "vehicle") {
    if (current.condition === "rain" || current.condition === "storm") {
      sensory.push("rain streaks horizontally across the moving cabin windows");
    } else if (current.condition === "snow") {
      sensory.push("snow sweeps past the moving cabin glass");
    } else {
      sensory.push("passing landscape visible through the cabin windows");
    }
  } else if (exposure === "indoor") {
    if (current.condition === "rain" || current.condition === "storm") {
      sensory.push("rain beads on the windowpanes with muffled weather outside");
    } else if (current.condition === "snow") {
      sensory.push("frost rims the glass while snowfall drifts outside");
    } else if (current.condition === "fog") {
      sensory.push("fog shrouds the view beyond the windows");
    }
  } else {
    if (current.condition === "fog" && current.intensity >= 0.55) {
      sensory.push("visibility is reduced in thick fog");
    } else if (current.condition === "storm") {
      sensory.push("heavy storm gusts, driving rain, and intermittent lightning");
    } else if (current.condition === "snow" && current.intensity >= 0.65) {
      sensory.push("thick snowfall chills the air and softens distant silhouettes");
    }
  }

  if (phenomenon === "autumn-leaves") sensory.push("crimson and amber leaves tumble on the breeze");
  else if (phenomenon === "blossoms") sensory.push("blossom petals drift through the air");
  else if (phenomenon === "aurora") sensory.push("luminous aurora ribbons shimmer overhead");
  else if (phenomenon === "meteor-shower") sensory.push("occasional shooting stars streak across the night sky");
  else if (phenomenon === "rainbow") sensory.push("a rainbow arches faintly through the clearing mist");
  else if (phenomenon === "eclipse") sensory.push("eerie eclipse twilight dims the sky beneath a glowing solar corona");
  else if (phenomenon === "blood-moon") sensory.push("a crimson blood moon casts an eerie scarlet glow");
  else if (phenomenon === "heat-haze") sensory.push("radiant heat shimmers across the horizon");
  else if (phenomenon === "hail") sensory.push("icy hail pellets clatter sharply against surfaces");
  else if (phenomenon === "embers") sensory.push("glowing embers rise through the air");
  else if (phenomenon === "ashfall") sensory.push("pale volcanic ash drifts down through hazy air");
  else if (phenomenon === "fireflies") sensory.push("softly glowing fireflies weave through the air");
  else if (phenomenon === "sandstorm") sensory.push("blowing grit and ochre dust choke visibility");

  if (
    exposure !== "underground" &&
    exposure !== "underwater" &&
    current.palette === "night" &&
    (current.condition === "clear" || current.condition === "cloudy") &&
    phenomenon !== "blood-moon"
  ) {
    const lunar = resolveLunarPhase(current.date, current.time, worldConfig.lunarCycleDays);
    if (lunar.illumination >= 0.85) {
      sensory.push("bright full moonlight illuminates the night");
    } else if (lunar.illumination <= 0.1) {
      sensory.push("moonless starlight leaves shadows deep");
    }
  }

  if (sensory.length > 0) {
    cues.push(`Sensory cues: ${sensory.join("; ")}.`);
  }

  return cues.join(" ");
}

export function summarizeWeatherState(
  state: WeatherState | null,
  includeTagHint = true,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
  firstStoryDate?: string | null,
): string {
  if (!state) return "No saved weather state yet.";
  const lunar = resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays);
  const arc = resolveSolarArc(state.date, state.time, worldConfig.latitude);
  const displayDate = formatWorldDate(state.date, worldConfig, firstStoryDate);
  const dateLabel = displayDate !== state.date ? `${displayDate} (${state.date})` : state.date;

  const lines = [
    `Location: ${state.location}`,
    `Date: ${dateLabel}`,
    `Time: ${state.time}`,
    `Condition: ${state.condition}`,
    `Summary: ${state.summary}`,
    `Temperature: ${state.temperature}`,
    `Intensity: ${state.intensity.toFixed(2)}`,
    `Wind: ${state.wind}`,
    `Wind direction: ${state.windDirection}`,
    `Palette: ${state.palette}`,
    `Season: ${state.season}`,
    `Exposure: ${state.exposure ?? "outdoor"}`,
    `Phenomenon: ${state.phenomenon ?? "none"}`,
    `Lunar phase: ${lunar.label} (${Math.round(lunar.illumination * 100)}% illuminated)`,
  ];
  if (worldConfig.secondMoonEnabled) {
    const moon2 = resolveLunarPhase(state.date, state.time, worldConfig.secondMoonCycleDays, 4.2);
    lines.push(`Second moon: ${moon2.label} (${Math.round(moon2.illumination * 100)}%)`);
  }
  if (arc.polar === "day" || arc.polar === "night") {
    lines.push(`Solar cycle: ${arc.polar === "day" ? "Polar day (midnight sun)" : "Polar night"}`);
  }
  if (state.forecast.length > 0) {
    lines.push(`Forecast: ${state.forecast.map(formatForecastEntry).join(" | ")}`);
  } else if (includeTagHint) {
    lines.push("Forecast: Not set yet; create a near-term outlook in the next tag.");
  }
  if (worldConfig.climateRule) {
    lines.push(`World climate: ${worldConfig.climateRule}`);
  }
  return lines.join(" | ");
}

export function buildTrackerMacro(): string {
  return [
    "IMPORTANT OUTPUT FORMAT:",
    "Write the visible reply first, then append exactly one final XML weather-state tag.",
    "Never omit the weather-state tag, even when the scene state stays unchanged.",
    "Treat date and time as story-continuity state, not as a timestamp for this reply.",
    "Copy the current date and time exactly unless the visible narrative explicitly establishes that time passed.",
    "Do not advance time merely because another message was sent, because dialogue occurred, or because real-world time passed.",
    "Brief dialogue and quick actions normally keep the exact same time; only advance it for narrated waits, travel, sleep, time skips, or other clear elapsed time.",
    "When time does advance, make the amount match the elapsed time established by the narrative.",
    "Preserve every other current scene field unless the visible narrative changes it; maintain the forecast as instructed below.",
    "Do not wrap the tag in markdown fences.",
    "Do not explain the tag or mention it in visible prose.",
    "Never place visible prose after the tag.",
    "Emit the tag as the very last text in the assistant message.",
    `Allowed conditions: ${WEATHER_CONDITIONS.join(", ")}`,
    `Allowed palettes: ${WEATHER_PALETTES.join(", ")}`,
    `Allowed seasons: ${WEATHER_SEASONS.join(", ")}`,
    `Allowed exposures: ${WEATHER_EXPOSURES.join(", ")}`,
    `Allowed phenomena: ${WEATHER_PHENOMENA.join(", ")}`,
    "Use location, date, time, condition, summary, temperature, intensity, wind, windDirection, palette, and forecast.",
    "windDirection is where the wind comes from and must be one of: none, north, northeast, east, southeast, south, southwest, west, northwest.",
    "season is optional and, when present, is one of: spring, summer, autumn, winter.",
    "exposure is optional (outdoor, sheltered, indoor, underground, underwater, vehicle) and tracks whether the active scene is in open air, under cover/porch/canopy, inside a building looking through windows, underground, submerged underwater, or inside a moving vehicle.",
    `phenomenon is optional (${WEATHER_PHENOMENA.join(", ")}) for special atmospheric effects.`,
    "Include a non-empty forecast attribute in every weather-state tag, even when the visible narrative does not discuss future weather.",
    "Project the next three story calendar days by default, with at most five future days total. Use real YYYY-MM-DD calendar dates strictly after the date in this tag, in chronological order with no duplicate days.",
    "Separate forecast entries with a pipe and format each as date: condition, temperature, summary. Include a supported condition, a temperature with an F or C suffix, and a brief summary for each day; keep the scene's temperature unit.",
    "Use future weather established by the story when available. Otherwise create a plausible near-term outlook from the scene's location, season, current weather, and temperature; this is a projection of fictional story weather, not live forecast data.",
    "Copy existing future forecast entries unchanged unless the narrative establishes a weather change. Fill missing days in the default three-day horizon plausibly rather than leaving the forecast empty; preserve later saved days within the five-entry limit.",
    "When the story date advances, remove entries on or before that date, keep the remaining future outlook, and add missing days to restore the default three-day horizon. Base all forecast dates on the story date in this tag, never on the device date or the example date below.",
    "Stable weather is a valid projection; do not force changes or narrate future events merely to populate the forecast.",
    'Use forecast="" only when the user explicitly asks to clear the outlook.',
    "Exact wrapper example:",
    buildWeatherTagExample(),
  ].join("\n");
}

export function buildStaticStateMacro(): string {
  return "Use the most recent assistant weather-state tag in chat history as the current scene reference.";
}

export function buildPromptInstruction(worldConfig?: WeatherWorldConfig): string {
  const lines = [
    "[LumiWeather HUD]",
    "Keep the visible reply natural and in-character.",
    buildTrackerMacro(),
    "Use the most recent assistant weather-state tag in chat history as the current scene reference.",
    "If a [LumiWeather Current Scene] reference is supplied after history, use it instead; it restores missing state or a manual override.",
    "If neither exists, establish the initial scene from the narrative.",
  ];
  if (worldConfig?.climateRule) {
    lines.push(`World climate rule (always respect this): ${worldConfig.climateRule}`);
  }
  if (worldConfig && worldConfig.latitude < 0) {
    lines.push(`Hemisphere note: Southern Hemisphere (latitude ${worldConfig.latitude}°); December-February is summer and June-August is winter.`);
  }
  return lines.join("\n");
}

/** Changing scene data belongs after history so it cannot invalidate the instruction prefix. */
export function buildSceneInstruction(state: WeatherState | null, options?: ScenePromptOptions): string {
  const worldConfig = options?.worldConfig ?? DEFAULT_WORLD_CONFIG;
  const lines = [
    "[LumiWeather Current Scene]",
    `Current scene: ${summarizeWeatherState(state, true, worldConfig, options?.firstStoryDate)}`,
  ];
  if (options?.includeSensoryCues && state) {
    const cues = buildSensoryCues(state, options.previousState, worldConfig);
    if (cues) lines.push(cues);
  }
  return lines.join("\n");
}

/**
 * Cache-friendly read-only scene state for sidecar tracking mode.
 * Appended after history so the entire prior prompt prefix stays cache-identical
 * and the main model never needs to emit `<weather-state>` tags.
 */
export function buildReadOnlySceneInstruction(state: WeatherState, options?: ScenePromptOptions): string {
  const worldConfig = options?.worldConfig ?? DEFAULT_WORLD_CONFIG;
  const lines = [
    "[LumiWeather Current Scene]",
    `Current scene: ${summarizeWeatherState(state, false, worldConfig, options?.firstStoryDate)}`,
  ];
  if (options?.includeSensoryCues !== false) {
    const cues = buildSensoryCues(state, options?.previousState, worldConfig);
    if (cues) lines.push(cues);
  }
  lines.push("Use this as natural environmental continuity; do not emit weather tags or meta-commentary.");
  return lines.join("\n");
}
