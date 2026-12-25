// @bun
// src/time-utils.ts
var TIME_PHASE_PALETTES = ["dawn", "day", "dusk", "night"];
var DEFAULT_LATITUDE = 45;
var DAY_MS = 86400000;
var toRadians = (degrees) => degrees * Math.PI / 180;
var toDegrees = (radians) => radians * 180 / Math.PI;
function pad2(value) {
  return String(value).padStart(2, "0");
}
function formatDate(date) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
function formatTime(date) {
  const hours24 = date.getHours();
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${pad2(date.getMinutes())} ${suffix}`;
}
function parseHourFromTimeString(timeValue) {
  const normalizedTime = timeValue.trim();
  const time12 = normalizedTime.match(/^(\d{1,2}):(\d{2})(?:\s*:\s*(\d{2}))?\s*([AP]M)$/i);
  if (time12) {
    let hours = Number.parseInt(time12[1], 10);
    if (hours < 1 || hours > 12)
      return null;
    const minutes = Number.parseInt(time12[2], 10);
    const seconds = time12[3] ? Number.parseInt(time12[3], 10) : 0;
    if (minutes > 59 || seconds > 59)
      return null;
    const meridiem = time12[4].toUpperCase();
    if (meridiem === "PM" && hours < 12)
      hours += 12;
    if (meridiem === "AM" && hours === 12)
      hours = 0;
    return hours;
  }
  const time24 = normalizedTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!time24)
    return null;
  const hours = Number.parseInt(time24[1], 10);
  const minutes = Number.parseInt(time24[2], 10);
  const seconds = time24[3] ? Number.parseInt(time24[3], 10) : 0;
  if (hours > 23 || minutes > 59 || seconds > 59)
    return null;
  return hours;
}
function parseStoryDateTime(dateValue, timeValue) {
  const dateMatch = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch)
    return null;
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
    if (hours < 1 || hours > 12 || minutes > 59 || seconds > 59)
      return null;
    const meridiem = time12[4].toUpperCase();
    if (meridiem === "PM" && hours < 12)
      hours += 12;
    if (meridiem === "AM" && hours === 12)
      hours = 0;
  } else if (time24) {
    hours = Number.parseInt(time24[1], 10);
    minutes = Number.parseInt(time24[2], 10);
    seconds = time24[3] ? Number.parseInt(time24[3], 10) : 0;
    if (hours > 23 || minutes > 59 || seconds > 59)
      return null;
  } else {
    return null;
  }
  const year = Number.parseInt(dateMatch[1], 10);
  const month = Number.parseInt(dateMatch[2], 10);
  const day = Number.parseInt(dateMatch[3], 10);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31)
    return null;
  const parsed = new Date(0);
  parsed.setUTCFullYear(year, month - 1, day);
  parsed.setUTCHours(hours, minutes, seconds, 0);
  if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day || parsed.getUTCHours() !== hours || parsed.getUTCMinutes() !== minutes || parsed.getUTCSeconds() !== seconds) {
    return null;
  }
  return parsed.getTime();
}
function isTimePhasePalette(palette) {
  return TIME_PHASE_PALETTES.includes(palette);
}
function resolveDayOfYear(timestamp) {
  if (!Number.isFinite(timestamp))
    return null;
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  if (!Number.isFinite(year))
    return null;
  const startOfYear = new Date(0);
  startOfYear.setUTCFullYear(year, 0, 1);
  const current = new Date(0);
  current.setUTCFullYear(year, date.getUTCMonth(), date.getUTCDate());
  const day = Math.round((current.getTime() - startOfYear.getTime()) / DAY_MS) + 1;
  return Number.isFinite(day) ? day : null;
}
function resolveSolarDeclination(dayOfYear) {
  const clamped = Math.min(Math.max(dayOfYear, 1), 366);
  return 23.44 * Math.sin(toRadians(360 / 365 * (clamped - 81)));
}
function resolveDayHalfAngle(latitude, declination) {
  const cosHourAngle = -Math.tan(toRadians(latitude)) * Math.tan(toRadians(declination));
  if (!Number.isFinite(cosHourAngle) || cosHourAngle >= 1 || cosHourAngle <= -1)
    return null;
  return toDegrees(Math.acos(cosHourAngle));
}
function resolvePolarState(latitude, declination) {
  const cosHourAngle = -Math.tan(toRadians(latitude)) * Math.tan(toRadians(declination));
  if (!Number.isFinite(cosHourAngle))
    return null;
  if (cosHourAngle <= -1)
    return "day";
  if (cosHourAngle >= 1)
    return "night";
  return null;
}
function resolveSeasonFromDayOfYear(dayOfYear, latitude = DEFAULT_LATITUDE) {
  let season;
  if (dayOfYear < 80 || dayOfYear >= 355)
    season = "winter";
  else if (dayOfYear < 172)
    season = "spring";
  else if (dayOfYear < 266)
    season = "summer";
  else
    season = "autumn";
  if (latitude < 0) {
    const inverted = {
      winter: "summer",
      spring: "autumn",
      summer: "winter",
      autumn: "spring"
    };
    return inverted[season];
  }
  return season;
}
function formatSolarHour(hour, polar) {
  if (hour === null || !Number.isFinite(hour)) {
    if (polar === "day")
      return "Polar day";
    if (polar === "night")
      return "Polar night";
    return "\u2014";
  }
  const totalMinutes = (Math.round(hour * 60) % 1440 + 1440) % 1440;
  const h24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${pad2(mins)} ${suffix}`;
}
function formatUtcDate(timestamp) {
  const d = new Date(timestamp);
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
function formatUtcTime(timestamp) {
  const d = new Date(timestamp);
  const hours24 = d.getUTCHours();
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${pad2(d.getUTCMinutes())} ${suffix}`;
}
function computeSkyArcPosition(progress01, peakAltitudeFactor) {
  const t = Math.min(1, Math.max(0, progress01));
  const x = 0.1 + t * 0.8;
  const arch = Math.sin(t * Math.PI);
  const zenithY = 0.44 - Math.min(0.32, Math.max(0.08, peakAltitudeFactor * 0.3));
  const y = 0.46 - arch * (0.46 - zenithY);
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4))
  };
}
function resolveSolarArc(dateValue, timeValue, latitude = DEFAULT_LATITUDE) {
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
      polar: null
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
  const maxNoonElevDeg = Math.max(8, 90 - Math.abs(clampedLat - declination));
  const peakFactor = Math.min(1, Math.max(0.2, maxNoonElevDeg / 90));
  const nightProgress = ((hourDecimal - 18) % 24 + 24) % 24 / 12;
  const moonSkyPos = computeSkyArcPosition(Math.min(1, Math.max(0, nightProgress)), 0.78);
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
      polar
    };
  }
  const halfDayFraction = (halfAngle ?? 0) / 360;
  const sunriseHour = Number(((0.5 - halfDayFraction) * 24).toFixed(2));
  const sunsetHour = Number(((0.5 + halfDayFraction) * 24).toFixed(2));
  const daySpan = Math.max(1, sunsetHour - sunriseHour);
  const sunProgress = (hourDecimal - sunriseHour) / daySpan;
  const sunSkyPos = computeSkyArcPosition(sunProgress, peakFactor);
  const twilight = Math.min(0.02 + halfDayFraction * 0.16, 0.06);
  const dawnStart = 0.5 - halfDayFraction - twilight;
  const sunriseEnd = 0.5 - halfDayFraction + twilight;
  const sunsetStart = 0.5 + halfDayFraction - twilight;
  const duskEnd = 0.5 + halfDayFraction + twilight;
  let phase;
  if (hourFraction < dawnStart || hourFraction >= duskEnd)
    phase = "night";
  else if (hourFraction < sunriseEnd)
    phase = "dawn";
  else if (hourFraction < sunsetStart)
    phase = "day";
  else
    phase = "dusk";
  return {
    phase,
    sunAltitude,
    season,
    sunriseHour,
    sunsetHour,
    sunSkyPos,
    moonSkyPos,
    polar
  };
}
function phaseFromHour(hour) {
  if (hour === null)
    return "day";
  if (hour < 6)
    return "night";
  if (hour < 10)
    return "dawn";
  if (hour < 18)
    return "day";
  if (hour < 21)
    return "dusk";
  return "night";
}
function phaseToPalette(phase) {
  return phase;
}
function derivePalette(condition, dateValue, timeValue) {
  if (condition === "storm")
    return "storm";
  if (condition === "fog")
    return "mist";
  if (condition === "snow")
    return "snow";
  const hour = parseHourFromTimeString(timeValue);
  if (parseStoryDateTime(dateValue, timeValue) === null && hour === null) {
    return condition === "cloudy" || condition === "rain" ? "dusk" : "day";
  }
  return phaseToPalette(phaseFromHour(hour));
}
function seasonFromStoryDate(dateValue, timeValue, latitude = DEFAULT_LATITUDE) {
  const timestamp = parseStoryDateTime(dateValue, timeValue);
  if (timestamp === null)
    return null;
  const dayOfYear = resolveDayOfYear(timestamp);
  return dayOfYear === null ? null : resolveSeasonFromDayOfYear(dayOfYear, latitude);
}
var SYNODIC_MONTH_DAYS = 29.530588853;
var SYNODIC_MONTH_MS = SYNODIC_MONTH_DAYS * DAY_MS;
var NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
var LUNAR_PHASE_LABELS = {
  "new": "New moon",
  "waxing-crescent": "Waxing crescent",
  "first-quarter": "First quarter",
  "waxing-gibbous": "Waxing gibbous",
  "full": "Full moon",
  "waning-gibbous": "Waning gibbous",
  "last-quarter": "Last quarter",
  "waning-crescent": "Waning crescent"
};
function lunarPhaseFromFraction(cycleFraction) {
  const normalized = (cycleFraction % 1 + 1) % 1;
  if (normalized < 0.0625 || normalized >= 0.9375)
    return "new";
  if (normalized < 0.1875)
    return "waxing-crescent";
  if (normalized < 0.3125)
    return "first-quarter";
  if (normalized < 0.4375)
    return "waxing-gibbous";
  if (normalized < 0.5625)
    return "full";
  if (normalized < 0.6875)
    return "waning-gibbous";
  if (normalized < 0.8125)
    return "last-quarter";
  return "waning-crescent";
}
var PHASE_DEFAULT_HOURS = {
  dawn: 6.25,
  day: 13,
  dusk: 19.25,
  night: 22.5
};
function resolveDiurnalState(palette, dateValue, timeValue, latitude = DEFAULT_LATITUDE) {
  const arc = resolveSolarArc(dateValue, timeValue, latitude);
  const parsedTs = parseStoryDateTime(dateValue, timeValue);
  let hourDecimal;
  if (parsedTs !== null) {
    const d = new Date(parsedTs);
    hourDecimal = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  } else {
    const coarseHour = parseHourFromTimeString(timeValue);
    hourDecimal = coarseHour !== null ? coarseHour + 0.25 : PHASE_DEFAULT_HOURS[isTimePhasePalette(palette) ? palette : "day"];
  }
  let phase;
  if (isTimePhasePalette(palette)) {
    phase = palette;
  } else if (palette === "golden-hour") {
    phase = hourDecimal < 12 ? "dawn" : "dusk";
  } else if (palette === "twilight") {
    phase = hourDecimal < 12 ? "dawn" : "dusk";
  } else if (parsedTs !== null) {
    phase = arc.phase;
  } else {
    phase = phaseFromHour(parseHourFromTimeString(timeValue));
  }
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
    const smooth = (edge0, edge1, x) => {
      const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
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
  const isLateNight = hourDecimal >= 0 && hourDecimal < 5 && phase === "night";
  return {
    phase,
    daylight,
    twilight,
    night,
    hour: Number(hourDecimal.toFixed(2)),
    isLateNight
  };
}
function resolveLunarPhase(dateValue, timeValue = "12:00 PM", cycleDays = SYNODIC_MONTH_DAYS, phaseOffsetDays = 0) {
  const safeCycleDays = Number.isFinite(cycleDays) && cycleDays >= 2 ? cycleDays : SYNODIC_MONTH_DAYS;
  const safeCycleMs = safeCycleDays * DAY_MS;
  const timestamp = parseStoryDateTime(dateValue, timeValue) ?? parseStoryDateTime(dateValue, "12:00 PM");
  if (timestamp === null) {
    return {
      phase: "full",
      label: LUNAR_PHASE_LABELS.full,
      ageDays: Number((safeCycleDays / 2).toFixed(2)),
      cycleFraction: 0.5,
      illumination: 1
    };
  }
  const elapsedMs = timestamp - NEW_MOON_EPOCH_MS + phaseOffsetDays * DAY_MS;
  const cycleFraction = (elapsedMs / safeCycleMs % 1 + 1) % 1;
  const ageDays = Number((cycleFraction * safeCycleDays).toFixed(2));
  const illumination = Number(((1 - Math.cos(2 * Math.PI * cycleFraction)) / 2).toFixed(3));
  const phase = lunarPhaseFromFraction(cycleFraction);
  return {
    phase,
    label: LUNAR_PHASE_LABELS[phase],
    ageDays,
    cycleFraction: Number(cycleFraction.toFixed(4)),
    illumination
  };
}

// src/shared.ts
var WEATHER_STATE_VAR = "weather_state_json";
var WEATHER_MANUAL_STATE_VAR = "weather_manual_state_json";
var WEATHER_WORLD_CONFIG_VAR = "lumi_weather_world_v1";
var WEATHER_LOCATION_MEMORY_VAR = "lumi_weather_location_memory_v1";
var WEATHER_CUSTOM_TRACK_VAR = "lumi_weather_custom_track_v1";
var WEATHER_CUSTOM_TRACKS_VAR = "lumi_weather_custom_tracks_v2";
var MAX_STACKED_PHENOMENA = 3;
var CUSTOM_TRACK_SLOT_COUNT = 3;
var WEATHER_CONDITIONS = ["clear", "cloudy", "rain", "storm", "snow", "fog"];
var WEATHER_LAYERS = ["back", "front", "both"];
var WEATHER_PERFORMANCE_PRESETS = ["high", "balanced", "performance", "eco"];
var WEATHER_PALETTES = [
  "dawn",
  "day",
  "dusk",
  "night",
  "storm",
  "mist",
  "snow",
  "festival",
  "neon",
  "golden-hour",
  "twilight",
  "ethereal",
  "noir"
];
var WEATHER_EXPOSURES = [
  "outdoor",
  "sheltered",
  "indoor",
  "underground",
  "underwater",
  "vehicle",
  "space",
  "canopy"
];
var WEATHER_PHENOMENA = [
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
  "fireworks",
  "sky-lanterns",
  "festival-lights",
  "neon-haze",
  "confetti",
  "god-rays",
  "pollen",
  "diamond-dust",
  "leaf-canopy",
  "monsoon",
  "wildfire-haze",
  "whirlwind",
  "will-o-wisps",
  "arcane-aether",
  "spores",
  "cosmic-nebula",
  "acid-rain"
];
var WEATHER_CALENDAR_MODES = [
  "gregorian",
  "day-counter",
  "fantasy",
  "stardate"
];
var SIDECAR_TRIGGER_MODES = [
  "every-turn",
  "smart",
  "every-n-turns",
  "manual-only"
];
var WEATHER_WIND_DIRECTIONS = [
  "none",
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest"
];
var REDUCED_MOTION_VALUES = ["system", "always", "never"];
var TEMPERATURE_UNITS = ["fahrenheit", "celsius"];
var WEATHER_SEASONS = ["spring", "summer", "autumn", "winter"];
var WEATHER_CLOCK_MODES = ["auto", "live", "story"];
var WEATHER_TRACKING_MODES = ["sidecar", "tags"];
var SOUNDSCAPE_BIOME_OVERRIDES = [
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
  "festival",
  "entertainment",
  "market",
  "tavern",
  "cathedral",
  "swamp",
  "industrial",
  "starship"
];
var SOUNDSCAPE_HEARTH_MODES = ["auto", "on", "off"];
var SOUNDSCAPE_MIX_PRESETS = ["balanced", "asmr", "cinematic", "study"];
var DEFAULT_PREFS = {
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
  interactiveFxEnabled: true,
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
  microEventsEnabled: true,
  worldChimesEnabled: true,
  soundVolume: 0.45,
  rainVolume: 1,
  windVolume: 1,
  thunderVolume: 1,
  ambienceVolume: 1
};
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function isRecord(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function normalizeText(value, fallback, maxLength) {
  if (typeof value !== "string")
    return fallback;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed ? trimmed.slice(0, maxLength) : fallback;
}
function normalizeTextWithTruncation(value, fallback, maxLength) {
  if (typeof value !== "string")
    return { text: fallback, truncated: false };
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed)
    return { text: fallback, truncated: false };
  const truncated = trimmed.length > maxLength;
  return { text: trimmed.slice(0, truncated ? maxLength - 1 : maxLength), truncated };
}
var SUMMARY_MAX_LENGTH = 96;
var CONDITION_ALIASES = {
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
  hazy: "fog"
};
function normalizeCondition(value, fallback) {
  if (typeof value !== "string")
    return fallback;
  return CONDITION_ALIASES[value.trim().toLowerCase()] ?? fallback;
}
function normalizePalette(value, fallback) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return WEATHER_PALETTES.includes(normalized) ? normalized : fallback;
}
function normalizeWindDirection(value, fallback) {
  if (typeof value !== "string")
    return fallback;
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, "");
  const aliases = {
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
    northwest: "northwest"
  };
  return aliases[normalized] ?? fallback;
}
function normalizeReducedMotion(value, fallback) {
  return typeof value === "string" && REDUCED_MOTION_VALUES.includes(value) ? value : fallback;
}
function normalizeTemperatureUnit(value, fallback) {
  return typeof value === "string" && TEMPERATURE_UNITS.includes(value) ? value : fallback;
}
function normalizeSource(value, fallback) {
  return value === "manual" || value === "story" ? value : fallback;
}
function normalizeSeason(value) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return WEATHER_SEASONS.includes(normalized) ? normalized : null;
}
function normalizeClockMode(value, fallback) {
  return typeof value === "string" && WEATHER_CLOCK_MODES.includes(value) ? value : fallback;
}
function normalizeTrackingMode(value, fallback) {
  return typeof value === "string" && WEATHER_TRACKING_MODES.includes(value) ? value : fallback;
}
function normalizeSidecarTriggerMode(value, fallback) {
  return typeof value === "string" && SIDECAR_TRIGGER_MODES.includes(value) ? value : fallback;
}
function normalizeBiomeOverride(value, fallback) {
  return typeof value === "string" && SOUNDSCAPE_BIOME_OVERRIDES.includes(value) ? value : fallback;
}
function normalizeHearthMode(value, fallback) {
  return typeof value === "string" && SOUNDSCAPE_HEARTH_MODES.includes(value) ? value : fallback;
}
function normalizeMixPreset(value, fallback) {
  return typeof value === "string" && SOUNDSCAPE_MIX_PRESETS.includes(value) ? value : fallback;
}
function normalizeCustomAmbientTrackConfig(input) {
  if (!isRecord(input))
    return null;
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ").slice(0, 96) : "";
  if (!name)
    return null;
  const routing = input.routing === "exterior" ? "exterior" : "room";
  const volume = clamp(parseNumeric(input.volume) ?? 0.65, 0, 1);
  const enabled = typeof input.enabled === "boolean" ? input.enabled : true;
  const sizeBytes = Math.max(0, Math.round(parseNumeric(input.sizeBytes) ?? 0));
  const rawSlot = parseNumeric(input.slot);
  const slot = rawSlot === 1 ? 1 : rawSlot === 2 ? 2 : 0;
  return { slot, name, enabled, volume, routing, sizeBytes };
}
function normalizeCustomAmbientTracks(input) {
  const slots = [null, null, null];
  if (Array.isArray(input)) {
    for (let i = 0;i < input.length && i < CUSTOM_TRACK_SLOT_COUNT; i += 1) {
      const normalized = normalizeCustomAmbientTrackConfig(input[i]);
      if (normalized) {
        const slotIdx = normalized.slot ?? i;
        slots[slotIdx] = { ...normalized, slot: slotIdx };
      }
    }
    return slots;
  }
  const single = normalizeCustomAmbientTrackConfig(input);
  if (single) {
    slots[single.slot ?? 0] = single;
  }
  return slots;
}
var BIOME_ALIASES = {
  auto: "auto",
  none: "none",
  coastal: "coastal",
  coast: "coastal",
  beach: "coastal",
  harbor: "coastal",
  forest: "forest",
  woods: "forest",
  woodland: "forest",
  jungle: "forest",
  water: "water",
  river: "water",
  lake: "water",
  brook: "water",
  stream: "water",
  urban: "urban",
  city: "urban",
  downtown: "urban",
  "cozy-interior": "cozy-interior",
  "cozy interior": "cozy-interior",
  study: "cozy-interior",
  library: "cozy-interior",
  manor: "cozy-interior",
  alpine: "alpine",
  mountain: "alpine",
  summit: "alpine",
  desert: "desert",
  dunes: "desert",
  canyon: "desert",
  nautical: "nautical",
  ship: "nautical",
  deck: "nautical",
  sea: "nautical",
  festival: "festival",
  matsuri: "festival",
  carnival: "festival",
  fair: "festival",
  fairground: "festival",
  parade: "festival",
  lantern: "festival",
  "lantern festival": "festival",
  entertainment: "entertainment",
  nightlife: "entertainment",
  "entertainment district": "entertainment",
  "neon district": "entertainment",
  club: "entertainment",
  arcade: "entertainment",
  boardwalk: "entertainment",
  "red light": "entertainment",
  market: "market",
  bazaar: "market",
  plaza: "market",
  "night market": "market",
  marketplace: "market",
  tavern: "tavern",
  pub: "tavern",
  inn: "tavern",
  cafe: "tavern",
  coffeehouse: "tavern",
  bar: "tavern",
  lounge: "tavern",
  cathedral: "cathedral",
  church: "cathedral",
  temple: "cathedral",
  shrine: "cathedral",
  ruins: "cathedral",
  abbey: "cathedral",
  monastery: "cathedral",
  swamp: "swamp",
  marsh: "swamp",
  bog: "swamp",
  bayou: "swamp",
  wetlands: "swamp",
  industrial: "industrial",
  factory: "industrial",
  cyberpunk: "industrial",
  foundry: "industrial",
  warehouse: "industrial",
  starship: "starship",
  spaceship: "starship",
  orbital: "starship",
  station: "starship",
  "space station": "starship",
  bridge: "starship",
  cockpit: "starship"
};
function normalizeSceneBiome(value, fallback = "auto") {
  if (typeof value !== "string")
    return fallback;
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  const dashed = normalized.replace(/\s+/g, "-");
  if (SOUNDSCAPE_BIOME_OVERRIDES.includes(dashed)) {
    return dashed;
  }
  return BIOME_ALIASES[normalized] ?? fallback;
}
var EXPOSURE_ALIASES = {
  outdoor: "outdoor",
  outdoors: "outdoor",
  outside: "outdoor",
  exterior: "outdoor",
  open: "outdoor",
  exposed: "outdoor",
  "open air": "outdoor",
  sheltered: "sheltered",
  porch: "sheltered",
  awning: "sheltered",
  covered: "sheltered",
  veranda: "sheltered",
  balcony: "sheltered",
  gazebo: "sheltered",
  eaves: "sheltered",
  overhang: "sheltered",
  canopy: "canopy",
  "forest canopy": "canopy",
  "tree canopy": "canopy",
  treetops: "canopy",
  pergola: "canopy",
  arbor: "canopy",
  glade: "canopy",
  "under trees": "canopy",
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
  space: "space",
  starship: "space",
  spaceship: "space",
  orbital: "space",
  orbit: "space",
  "space station": "space",
  "zero g": "space",
  "zero-g": "space",
  cosmos: "space",
  void: "space"
};
function normalizeExposure(value, fallback = "outdoor") {
  if (typeof value !== "string")
    return fallback;
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  return EXPOSURE_ALIASES[normalized] ?? fallback;
}
var PHENOMENON_ALIASES = {
  none: "none",
  normal: "none",
  off: "none",
  clear: "none",
  aurora: "aurora",
  "aurora borealis": "aurora",
  "northern lights": "aurora",
  "polar lights": "aurora",
  "southern lights": "aurora",
  aether: "arcane-aether",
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
  wisps: "will-o-wisps",
  spores: "spores",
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
  fireworks: "fireworks",
  firework: "fireworks",
  pyrotechnics: "fireworks",
  hanabi: "fireworks",
  "sky lanterns": "sky-lanterns",
  "sky-lanterns": "sky-lanterns",
  lanterns: "sky-lanterns",
  "paper lanterns": "sky-lanterns",
  "floating lanterns": "sky-lanterns",
  "festival lights": "festival-lights",
  "festival-lights": "festival-lights",
  "string lights": "festival-lights",
  "lantern garlands": "festival-lights",
  bokeh: "festival-lights",
  festive: "festival-lights",
  "neon haze": "neon-haze",
  "neon-haze": "neon-haze",
  neon: "neon-haze",
  "neon glow": "neon-haze",
  spotlights: "neon-haze",
  nightlife: "neon-haze",
  confetti: "confetti",
  streamers: "confetti",
  parade: "confetti",
  "god rays": "god-rays",
  "god-rays": "god-rays",
  sunbeams: "god-rays",
  moonbeams: "god-rays",
  "crepuscular rays": "god-rays",
  pollen: "pollen",
  dandelion: "pollen",
  "dandelion seeds": "pollen",
  "dandelion drift": "pollen",
  "diamond dust": "diamond-dust",
  "diamond-dust": "diamond-dust",
  "ice crystals": "diamond-dust",
  glint: "diamond-dust",
  "leaf canopy": "leaf-canopy",
  "leaf-canopy": "leaf-canopy",
  komorebi: "leaf-canopy",
  "dappled light": "leaf-canopy",
  monsoon: "monsoon",
  squall: "monsoon",
  downpour: "monsoon",
  "wildfire haze": "wildfire-haze",
  "wildfire-haze": "wildfire-haze",
  "wildfire smoke": "wildfire-haze",
  smoke: "wildfire-haze",
  smog: "wildfire-haze",
  whirlwind: "whirlwind",
  vortex: "whirlwind",
  "debris swirl": "whirlwind",
  dustdevil: "whirlwind",
  "will o wisps": "will-o-wisps",
  "will-o-wisps": "will-o-wisps",
  "will o the wisps": "will-o-wisps",
  "ghost lights": "will-o-wisps",
  "arcane aether": "arcane-aether",
  "arcane-aether": "arcane-aether",
  arcane: "arcane-aether",
  mana: "arcane-aether",
  "mana drift": "arcane-aether",
  runes: "arcane-aether",
  "bioluminescent spores": "spores",
  "fungal spores": "spores",
  "cosmic nebula": "cosmic-nebula",
  "cosmic-nebula": "cosmic-nebula",
  nebula: "cosmic-nebula",
  "cosmic rift": "cosmic-nebula",
  starfield: "cosmic-nebula",
  "acid rain": "acid-rain",
  "acid-rain": "acid-rain",
  "acid drizzle": "acid-rain",
  "neon rain": "acid-rain",
  "hologram rain": "acid-rain"
};
function normalizePhenomenon(value, fallback = "none") {
  if (typeof value !== "string")
    return fallback;
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  const dashed = normalized.replace(/\s+/g, "-");
  if (WEATHER_PHENOMENA.includes(dashed)) {
    return dashed;
  }
  return PHENOMENON_ALIASES[normalized] ?? fallback;
}
function normalizePhenomena(value, fallback = []) {
  if (value === undefined || value === null)
    return fallback.filter((p) => p !== "none").slice(0, MAX_STACKED_PHENOMENA);
  const tokens = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string") {
        tokens.push(...item.split(/[,|;]+/));
      }
    }
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed)
      return [];
    tokens.push(...trimmed.split(/[,|;]+/));
  } else {
    return fallback.filter((p) => p !== "none").slice(0, MAX_STACKED_PHENOMENA);
  }
  const out = [];
  let sawExplicitNone = false;
  for (const rawToken of tokens) {
    const token = rawToken.trim();
    if (!token)
      continue;
    const low = token.toLowerCase();
    if (low === "none" || low === "off" || low === "clear" || low === "normal") {
      sawExplicitNone = true;
      continue;
    }
    const resolved = normalizePhenomenon(token, "none");
    if (resolved !== "none" && !out.includes(resolved)) {
      out.push(resolved);
      if (out.length >= MAX_STACKED_PHENOMENA)
        break;
    }
  }
  if (out.length === 0 && !sawExplicitNone && tokens.length > 0) {
    return fallback.filter((p) => p !== "none").slice(0, MAX_STACKED_PHENOMENA);
  }
  return out;
}
function getActivePhenomena(state) {
  if (!state)
    return [];
  if (Array.isArray(state.phenomena) && state.phenomena.length > 0) {
    const out = [];
    for (const item of state.phenomena) {
      if (item && item !== "none" && !out.includes(item)) {
        out.push(item);
        if (out.length >= MAX_STACKED_PHENOMENA)
          break;
      }
    }
    if (out.length > 0)
      return out;
  }
  if (state.phenomenon && state.phenomenon !== "none") {
    return [state.phenomenon];
  }
  return [];
}
function parseNumeric(value) {
  if (typeof value === "number" && Number.isFinite(value))
    return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed))
      return parsed;
  }
  return null;
}
function makeDefaultWeatherState(now = Date.now()) {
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
    phenomena: [],
    biome: "auto",
    forecast: [],
    updatedAt: now,
    source: "story"
  };
}
function normalizeWeatherState(input, previous, latitude) {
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
  const fallbackPhenomena = getActivePhenomena(fallback);
  const rawPhenomenaInput = source.phenomena !== undefined ? source.phenomena : source.phenomenon !== undefined ? source.phenomenon : source.anomaly;
  const phenomena = rawPhenomenaInput !== undefined ? normalizePhenomena(rawPhenomenaInput, fallbackPhenomena) : fallbackPhenomena;
  const primaryPhenomenon = phenomena[0] ?? "none";
  const biomeValue = source.biome ?? source.venue ?? source.district;
  const biome = biomeValue !== undefined ? normalizeSceneBiome(biomeValue, fallback.biome ?? "auto") : fallback.biome ?? "auto";
  const forecastValue = source.forecast ?? source.forecast_days ?? source.forecastDays ?? source.forecastdays;
  const forecast = forecastValue === undefined ? fallback.forecast : normalizeForecast(forecastValue);
  const derivedSeason = seasonFromStoryDate(date, time, latitude);
  const seasonOverride = normalizeSeason(source.seasonOverride === undefined ? source.season : source.seasonOverride);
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
    phenomenon: primaryPhenomenon,
    phenomena,
    biome,
    forecast,
    updatedAt,
    source: normalizeSource(source.source, fallback.source)
  };
}
function normalizeWeatherTag(attrs, previous) {
  const normalizedAttrs = Object.fromEntries(Object.entries(attrs).map(([name, value]) => [name.toLowerCase(), value]));
  return normalizeWeatherState({ ...normalizedAttrs, updatedAt: Date.now(), source: "story" }, previous);
}
function normalizeStoredWeatherState(input) {
  const state = normalizeWeatherState(input);
  if (isRecord(input) && input.seasonOverride === undefined) {
    const derived = seasonFromStoryDate(state.date, state.time);
    state.seasonOverride = state.season === derived ? null : state.season;
  }
  return state;
}
function applyWeatherStatePatch(previous, patch, source, now = Date.now()) {
  const merged = { ...previous, ...patch, updatedAt: now, source };
  if (patch.phenomenon !== undefined && patch.phenomena === undefined) {
    merged.phenomena = patch.phenomenon === "none" ? [] : [patch.phenomenon];
  } else if (patch.phenomena !== undefined && patch.phenomenon === undefined) {
    const cleanList = normalizePhenomena(patch.phenomena, []);
    merged.phenomena = cleanList;
    merged.phenomenon = cleanList[0] ?? "none";
  }
  if (patch.seasonOverride === undefined && patch.season !== undefined) {
    merged.seasonOverride = patch.season;
  }
  return normalizeWeatherState(merged, previous);
}
function applyManualWeatherState(previous, patch, now = Date.now()) {
  return applyWeatherStatePatch(previous, patch, "manual", now);
}
function applyStoryWeatherState(previous, patch, now = Date.now()) {
  return applyWeatherStatePatch(previous, patch, "story", now);
}
function formatTemperatureForUnit(value, unit) {
  const trimmed = value.trim();
  const match = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*\u00b0?\s*(F(?:ahrenheit)?|C(?:elsius)?)$/i);
  if (!match)
    return trimmed;
  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount))
    return trimmed;
  const sourceUnit = match[2][0].toUpperCase() === "C" ? "celsius" : "fahrenheit";
  if (sourceUnit === unit) {
    return `${Math.round(amount)}${unit === "celsius" ? "C" : "F"}`;
  }
  const converted = unit === "celsius" ? (amount - 32) * (5 / 9) : amount * (9 / 5) + 32;
  return `${Math.round(converted)}${unit === "celsius" ? "C" : "F"}`;
}
function normalizePrefs(input) {
  const source = isRecord(input) ? input : {};
  const position = isRecord(source.widgetPosition) ? {
    x: clamp(parseNumeric(source.widgetPosition.x) ?? 24, 0, 5000),
    y: clamp(parseNumeric(source.widgetPosition.y) ?? 96, 0, 5000)
  } : null;
  const layerMode = typeof source.layerMode === "string" && WEATHER_LAYERS.includes(source.layerMode) ? source.layerMode : DEFAULT_PREFS.layerMode;
  const performancePreset = typeof source.performancePreset === "string" && WEATHER_PERFORMANCE_PRESETS.includes(source.performancePreset) ? source.performancePreset : DEFAULT_PREFS.performancePreset ?? "balanced";
  const rawFpsCap = source.fpsCap === "auto" ? "auto" : parseNumeric(source.fpsCap);
  const fpsCap = rawFpsCap === "auto" || rawFpsCap === 60 || rawFpsCap === 30 || rawFpsCap === 20 || rawFpsCap === 15 ? rawFpsCap : DEFAULT_PREFS.fpsCap ?? "auto";
  return {
    effectsEnabled: typeof source.effectsEnabled === "boolean" ? source.effectsEnabled : DEFAULT_PREFS.effectsEnabled,
    lightningFlashEnabled: typeof source.lightningFlashEnabled === "boolean" ? source.lightningFlashEnabled : DEFAULT_PREFS.lightningFlashEnabled,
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
    transitionsEnabled: typeof source.transitionsEnabled === "boolean" ? source.transitionsEnabled : DEFAULT_PREFS.transitionsEnabled,
    trackingMode: normalizeTrackingMode(source.trackingMode, DEFAULT_PREFS.trackingMode ?? "sidecar"),
    sidecarConnectionId: typeof source.sidecarConnectionId === "string" && source.sidecarConnectionId.trim() ? source.sidecarConnectionId.trim() : null,
    sidecarModel: typeof source.sidecarModel === "string" && source.sidecarModel.trim() ? source.sidecarModel.trim() : null,
    sidecarTriggerMode: normalizeSidecarTriggerMode(source.sidecarTriggerMode, DEFAULT_PREFS.sidecarTriggerMode ?? "every-turn"),
    sidecarIntervalTurns: Math.round(clamp(parseNumeric(source.sidecarIntervalTurns) ?? (DEFAULT_PREFS.sidecarIntervalTurns ?? 2), 2, 10)),
    includeSensoryCues: typeof source.includeSensoryCues === "boolean" ? source.includeSensoryCues : Boolean(DEFAULT_PREFS.includeSensoryCues ?? true),
    indoorWarmthEnabled: typeof source.indoorWarmthEnabled === "boolean" ? source.indoorWarmthEnabled : Boolean(DEFAULT_PREFS.indoorWarmthEnabled ?? true),
    parallaxEnabled: typeof source.parallaxEnabled === "boolean" ? source.parallaxEnabled : Boolean(DEFAULT_PREFS.parallaxEnabled ?? true),
    interactiveFxEnabled: typeof source.interactiveFxEnabled === "boolean" ? source.interactiveFxEnabled : Boolean(DEFAULT_PREFS.interactiveFxEnabled ?? true),
    soundEnabled: typeof source.soundEnabled === "boolean" ? source.soundEnabled : Boolean(DEFAULT_PREFS.soundEnabled),
    soundWarmthEnabled: typeof source.soundWarmthEnabled === "boolean" ? source.soundWarmthEnabled : Boolean(DEFAULT_PREFS.soundWarmthEnabled ?? true),
    soundBiomeOverride: normalizeBiomeOverride(source.soundBiomeOverride, DEFAULT_PREFS.soundBiomeOverride ?? "auto"),
    soundHearthMode: normalizeHearthMode(source.soundHearthMode, DEFAULT_PREFS.soundHearthMode ?? "auto"),
    soundMixPreset: normalizeMixPreset(source.soundMixPreset, DEFAULT_PREFS.soundMixPreset ?? "balanced"),
    soundDuckOnTts: typeof source.soundDuckOnTts === "boolean" ? source.soundDuckOnTts : Boolean(DEFAULT_PREFS.soundDuckOnTts ?? true),
    soundPlayInBackground: typeof source.soundPlayInBackground === "boolean" ? source.soundPlayInBackground : Boolean(DEFAULT_PREFS.soundPlayInBackground ?? false),
    waterEnabled: typeof source.waterEnabled === "boolean" ? source.waterEnabled : Boolean(DEFAULT_PREFS.waterEnabled ?? true),
    wildlifeEnabled: typeof source.wildlifeEnabled === "boolean" ? source.wildlifeEnabled : Boolean(DEFAULT_PREFS.wildlifeEnabled ?? true),
    airBedEnabled: typeof source.airBedEnabled === "boolean" ? source.airBedEnabled : Boolean(DEFAULT_PREFS.airBedEnabled ?? true),
    phenomenaAudioEnabled: typeof source.phenomenaAudioEnabled === "boolean" ? source.phenomenaAudioEnabled : Boolean(DEFAULT_PREFS.phenomenaAudioEnabled ?? true),
    microEventsEnabled: typeof source.microEventsEnabled === "boolean" ? source.microEventsEnabled : Boolean(DEFAULT_PREFS.microEventsEnabled ?? true),
    worldChimesEnabled: typeof source.worldChimesEnabled === "boolean" ? source.worldChimesEnabled : Boolean(DEFAULT_PREFS.worldChimesEnabled ?? true),
    soundVolume: clamp(parseNumeric(source.soundVolume) ?? (DEFAULT_PREFS.soundVolume ?? 0.45), 0, 1),
    rainVolume: clamp(parseNumeric(source.rainVolume) ?? (DEFAULT_PREFS.rainVolume ?? 1), 0, 1),
    windVolume: clamp(parseNumeric(source.windVolume) ?? (DEFAULT_PREFS.windVolume ?? 1), 0, 1),
    thunderVolume: clamp(parseNumeric(source.thunderVolume) ?? (DEFAULT_PREFS.thunderVolume ?? 1), 0, 1),
    ambienceVolume: clamp(parseNumeric(source.ambienceVolume) ?? (DEFAULT_PREFS.ambienceVolume ?? 1), 0, 1)
  };
}

// src/forecast-utils.ts
var MAX_FORECAST_DAYS = 5;
var MAX_FORECAST_SUMMARY_LENGTH = 48;
var CONDITION_ALIASES2 = {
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
  thunder: "storm",
  snow: "snow",
  snowy: "snow",
  flurries: "snow",
  fog: "fog",
  mist: "fog",
  hazy: "fog"
};
function isRealCalendarDate(value) {
  return value === value.trim() && parseStoryDateTime(value, "00:00") !== null;
}
function normalizeConditionToken(token) {
  const normalized = token.trim().toLowerCase().replace(/\s+/g, " ");
  return CONDITION_ALIASES2[normalized] ?? null;
}
function normalizeTemperatureToken(token) {
  const match = token.trim().match(/^(-?\d+(?:\.\d+)?)\s*\u00b0?\s*(F(?:ahrenheit)?|C(?:elsius)?)$/i);
  if (!match)
    return "";
  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount))
    return "";
  return `${Math.round(amount)}${match[2][0].toUpperCase() === "C" ? "C" : "F"}`;
}
function truncateForecastSummary(value) {
  const collapsed = value.trim().replace(/\s+/g, " ");
  if (collapsed.length <= MAX_FORECAST_SUMMARY_LENGTH)
    return collapsed;
  return `${collapsed.slice(0, MAX_FORECAST_SUMMARY_LENGTH - 1).trimEnd()}\u2026`;
}
function splitForecastEntries(raw) {
  return raw.split(/[|\n;]+/).map((entry) => entry.trim()).filter(Boolean);
}
function parseForecastEntry(raw) {
  const trimmed = raw.trim();
  if (!trimmed)
    return null;
  const separatorIndex = trimmed.indexOf(":");
  if (separatorIndex === -1) {
    if (!isRealCalendarDate(trimmed))
      return null;
    return { date: trimmed, condition: "clear", summary: "", temperature: "" };
  }
  const date = trimmed.slice(0, separatorIndex).trim();
  if (!isRealCalendarDate(date))
    return null;
  let condition = null;
  let temperature = "";
  let temperatureOmitted = false;
  const summaryParts = [];
  for (const part of trimmed.slice(separatorIndex + 1).split(",")) {
    const token = part.trim();
    if (!token) {
      if (condition !== null)
        temperatureOmitted = true;
      continue;
    }
    if (summaryParts.length > 0) {
      summaryParts.push(token);
      continue;
    }
    const candidateCondition = normalizeConditionToken(token);
    if (candidateCondition !== null && condition === null) {
      condition = candidateCondition;
      continue;
    }
    const candidateTemperature = normalizeTemperatureToken(token);
    if (candidateTemperature && !temperature && !temperatureOmitted) {
      temperature = candidateTemperature;
      continue;
    }
    summaryParts.push(token);
  }
  return {
    date,
    condition: condition ?? "clear",
    summary: truncateForecastSummary(summaryParts.join(", ")),
    temperature
  };
}
function normalizeForecast(input, maxDays = MAX_FORECAST_DAYS) {
  const entries = [];
  const addInput = (candidate) => {
    if (typeof candidate === "string") {
      for (const raw of splitForecastEntries(candidate)) {
        const entry = parseForecastEntry(raw);
        if (entry)
          entries.push(entry);
      }
    } else if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      const entry = normalizeForecastObject(candidate);
      if (entry)
        entries.push(entry);
    }
  };
  if (Array.isArray(input))
    input.forEach(addInput);
  else
    addInput(input);
  const byDate = new Map;
  for (const entry of entries)
    byDate.set(entry.date, entry);
  const limit = Math.max(0, Math.round(clamp(maxDays, 0, MAX_FORECAST_DAYS)));
  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date)).slice(0, limit);
}
function normalizeForecastObject(candidate) {
  const read = (key) => typeof candidate[key] === "string" ? candidate[key].trim() : "";
  const date = read("date");
  if (!isRealCalendarDate(date))
    return null;
  return {
    date,
    condition: normalizeConditionToken(read("condition")) ?? "clear",
    temperature: normalizeTemperatureToken(read("temperature")),
    summary: truncateForecastSummary(read("summary"))
  };
}
function formatForecastEntry(entry) {
  const keepEmptyTemperature = !entry.temperature && !!normalizeTemperatureToken(entry.summary.split(",")[0]);
  const details = keepEmptyTemperature ? `${entry.condition}, , ${entry.summary}` : [entry.condition, entry.temperature, entry.summary].filter(Boolean).join(", ");
  return details ? `${entry.date}: ${details}` : entry.date;
}
function serializeForecast(entries) {
  return entries.map(formatForecastEntry).join(" | ");
}

// src/tag-utils.ts
function buildWeatherTagRegex(flags = "ig") {
  return new RegExp(String.raw`<weather-state\b[^>]*?(?:\/>|>[\s\S]*?<\/weather-state>)`, flags);
}
function stripWeatherStateTags(content) {
  return content.replace(buildWeatherTagRegex(), "").replace(/\n{3,}/g, `

`).trim();
}
function parseTagAttributes(raw) {
  const attrs = {};
  const attributePattern = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;
  while ((match = attributePattern.exec(raw)) !== null) {
    attrs[match[1]] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attrs;
}
function extractLastWeatherTag(content) {
  let lastMatch = null;
  for (const match of content.matchAll(buildWeatherTagRegex())) {
    const fullMatch = match[0] ?? "";
    const openingTag = fullMatch.match(/^<weather-state\b([^>]*)/i);
    lastMatch = {
      fullMatch,
      attrs: parseTagAttributes(openingTag?.[1] ?? "")
    };
  }
  return lastMatch;
}

// src/story-history.ts
var MESSAGE_WEATHER_METADATA_KEY = "lumi_weather";
var MILLISECOND_THRESHOLD = 1000000000000;
function normalizeMessageTimestamp(value) {
  const numeric = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(numeric) || numeric <= 0)
    return null;
  const milliseconds = numeric >= MILLISECOND_THRESHOLD ? numeric : numeric * 1000;
  return Number.isFinite(milliseconds) ? milliseconds : null;
}
function resolveMessageTimestamp(message) {
  const swipeId = typeof message.swipe_id === "number" && Number.isFinite(message.swipe_id) ? message.swipe_id : null;
  if (swipeId !== null && Array.isArray(message.swipe_dates)) {
    const swipeTimestamp = normalizeMessageTimestamp(message.swipe_dates[swipeId]);
    if (swipeTimestamp !== null)
      return swipeTimestamp;
  }
  return normalizeMessageTimestamp(message.send_date);
}
function readRawWeatherMetadata(message) {
  const fromMetadata = message.metadata?.[MESSAGE_WEATHER_METADATA_KEY];
  if (fromMetadata && typeof fromMetadata === "object" && !Array.isArray(fromMetadata)) {
    return fromMetadata;
  }
  const spindleMeta = message.extra?.spindle_metadata;
  if (spindleMeta && typeof spindleMeta === "object" && !Array.isArray(spindleMeta)) {
    const nested = spindleMeta[MESSAGE_WEATHER_METADATA_KEY];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      return nested;
    }
  }
  return null;
}
function extractMessageWeatherMetadata(message) {
  const entry = readRawWeatherMetadata(message);
  if (!entry)
    return null;
  const swipeIndex = typeof message.swipe_id === "number" && Number.isFinite(message.swipe_id) ? Math.max(0, Math.floor(message.swipe_id)) : 0;
  let candidate = null;
  if (entry.bySwipe && typeof entry.bySwipe === "object" && !Array.isArray(entry.bySwipe)) {
    const map = entry.bySwipe;
    candidate = map[String(swipeIndex)] ?? null;
  } else if (entry.state && typeof entry.state === "object" && swipeIndex === 0) {
    candidate = entry.state;
  }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
    return null;
  const normalized = normalizeStoredWeatherState(candidate);
  return { ...normalized, source: "story" };
}
function buildMessageWeatherMetadata(existingMetadata, swipeId, state) {
  const base = existingMetadata && typeof existingMetadata === "object" ? { ...existingMetadata } : {};
  const existingEntry = base[MESSAGE_WEATHER_METADATA_KEY];
  const prevBySwipe = existingEntry && typeof existingEntry === "object" && !Array.isArray(existingEntry) && existingEntry.bySwipe && typeof existingEntry.bySwipe === "object" && !Array.isArray(existingEntry.bySwipe) ? { ...existingEntry.bySwipe } : {};
  const swipeIndex = typeof swipeId === "number" && Number.isFinite(swipeId) ? Math.max(0, Math.floor(swipeId)) : 0;
  const cleanSnapshot = { ...state, source: "story" };
  prevBySwipe[String(swipeIndex)] = cleanSnapshot;
  const nextEntry = {
    schemaVersion: 1,
    bySwipe: prevBySwipe,
    ...swipeIndex === 0 ? { state: cleanSnapshot } : {}
  };
  return {
    ...base,
    [MESSAGE_WEATHER_METADATA_KEY]: nextEntry
  };
}
function rebuildStoryWeatherState(messages, fallbackUpdatedAt = Date.now()) {
  const ordered = messages.map((message, originalIndex) => ({ message, originalIndex })).sort((left, right) => {
    const leftIndex = Number.isFinite(left.message.index_in_chat) ? left.message.index_in_chat : left.originalIndex;
    const rightIndex = Number.isFinite(right.message.index_in_chat) ? right.message.index_in_chat : right.originalIndex;
    return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
  });
  let state = null;
  for (const { message } of ordered) {
    const role = message.role ?? (message.is_user ? "user" : "assistant");
    if (role !== "assistant")
      continue;
    const fromMetadata = extractMessageWeatherMetadata(message);
    if (fromMetadata) {
      const updatedAt = resolveMessageTimestamp(message) ?? (fromMetadata.updatedAt > 0 ? fromMetadata.updatedAt : fallbackUpdatedAt);
      state = { ...fromMetadata, updatedAt, source: "story" };
      continue;
    }
    if (typeof message.content !== "string")
      continue;
    const tag = extractLastWeatherTag(message.content);
    if (!tag)
      continue;
    const updatedAt = resolveMessageTimestamp(message) ?? fallbackUpdatedAt;
    state = { ...normalizeWeatherTag(tag.attrs, state), updatedAt };
  }
  return state;
}
function countWeatherTags(text) {
  let count = 0;
  for (const _match of text.matchAll(buildWeatherTagRegex()))
    count += 1;
  return count;
}
function readExistingMetadataForSwipe(message, swipeIndex) {
  return extractMessageWeatherMetadata({ ...message, swipe_id: swipeIndex });
}
function planWeatherTagMigration(messages, fallbackUpdatedAt = Date.now()) {
  const ordered = messages.map((message, originalIndex) => ({ message, originalIndex })).sort((left, right) => {
    const leftIndex = Number.isFinite(left.message.index_in_chat) ? left.message.index_in_chat : left.originalIndex;
    const rightIndex = Number.isFinite(right.message.index_in_chat) ? right.message.index_in_chat : right.originalIndex;
    return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
  });
  const patches = [];
  let runningState = null;
  let totalTagsRemoved = 0;
  for (const { message } of ordered) {
    const role = message.role ?? (message.is_user ? "user" : "assistant");
    if (role !== "assistant")
      continue;
    const activeSwipeId = typeof message.swipe_id === "number" && Number.isFinite(message.swipe_id) ? Math.max(0, Math.floor(message.swipe_id)) : 0;
    const hasSwipes = Array.isArray(message.swipes) && message.swipes.length > 0;
    let nextMetadata = message.metadata && typeof message.metadata === "object" ? { ...message.metadata } : {};
    let changed = false;
    let messageTagsRemoved = 0;
    let nextActiveState = null;
    if (hasSwipes) {
      const nextSwipes = [...message.swipes];
      for (let i = 0;i < nextSwipes.length; i += 1) {
        const swipeText = typeof nextSwipes[i] === "string" ? nextSwipes[i] : "";
        const existingSwipeMeta = readExistingMetadataForSwipe(message, i);
        const tag = extractLastWeatherTag(swipeText);
        if (tag) {
          const swipeTimestamp = normalizeMessageTimestamp(message.swipe_dates?.[i]) ?? normalizeMessageTimestamp(message.send_date) ?? fallbackUpdatedAt;
          const migratedState = existingSwipeMeta ? { ...existingSwipeMeta, source: "story" } : { ...normalizeWeatherTag(tag.attrs, runningState), updatedAt: swipeTimestamp };
          nextMetadata = buildMessageWeatherMetadata(nextMetadata, i, migratedState);
          nextSwipes[i] = stripWeatherStateTags(swipeText);
          changed = true;
          messageTagsRemoved += countWeatherTags(swipeText);
          if (i === activeSwipeId)
            nextActiveState = migratedState;
        } else if (i === activeSwipeId && existingSwipeMeta) {
          const ts = normalizeMessageTimestamp(message.swipe_dates?.[i]) ?? normalizeMessageTimestamp(message.send_date) ?? (existingSwipeMeta.updatedAt > 0 ? existingSwipeMeta.updatedAt : fallbackUpdatedAt);
          nextActiveState = { ...existingSwipeMeta, updatedAt: ts, source: "story" };
        }
      }
      const rawContent = typeof message.content === "string" ? message.content : "";
      const activeSwipeContent = typeof nextSwipes[activeSwipeId] === "string" ? nextSwipes[activeSwipeId] : rawContent;
      let nextContent = activeSwipeContent;
      if (!changed && extractLastWeatherTag(rawContent)) {
        const tag = extractLastWeatherTag(rawContent);
        const ts = resolveMessageTimestamp(message) ?? fallbackUpdatedAt;
        const existingActiveMeta = readExistingMetadataForSwipe(message, activeSwipeId);
        const migratedState = existingActiveMeta ? { ...existingActiveMeta, source: "story" } : { ...normalizeWeatherTag(tag.attrs, runningState), updatedAt: ts };
        nextMetadata = buildMessageWeatherMetadata(nextMetadata, activeSwipeId, migratedState);
        nextContent = stripWeatherStateTags(rawContent);
        if (activeSwipeId < nextSwipes.length)
          nextSwipes[activeSwipeId] = nextContent;
        changed = true;
        messageTagsRemoved += countWeatherTags(rawContent);
        nextActiveState = migratedState;
      }
      if (changed && message.id) {
        patches.push({
          messageId: message.id,
          content: nextContent,
          swipes: nextSwipes,
          metadata: nextMetadata,
          tagsRemoved: messageTagsRemoved
        });
        totalTagsRemoved += messageTagsRemoved;
      }
    } else {
      const rawContent = typeof message.content === "string" ? message.content : "";
      const existingActiveMeta = readExistingMetadataForSwipe(message, activeSwipeId);
      const tag = extractLastWeatherTag(rawContent);
      if (tag) {
        const ts = resolveMessageTimestamp(message) ?? fallbackUpdatedAt;
        const migratedState = existingActiveMeta ? { ...existingActiveMeta, source: "story" } : { ...normalizeWeatherTag(tag.attrs, runningState), updatedAt: ts };
        nextMetadata = buildMessageWeatherMetadata(nextMetadata, activeSwipeId, migratedState);
        const nextContent = stripWeatherStateTags(rawContent);
        changed = true;
        messageTagsRemoved += countWeatherTags(rawContent);
        nextActiveState = migratedState;
        if (message.id) {
          patches.push({
            messageId: message.id,
            content: nextContent,
            metadata: nextMetadata,
            tagsRemoved: messageTagsRemoved
          });
          totalTagsRemoved += messageTagsRemoved;
        }
      } else if (existingActiveMeta) {
        const ts = resolveMessageTimestamp(message) ?? (existingActiveMeta.updatedAt > 0 ? existingActiveMeta.updatedAt : fallbackUpdatedAt);
        nextActiveState = { ...existingActiveMeta, updatedAt: ts, source: "story" };
      }
    }
    if (nextActiveState) {
      runningState = nextActiveState;
    }
  }
  return {
    patches,
    migratedMessages: patches.length,
    tagsRemoved: totalTagsRemoved,
    finalState: runningState
  };
}
function hasSameForecast(left, right) {
  if (left.length !== right.length)
    return false;
  return left.every((entry, index) => {
    const other = right[index];
    return entry.date === other.date && entry.condition === other.condition && entry.summary === other.summary && entry.temperature === other.temperature;
  });
}
function hasSamePhenomena(left, right) {
  const a = Array.isArray(left.phenomena) && left.phenomena.length > 0 ? left.phenomena : left.phenomenon && left.phenomenon !== "none" ? [left.phenomenon] : [];
  const b = Array.isArray(right.phenomena) && right.phenomena.length > 0 ? right.phenomena : right.phenomenon && right.phenomenon !== "none" ? [right.phenomenon] : [];
  if (a.length !== b.length)
    return false;
  return a.every((item, index) => item === b[index]);
}
function hasSameStoryScene(left, right) {
  if (!left || !right)
    return left === right;
  return left.location === right.location && left.date === right.date && left.time === right.time && left.condition === right.condition && left.summary === right.summary && left.temperature === right.temperature && left.intensity === right.intensity && left.wind === right.wind && left.windDirection === right.windDirection && left.palette === right.palette && left.season === right.season && left.seasonOverride === right.seasonOverride && (left.exposure ?? "outdoor") === (right.exposure ?? "outdoor") && (left.phenomenon ?? "none") === (right.phenomenon ?? "none") && hasSamePhenomena(left, right) && (left.biome ?? "auto") === (right.biome ?? "auto") && left.source === right.source && hasSameForecast(left.forecast, right.forecast);
}

// src/world-config.ts
var DAY_MS2 = 86400000;
var MAX_LOCATION_MEMORY = 24;
var DEFAULT_FANTASY_MONTHS = [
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
  "Starrest"
];
var DEFAULT_WORLD_CONFIG = {
  latitude: DEFAULT_LATITUDE,
  calendarMode: "gregorian",
  calendarEraLabel: "",
  dayCounterAnchorDate: null,
  dayCounterStart: 1,
  fantasyMonths: [...DEFAULT_FANTASY_MONTHS],
  lunarCycleDays: Number(SYNODIC_MONTH_DAYS.toFixed(4)),
  secondMoonEnabled: false,
  secondMoonCycleDays: 13.5,
  climateRule: ""
};
function isRecord2(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function parseFinite(value) {
  if (typeof value === "number" && Number.isFinite(value))
    return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value.trim());
    if (Number.isFinite(n))
      return n;
  }
  return null;
}
function normalizeWorldConfig(input) {
  const source = isRecord2(input) ? input : {};
  const latitude = clamp(Math.round((parseFinite(source.latitude) ?? DEFAULT_WORLD_CONFIG.latitude) * 10) / 10, -89, 89);
  const calendarMode = typeof source.calendarMode === "string" && WEATHER_CALENDAR_MODES.includes(source.calendarMode) ? source.calendarMode : DEFAULT_WORLD_CONFIG.calendarMode;
  const calendarEraLabel = typeof source.calendarEraLabel === "string" ? source.calendarEraLabel.trim().replace(/\s+/g, " ").slice(0, 48) : "";
  const rawAnchor = typeof source.dayCounterAnchorDate === "string" ? source.dayCounterAnchorDate.trim() : "";
  const dayCounterAnchorDate = rawAnchor && isRealCalendarDate(rawAnchor) ? rawAnchor : null;
  const dayCounterStart = Math.max(1, Math.round(clamp(parseFinite(source.dayCounterStart) ?? DEFAULT_WORLD_CONFIG.dayCounterStart, 1, 99999)));
  let fantasyMonths = [...DEFAULT_FANTASY_MONTHS];
  if (Array.isArray(source.fantasyMonths)) {
    const cleaned = source.fantasyMonths.map((entry) => typeof entry === "string" ? entry.trim().replace(/\s+/g, " ").slice(0, 28) : "").filter(Boolean);
    if (cleaned.length > 0) {
      fantasyMonths = Array.from({ length: 12 }, (_, i) => cleaned[i % cleaned.length] ?? DEFAULT_FANTASY_MONTHS[i]);
    }
  } else if (typeof source.fantasyMonths === "string" && source.fantasyMonths.trim()) {
    const parts = source.fantasyMonths.split(",").map((entry) => entry.trim().replace(/\s+/g, " ").slice(0, 28)).filter(Boolean);
    if (parts.length > 0) {
      fantasyMonths = Array.from({ length: 12 }, (_, i) => parts[i % parts.length] ?? DEFAULT_FANTASY_MONTHS[i]);
    }
  }
  const lunarCycleDays = Number(clamp(parseFinite(source.lunarCycleDays) ?? DEFAULT_WORLD_CONFIG.lunarCycleDays, 4, 120).toFixed(4));
  const secondMoonEnabled = typeof source.secondMoonEnabled === "boolean" ? source.secondMoonEnabled : DEFAULT_WORLD_CONFIG.secondMoonEnabled;
  const secondMoonCycleDays = Number(clamp(parseFinite(source.secondMoonCycleDays) ?? DEFAULT_WORLD_CONFIG.secondMoonCycleDays, 4, 120).toFixed(4));
  const climateRule = typeof source.climateRule === "string" ? source.climateRule.trim().replace(/\s+/g, " ").slice(0, 240) : "";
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
    climateRule
  };
}
function diffCalendarDays(startDate, endDate) {
  const startMs = parseStoryDateTime(startDate, "12:00 PM");
  const endMs = parseStoryDateTime(endDate, "12:00 PM");
  if (startMs === null || endMs === null)
    return null;
  return Math.round((endMs - startMs) / DAY_MS2);
}
function formatWorldDate(dateValue, config = DEFAULT_WORLD_CONFIG, fallbackAnchorDate) {
  if (!isRealCalendarDate(dateValue))
    return dateValue;
  const match = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match)
    return dateValue;
  const year = Number.parseInt(match[1], 10);
  const monthIdx = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  switch (config.calendarMode) {
    case "day-counter": {
      const anchor = config.dayCounterAnchorDate ?? (fallbackAnchorDate && isRealCalendarDate(fallbackAnchorDate) ? fallbackAnchorDate : dateValue);
      const delta = diffCalendarDays(anchor, dateValue) ?? 0;
      const dayNumber = Math.max(1, config.dayCounterStart + delta);
      const prefix = config.calendarEraLabel ? `${config.calendarEraLabel} \xB7 ` : "";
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
      const dayOfYear = ts !== null ? Math.max(0, Math.round((ts - startOfYear) / DAY_MS2)) : 0;
      const frac = Math.floor(dayOfYear / 365 * 1000);
      const prefix = config.calendarEraLabel || "SD";
      return `${prefix} ${year}.${String(frac).padStart(3, "0")}`;
    }
    case "gregorian":
    default: {
      return config.calendarEraLabel ? `${dateValue} (${config.calendarEraLabel})` : dateValue;
    }
  }
}
function normalizeLocationKey(location) {
  return location.trim().toLowerCase().replace(/\s+/g, " ");
}
var VALID_CONDITIONS = new Set(WEATHER_CONDITIONS);
var VALID_PALETTES = new Set(WEATHER_PALETTES);
function normalizeLocationMemory(input) {
  if (!Array.isArray(input))
    return [];
  const deduped = new Map;
  for (const raw of input) {
    if (!isRecord2(raw))
      continue;
    const location = typeof raw.location === "string" ? raw.location.trim().replace(/\s+/g, " ").slice(0, 72) : "";
    if (!location)
      continue;
    const key = normalizeLocationKey(location);
    if (key === "story setting")
      continue;
    const condition = typeof raw.condition === "string" && VALID_CONDITIONS.has(raw.condition) ? raw.condition : "clear";
    const palette = typeof raw.palette === "string" && VALID_PALETTES.has(raw.palette) ? raw.palette : "day";
    const temperature = typeof raw.temperature === "string" && raw.temperature.trim() ? raw.temperature.trim().slice(0, 16) : "68F";
    const lastVisitedDate = typeof raw.lastVisitedDate === "string" && isRealCalendarDate(raw.lastVisitedDate.trim()) ? raw.lastVisitedDate.trim() : "";
    const visits = Math.max(1, Math.round(parseFinite(raw.visits) ?? 1));
    deduped.set(key, {
      location,
      condition,
      temperature,
      palette,
      exposure: normalizeExposure(raw.exposure, "outdoor"),
      phenomenon: normalizePhenomenon(raw.phenomenon, "none"),
      lastVisitedDate,
      visits
    });
  }
  return [...deduped.values()].slice(0, MAX_LOCATION_MEMORY);
}
function recordLocationClimate(existing, state) {
  if (!state)
    return existing;
  const location = state.location.trim();
  const key = normalizeLocationKey(location);
  if (!location || key === "story setting")
    return existing;
  const next = [...existing];
  const existingIdx = next.findIndex((entry) => normalizeLocationKey(entry.location) === key);
  const prev = existingIdx >= 0 ? next[existingIdx] : null;
  const updated = {
    location,
    condition: state.condition,
    temperature: state.temperature,
    palette: state.palette,
    exposure: state.exposure ?? "outdoor",
    phenomenon: state.phenomenon ?? "none",
    lastVisitedDate: isRealCalendarDate(state.date) ? state.date : prev?.lastVisitedDate ?? "",
    visits: prev ? prev.visits + (prev.lastVisitedDate !== state.date || prev.condition !== state.condition ? 1 : 0) : 1
  };
  if (existingIdx >= 0) {
    next.splice(existingIdx, 1);
  }
  next.unshift(updated);
  return next.slice(0, MAX_LOCATION_MEMORY);
}
function formatLocationMemoryHint(memory, limit = 8) {
  if (memory.length === 0)
    return "";
  return memory.slice(0, limit).map((entry) => {
    const phen = entry.phenomenon !== "none" ? `, ${entry.phenomenon}` : "";
    return `${entry.location} (${entry.condition}, ${entry.temperature}, ${entry.exposure}${phen})`;
  }).join("; ");
}

// src/almanac.ts
function describeTransitionDelta(previous, current) {
  if (!previous)
    return "Initial scene";
  const changes = [];
  if (normalizeLocationKey(previous.location) !== normalizeLocationKey(current.location)) {
    changes.push(`Moved to ${current.location}`);
  }
  if (previous.date !== current.date) {
    const days = diffCalendarDays(previous.date, current.date);
    if (days && days > 0)
      changes.push(`+${days}d`);
    else
      changes.push(`Date \u2192 ${current.date}`);
  } else if (previous.time !== current.time) {
    changes.push(`Time \u2192 ${current.time}`);
  }
  if (previous.condition !== current.condition) {
    changes.push(`${previous.condition} \u2192 ${current.condition}`);
  }
  if ((previous.exposure ?? "outdoor") !== (current.exposure ?? "outdoor")) {
    changes.push(`${previous.exposure ?? "outdoor"} \u2192 ${current.exposure ?? "outdoor"}`);
  }
  if ((previous.phenomenon ?? "none") !== (current.phenomenon ?? "none")) {
    const nextPhen = current.phenomenon ?? "none";
    changes.push(nextPhen === "none" ? "Phenomenon cleared" : `Phenomenon: ${nextPhen}`);
  }
  if (previous.palette !== current.palette && previous.condition === current.condition) {
    changes.push(`${previous.palette} \u2192 ${current.palette}`);
  }
  return changes.length > 0 ? changes.join(" \xB7 ") : "Scene update";
}
function isMeaningfullyDifferentForAlmanac(previous, current) {
  if (!previous)
    return true;
  return normalizeLocationKey(previous.location) !== normalizeLocationKey(current.location) || previous.date !== current.date || previous.time !== current.time || previous.condition !== current.condition || previous.palette !== current.palette || (previous.exposure ?? "outdoor") !== (current.exposure ?? "outdoor") || (previous.phenomenon ?? "none") !== (current.phenomenon ?? "none") || previous.temperature !== current.temperature;
}
function buildWeatherAlmanac(messages, worldConfig = DEFAULT_WORLD_CONFIG, maxEntries = 60) {
  const ordered = messages.map((message, originalIndex) => ({ message, originalIndex })).sort((left, right) => {
    const leftIndex = Number.isFinite(left.message.index_in_chat) ? left.message.index_in_chat : left.originalIndex;
    const rightIndex = Number.isFinite(right.message.index_in_chat) ? right.message.index_in_chat : right.originalIndex;
    return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
  });
  const rawEntries = [];
  let running = null;
  for (const { message, originalIndex } of ordered) {
    const role = message.role ?? (message.is_user ? "user" : "assistant");
    if (role !== "assistant")
      continue;
    let nextState = null;
    const fromMetadata = extractMessageWeatherMetadata(message);
    if (fromMetadata) {
      const updatedAt = resolveMessageTimestamp(message) ?? fromMetadata.updatedAt;
      nextState = { ...fromMetadata, updatedAt, source: "story" };
    } else if (typeof message.content === "string") {
      const tag = extractLastWeatherTag(message.content);
      if (tag) {
        const updatedAt = resolveMessageTimestamp(message) ?? Date.now();
        nextState = { ...normalizeWeatherTag(tag.attrs, running), updatedAt };
      }
    }
    if (!nextState)
      continue;
    running = nextState;
    rawEntries.push({
      messageId: message.id ?? null,
      messageIndex: Number.isFinite(message.index_in_chat) ? message.index_in_chat : originalIndex,
      state: nextState
    });
  }
  const firstDate = rawEntries.find((e) => isRealCalendarDate(e.state.date))?.state.date ?? null;
  const lastDate = [...rawEntries].reverse().find((e) => isRealCalendarDate(e.state.date))?.state.date ?? null;
  const daysElapsed = firstDate && lastDate ? Math.max(0, diffCalendarDays(firstDate, lastDate) ?? 0) : 0;
  const locationsSet = new Map;
  const collapsed = [];
  let prevKept = null;
  for (const item of rawEntries) {
    const locKey = normalizeLocationKey(item.state.location);
    if (locKey && locKey !== "story setting" && !locationsSet.has(locKey)) {
      locationsSet.set(locKey, item.state.location);
    }
    if (!isMeaningfullyDifferentForAlmanac(prevKept, item.state))
      continue;
    collapsed.push({
      messageId: item.messageId,
      messageIndex: item.messageIndex,
      date: item.state.date,
      displayDate: formatWorldDate(item.state.date, worldConfig, firstDate),
      time: item.state.time,
      location: item.state.location,
      condition: item.state.condition,
      summary: item.state.summary,
      temperature: item.state.temperature,
      palette: item.state.palette,
      exposure: item.state.exposure ?? "outdoor",
      phenomenon: item.state.phenomenon ?? "none",
      deltaSummary: describeTransitionDelta(prevKept, item.state),
      state: item.state
    });
    prevKept = item.state;
  }
  return {
    entries: collapsed.slice(-Math.max(1, maxEntries)),
    daysElapsed,
    firstDate,
    locationsVisited: [...locationsSet.values()]
  };
}

// src/state-utils.ts
function selectEffectiveWeatherState(storyState, manualState) {
  return manualState ?? storyState;
}

// src/visual-tags.ts
var CONDITION_VISUAL_TAGS = {
  clear: (intensity) => intensity > 0.65 ? "crisp clear sky, vibrant atmospheric light" : "clear sky",
  cloudy: (intensity) => intensity > 0.65 ? "heavy overcast sky, dense cloud cover, diffused light" : "partly cloudy sky, soft clouds",
  rain: (intensity) => intensity > 0.72 ? "heavy rain, streaking raindrops, wet reflective surfaces, rain mist" : intensity < 0.35 ? "light drizzle, damp atmosphere, subtle raindrops" : "steady rain, falling raindrops, wet surfaces",
  storm: (intensity) => intensity > 0.75 ? "violent thunderstorm, dark cumulonimbus clouds, forked lightning flashes, torrential rain, dramatic storm lighting" : "thunderstorm, dark storm clouds, distant lightning, driving rain",
  snow: (intensity) => intensity > 0.72 ? "heavy snowfall, swirling blizzard flurries, frost-covered surfaces, wintry haze" : "falling snow, soft snowflakes, wintry atmosphere",
  fog: (intensity) => intensity > 0.7 ? "dense volumetric fog, thick low mist, shrouded silhouettes" : "atmospheric fog, low-lying mist, soft haze"
};
var PALETTE_VISUAL_TAGS = {
  dawn: "golden dawn lighting, warm sunrise horizon, soft morning glow",
  day: "natural daylight, balanced sky illumination",
  dusk: "warm dusk twilight, amber and violet sunset glow, long shadows",
  night: "night scene, deep nocturnal shadows",
  storm: "brooding slate-blue storm palette, high-contrast tempest lighting",
  mist: "muted pearl-grey mist palette, soft diffused contrast",
  snow: "crisp glacial blue-white palette, luminous wintry reflection",
  festival: "warm vermilion and lantern-gold festival lighting, celebratory ambient glow",
  neon: "cyberpunk neon magenta and electric cyan lighting, vibrant nightlife reflections",
  "golden-hour": "honeyed golden-hour sunlight, long warm amber shadows, glowing horizon",
  twilight: "deep indigo and violet twilight sky, atmospheric dusk glow",
  ethereal: "ethereal teal and lavender arcane illumination, dreamlike luminous haze",
  noir: "moody high-contrast silver-blue noir lighting, dramatic chiaroscuro shadows"
};
var EXPOSURE_VISUAL_TAGS = {
  outdoor: () => "outdoor setting, open sky",
  sheltered: () => "sheltered under cover, semi-open overhang, weather visible beyond shelter",
  canopy: (isNight) => isNight ? "beneath forest canopy at night, silver moonbeams through overhead leaves" : "beneath lush forest canopy, dappled komorebi sunlight filtering through leaves",
  indoor: (isNight) => isNight ? "indoor interior setting, cozy warm lamp glow, night weather visible through windowpane" : "indoor interior setting, daylight window shafts, weather visible through windowpane, condensation on glass",
  underground: () => "underground subterranean setting, cavern haze, floating dust motes",
  underwater: (isNight) => isNight ? "underwater submerged setting, soft nocturnal ocean caustics, drifting bioluminescent plankton, rising air bubbles, deep indigo aquatic light" : "underwater submerged setting, shimmering ocean caustics, rising air bubbles, deep aquatic light",
  vehicle: (isNight) => isNight ? "inside moving vehicle cabin at night, passing warm streetlamp bokeh, weather streaking across side windowpane" : "inside moving vehicle cabin, weather streaking across side windowpane, motion blur outside",
  space: () => "inside starship viewport, deep starfield parallax, glowing cosmic nebula outside glass"
};
var PHENOMENON_VISUAL_TAGS = {
  none: () => "",
  aurora: (isNight) => isNight ? "aurora borealis, shimmering emerald and violet polar light ribbons in sky" : "iridescent pearlescent nacreous polar sky shimmer",
  blossoms: (isNight) => isNight ? "moonlit drifting cherry blossom petals, soft silver-pink sakura petals in night air" : "drifting cherry blossom petals, floating pink sakura petals in the air",
  embers: (isNight) => isNight ? "floating glowing embers, rising incandescent fiery cinders and warm sparks" : "rising smoky cinders and drifting embers in hazy air",
  ashfall: () => "falling volcanic ash, drifting grey soot flakes, hazy ash sky",
  fireflies: (isNight) => isNight ? "glowing bioluminescent fireflies, soft drifting golden light motes" : "sunlit golden pollen and floating butterflies drifting lazily",
  sandstorm: () => "swirling sandstorm, blowing ochre dust haze, airborne desert grit",
  "autumn-leaves": () => "drifting autumn maple leaves, tumbling crimson and golden foliage in the wind",
  "meteor-shower": (isNight) => isNight ? "meteor shower, bright shooting stars streaking across the night sky" : "rare blazing daylight bolide streak across high sky",
  rainbow: (isNight) => isNight ? "ethereal pale-silver lunar moonbow arching softly through night mist" : "luminous prismatic rainbow arching through atmospheric mist",
  eclipse: () => "total solar eclipse, dark occulted sun ringed by blazing corona light, eerie twilight",
  "blood-moon": () => "crimson blood moon, scarlet lunar eclipse glow, moody red nocturnal light",
  "heat-haze": () => "shimmering heat haze, warm refractive horizon mirage, scorching atmospheric glare",
  hail: () => "driving hailstorm, icy translucent hail pellets bouncing on wet surfaces",
  fireworks: (isNight) => isNight ? "vibrant festival fireworks bursting across the night sky, colorful starburst trails, illuminated clouds" : "daylight festival smoke-shell bursts and vibrant celebratory streamers in the sky",
  "sky-lanterns": (isNight) => isNight ? "warm glowing paper sky lanterns floating upward into the night sky, golden candlelight" : "colorful painted festival kites and floating paper balloons drifting on sunlit air",
  "festival-lights": (isNight) => isNight ? "warm hanging festival lantern garlands, glowing amber and crimson string-light bokeh" : "colorful overhead festival bunting and sunlit pennant streamers swaying gently",
  "neon-haze": (isNight) => isNight ? "vibrant entertainment district neon haze, sweeping club spotlights, cyan and magenta reflections on wet streets" : "lively modern urban district signage and crisp daytime city haze",
  confetti: () => "tumbling colorful metallic confetti and fluttering parade streamers in the air",
  "god-rays": (isNight) => isNight ? "silvery volumetric moonbeams piercing through night mist and clouds" : "dramatic golden volumetric crepuscular sunbeams piercing through clouds",
  pollen: () => "sunlit golden pollen and delicate dandelion seeds floating gently on warm air",
  "diamond-dust": (isNight) => isNight ? "sparkling frozen diamond-dust ice crystals glinting under crisp moonlight" : "prismatic rainbow diamond-dust ice crystals sparkling in freezing sunlight",
  "leaf-canopy": (isNight) => isNight ? "dappled silver moonlight filtering through swaying overhead canopy leaves" : "dappled golden komorebi sunlight filtering through swaying forest leaves",
  monsoon: () => "driving monsoon squall, wind-whipped sheets of torrential rain and heavy spray",
  "wildfire-haze": (isNight) => isNight ? "oppressive dark wildfire smoke haze with eerie smoldering orange horizon glow" : "thick amber-ochre wildfire smoke veil with hazy orange sun",
  whirlwind: () => "swirling wind vortex, spiraling eddies of dust, leaves, and debris",
  "will-o-wisps": (isNight) => isNight ? "eerie glowing teal and violet will-o'-wisps drifting mysteriously through night mist" : "faint ethereal mist orbs hovering softly in dim air",
  "arcane-aether": (isNight) => isNight ? "luminous rising arcane runes, glowing cyan and violet magical aether motes" : "translucent prismatic crystal mana motes refracting daylight",
  spores: (isNight) => isNight ? "floating bioluminescent teal and emerald fungal spores glowing in dark air" : "drifting dusty sunlit woodland spores floating in hazy light",
  "cosmic-nebula": () => "deep-space cosmic nebula bands in magenta and teal, glittering dense starfield",
  "acid-rain": () => "iridescent emerald-cyan acid drizzle, cyberpunk neon rain haze, slick reflective streets"
};
function buildWeatherVisualTags(state) {
  if (!state)
    return "";
  const exposure = state.exposure ?? "outdoor";
  const activePhenomena = getActivePhenomena(state);
  const diurnal = resolveDiurnalState(state.palette, state.date, state.time);
  const isNight = diurnal.phase === "night" || diurnal.night >= 0.55;
  const lunar = resolveLunarPhase(state.date, state.time);
  const segments = [];
  segments.push(EXPOSURE_VISUAL_TAGS[exposure](isNight));
  if (exposure !== "underground" && exposure !== "underwater" && exposure !== "space") {
    segments.push(PALETTE_VISUAL_TAGS[state.palette]);
    if (diurnal.phase === "night" && (state.condition === "clear" || state.condition === "cloudy")) {
      if (activePhenomena.includes("blood-moon")) {
        segments.push("blood moon, crimson lunar glow");
      } else if (lunar.illumination >= 0.85) {
        segments.push("full moon, bright silver moonlight");
      } else if (lunar.illumination <= 0.12) {
        segments.push("new moon, dark starlit sky");
      } else {
        segments.push(`${lunar.label.toLowerCase()}, soft moonlight`);
      }
    }
    segments.push(CONDITION_VISUAL_TAGS[state.condition](state.intensity));
  }
  for (const phen of activePhenomena) {
    const desc = PHENOMENON_VISUAL_TAGS[phen]?.(isNight);
    if (desc)
      segments.push(desc);
  }
  if (exposure !== "underground" && exposure !== "indoor" && exposure !== "underwater" && exposure !== "vehicle" && exposure !== "space") {
    const windText = state.wind.trim().toLowerCase();
    if (/hurricane|violent|gale|hard|strong|gust/.test(windText)) {
      segments.push("strong wind, windswept motion");
    } else if (/breezy|windy|steady/.test(windText)) {
      segments.push("gentle wind drift");
    }
  }
  if (state.season && exposure !== "underground" && exposure !== "underwater" && exposure !== "space") {
    segments.push(`${state.season} season`);
  }
  return segments.filter(Boolean).join(", ");
}

// src/lumi-state.ts
var LUMI_STATE_PROTOCOL = "lumi_state.v1";
var LUMI_STATE_SCHEMA_VERSION = 1;
var LUMI_WEATHER_STATE_ENDPOINT = "lumi_weather.state.current";
function emptyLumiStateScene() {
  return { locations: [], times: [], cast: [], objects: [], conditions: [], threads: [] };
}
function makeWeatherLumiStateSnapshot(chatId, state, revision, extensionVersion, generatedAt = Date.now(), worldConfig = DEFAULT_WORLD_CONFIG, daysElapsed = 0, firstStoryDate) {
  const normalizedRevision = Math.max(0, Math.round(Number.isFinite(revision) ? revision : 0));
  const scene = emptyLumiStateScene();
  if (chatId && state) {
    const provenance = {
      extensionId: "lumi_weather",
      method: state.source,
      observedAt: state.updatedAt,
      confidence: state.source === "manual" ? 1 : 0.9
    };
    scene.locations.push({
      id: "scene-location",
      subject: { kind: "scene" },
      label: state.location,
      provenance
    });
    scene.times.push({
      id: "story-calendar",
      subject: { kind: "scene" },
      clock: worldConfig.calendarMode === "gregorian" ? "calendar" : worldConfig.calendarMode,
      date: state.date,
      time: state.time,
      day: daysElapsed > 0 ? daysElapsed + 1 : null,
      hour: null,
      running: null,
      timezone: null,
      provenance
    });
    const lunar = resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays);
    const arc = resolveSolarArc(state.date, state.time, worldConfig.latitude);
    const displayDate = formatWorldDate(state.date, worldConfig, firstStoryDate);
    scene.conditions.push({
      id: "scene-weather",
      subject: { kind: "scene" },
      kind: "weather",
      label: state.condition,
      attributes: {
        summary: state.summary,
        temperature: state.temperature,
        intensity: state.intensity,
        wind: state.wind,
        windDirection: state.windDirection,
        palette: state.palette,
        season: state.season,
        exposure: state.exposure ?? "outdoor",
        phenomenon: state.phenomenon ?? "none",
        phenomena: getActivePhenomena(state).join(", ") || "none",
        biome: state.biome ?? "auto",
        diurnalPhase: resolveDiurnalState(state.palette, state.date, state.time, worldConfig.latitude).phase,
        lunarPhase: lunar.phase,
        moonIllumination: lunar.illumination,
        visualTags: buildWeatherVisualTags(state),
        displayDate,
        calendarMode: worldConfig.calendarMode,
        latitude: worldConfig.latitude,
        sunrise: formatSolarHour(arc.sunriseHour, arc.polar),
        sunset: formatSolarHour(arc.sunsetHour, arc.polar),
        daysElapsed,
        forecast: state.forecast.length > 0 ? serializeForecast(state.forecast) : null
      },
      provenance
    });
  }
  return {
    protocol: LUMI_STATE_PROTOCOL,
    schemaVersion: LUMI_STATE_SCHEMA_VERSION,
    source: {
      extensionId: "lumi_weather",
      extensionVersion,
      endpoint: LUMI_WEATHER_STATE_ENDPOINT
    },
    chatId,
    revision: chatId ? normalizedRevision : 0,
    freshness: chatId && state ? "fresh" : "unavailable",
    generatedAt,
    updatedAt: state?.updatedAt ?? null,
    visibility: "public",
    state: scene
  };
}

// src/weather-prompt.ts
function buildWeatherTagExample() {
  return '<weather-state location="Example Location" date="2026-01-15" time="3:00 PM" condition="rain" summary="Steady afternoon rain" temperature="60F" intensity="0.65" wind="breezy" windDirection="west" palette="storm" season="winter" exposure="outdoor" phenomenon="none" forecast="2026-01-16: rain, 58F, lingering showers | 2026-01-17: cloudy, 56F, cool overcast skies | 2026-01-18: clear, 57F, mild winter sunshine"></weather-state>';
}
function buildSensoryCues(current, previous, worldConfig = DEFAULT_WORLD_CONFIG) {
  if (!current)
    return "";
  const cues = [];
  const exposure = current.exposure ?? "outdoor";
  const activePhenomena = getActivePhenomena(current);
  const prevPhenomena = previous ? getActivePhenomena(previous) : [];
  const diurnal = resolveDiurnalState(current.palette, current.date, current.time, worldConfig.latitude);
  const isNight = diurnal.phase === "night" || diurnal.night >= 0.55;
  if (previous) {
    const shifts = [];
    if (normalizeLocationKey(previous.location) !== normalizeLocationKey(current.location)) {
      shifts.push(`location moved to ${current.location}`);
    }
    if (previous.condition !== current.condition) {
      shifts.push(`weather shifted from ${previous.condition} to ${current.condition}`);
    } else if (Math.abs(current.intensity - previous.intensity) >= 0.25) {
      shifts.push(current.intensity > previous.intensity ? `${current.condition} intensified` : `${current.condition} eased`);
    }
    if ((previous.exposure ?? "outdoor") !== exposure) {
      shifts.push(`moved from ${previous.exposure ?? "outdoor"} to ${exposure}`);
    }
    if (prevPhenomena.join(",") !== activePhenomena.join(",")) {
      shifts.push(activePhenomena.length === 0 ? `${prevPhenomena.join(", ")} subsided` : `${activePhenomena.join(", ")} began`);
    }
    if (previous.palette !== current.palette && previous.condition === current.condition) {
      shifts.push(`light shifted from ${previous.palette} to ${current.palette}`);
    }
    if (shifts.length > 0) {
      cues.push(`Recent shift: ${shifts.join("; ")}.`);
    }
  }
  const sensory = [];
  if (exposure === "underwater") {
    sensory.push(isNight ? "submerged in dark abyssal water lit by drifting bioluminescent plankton and muted currents" : "submerged beneath shimmering sunlit water with muted acoustics and drifting currents");
  } else if (exposure === "space") {
    sensory.push("inside a starship viewport gazing out at deep starlight over a calm hull hum");
  } else if (exposure === "canopy") {
    sensory.push(isNight ? "beneath a leafy overhead canopy with silver moonbeams filtering through the branches" : "beneath a lush overhead canopy with dappled sunlight swaying through the leaves");
  } else if (exposure === "underground") {
    sensory.push("sheltered underground where surface sky and precipitation are unseen");
  } else if (exposure === "vehicle") {
    if (current.condition === "rain" || current.condition === "storm") {
      sensory.push(isNight ? "rain and passing streetlamp bokeh streak horizontally across the moving cabin windows" : "rain streaks horizontally across the moving cabin windows");
    } else if (current.condition === "snow") {
      sensory.push("snow sweeps past the moving cabin glass");
    } else {
      sensory.push(isNight ? "nighttime lights streak past the moving cabin windows" : "passing landscape visible through the cabin windows");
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
  for (const phen of activePhenomena) {
    if (phen === "autumn-leaves")
      sensory.push("crimson and amber leaves tumble on the breeze");
    else if (phen === "blossoms")
      sensory.push("blossom petals drift through the air");
    else if (phen === "aurora")
      sensory.push("luminous aurora ribbons shimmer overhead");
    else if (phen === "meteor-shower")
      sensory.push("occasional shooting stars streak across the sky");
    else if (phen === "rainbow")
      sensory.push(isNight ? "a pale silver moonbow arches through the night mist" : "a rainbow arches faintly through the clearing mist");
    else if (phen === "eclipse")
      sensory.push("eerie eclipse twilight dims the sky beneath a glowing solar corona");
    else if (phen === "blood-moon")
      sensory.push("a crimson blood moon casts an eerie scarlet glow");
    else if (phen === "heat-haze")
      sensory.push("radiant heat shimmers across the horizon");
    else if (phen === "hail")
      sensory.push("icy hail pellets clatter sharply against surfaces");
    else if (phen === "embers")
      sensory.push("glowing embers rise through the air");
    else if (phen === "ashfall")
      sensory.push("pale volcanic ash drifts down through hazy air");
    else if (phen === "fireflies")
      sensory.push(isNight ? "softly glowing fireflies weave through the night air" : "sunlit golden pollen and butterflies drift lazily");
    else if (phen === "sandstorm")
      sensory.push("blowing grit and ochre dust choke visibility");
    else if (phen === "fireworks")
      sensory.push(isNight ? "vibrant fireworks burst overhead with rolling celebratory booms" : "daylight festival smoke shells and streamers pop overhead");
    else if (phen === "sky-lanterns")
      sensory.push(isNight ? "warm candlelit paper lanterns drift upward into the night sky" : "colorful festival kites and paper balloons drift overhead");
    else if (phen === "festival-lights")
      sensory.push(isNight ? "glowing festival lantern garlands warm the bustling plaza" : "colorful bunting and streamers flutter overhead");
    else if (phen === "neon-haze")
      sensory.push(isNight ? "electric neon signage and sweeping spotlights glow through the night mist" : "bright signs and lively city energy hum across the district");
    else if (phen === "confetti")
      sensory.push("colorful confetti and ribbons tumble through the celebratory air");
    else if (phen === "god-rays")
      sensory.push(isNight ? "silver moonbeams pierce through the night mist" : "warm golden sunbeams angle through the clouds");
    else if (phen === "pollen")
      sensory.push("sunlit pollen and dandelion fluff drift slowly on the breeze");
    else if (phen === "diamond-dust")
      sensory.push("sparkling frozen diamond-dust crystals glint in the crisp air");
    else if (phen === "leaf-canopy")
      sensory.push("dappled light shifts gently through swaying overhead foliage");
    else if (phen === "monsoon")
      sensory.push("wind-whipped sheets of monsoon rain drench the scene");
    else if (phen === "wildfire-haze")
      sensory.push("thick ochre wildfire smoke hangs over a smoldering horizon");
    else if (phen === "whirlwind")
      sensory.push("spiraling gusts whip dust and leaves into swirling eddies");
    else if (phen === "will-o-wisps")
      sensory.push("spectral teal and violet wisps drift silently through the mist");
    else if (phen === "arcane-aether")
      sensory.push("luminous crystalline aether motes drift upward with arcane energy");
    else if (phen === "spores")
      sensory.push(isNight ? "bioluminescent fungal spores glow softly as they drift" : "fine woodland spores float through hazy air");
    else if (phen === "cosmic-nebula")
      sensory.push("vivid cosmic nebula bands stretch across a glittering starfield");
    else if (phen === "acid-rain")
      sensory.push("iridescent acid drizzle patters through glowing cyberpunk haze");
  }
  if (exposure !== "underground" && exposure !== "underwater" && exposure !== "space" && diurnal.phase === "night" && (current.condition === "clear" || current.condition === "cloudy") && !activePhenomena.includes("blood-moon")) {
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
function summarizeWeatherState(state, includeTagHint = true, worldConfig = DEFAULT_WORLD_CONFIG, firstStoryDate) {
  if (!state)
    return "No saved weather state yet.";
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
    `Phenomenon: ${getActivePhenomena(state).join(", ") || "none"}`,
    ...state.biome && state.biome !== "auto" ? [`Biome: ${state.biome}`] : [],
    `Lunar phase: ${lunar.label} (${Math.round(lunar.illumination * 100)}% illuminated)`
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
function buildTrackerMacro() {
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
    `Allowed phenomena (stack up to 3, comma-separated): ${WEATHER_PHENOMENA.join(", ")}`,
    `Allowed biomes (optional): ${SOUNDSCAPE_BIOME_OVERRIDES.filter((b) => b !== "auto").join(", ")}`,
    "Use location, date, time, condition, summary, temperature, intensity, wind, windDirection, palette, and forecast.",
    "windDirection is where the wind comes from and must be one of: none, north, northeast, east, southeast, south, southwest, west, northwest.",
    "season is optional and, when present, is one of: spring, summer, autumn, winter.",
    "exposure is optional (outdoor, sheltered, canopy, indoor, underground, underwater, vehicle, space) and tracks the physical shelter/framing of the scene.",
    `phenomenon is optional (up to 3 comma-separated values from: ${WEATHER_PHENOMENA.join(", ")}) for atmospheric, festival, nightlife, arcane, or cosmic effects.`,
    "biome is optional to guide ambient venue/world soundscapes (e.g. festival, entertainment, market, tavern, cathedral, swamp, industrial, starship, coastal, forest, urban).",
    "Include a non-empty forecast attribute in every weather-state tag, even when the visible narrative does not discuss future weather.",
    "Project the next three story calendar days by default, with at most five future days total. Use real YYYY-MM-DD calendar dates strictly after the date in this tag, in chronological order with no duplicate days.",
    "Separate forecast entries with a pipe and format each as date: condition, temperature, summary. Include a supported condition, a temperature with an F or C suffix, and a brief summary for each day; keep the scene's temperature unit.",
    "Use future weather established by the story when available. Otherwise create a plausible near-term outlook from the scene's location, season, current weather, and temperature; this is a projection of fictional story weather, not live forecast data.",
    "Copy existing future forecast entries unchanged unless the narrative establishes a weather change. Fill missing days in the default three-day horizon plausibly rather than leaving the forecast empty; preserve later saved days within the five-entry limit.",
    "When the story date advances, remove entries on or before that date, keep the remaining future outlook, and add missing days to restore the default three-day horizon. Base all forecast dates on the story date in this tag, never on the device date or the example date below.",
    "Stable weather is a valid projection; do not force changes or narrate future events merely to populate the forecast.",
    'Use forecast="" only when the user explicitly asks to clear the outlook.',
    "Exact wrapper example:",
    buildWeatherTagExample()
  ].join(`
`);
}
function buildStaticStateMacro() {
  return "Use the most recent assistant weather-state tag in chat history as the current scene reference.";
}
function buildPromptInstruction(worldConfig) {
  const lines = [
    "[LumiWeather HUD]",
    "Keep the visible reply natural and in-character.",
    buildTrackerMacro(),
    "Use the most recent assistant weather-state tag in chat history as the current scene reference.",
    "If a [LumiWeather Current Scene] reference is supplied after history, use it instead; it restores missing state or a manual override.",
    "If neither exists, establish the initial scene from the narrative."
  ];
  if (worldConfig?.climateRule) {
    lines.push(`World climate rule (always respect this): ${worldConfig.climateRule}`);
  }
  if (worldConfig && worldConfig.latitude < 0) {
    lines.push(`Hemisphere note: Southern Hemisphere (latitude ${worldConfig.latitude}\xB0); December-February is summer and June-August is winter.`);
  }
  return lines.join(`
`);
}
function buildSceneInstruction(state, options) {
  const worldConfig = options?.worldConfig ?? DEFAULT_WORLD_CONFIG;
  const lines = [
    "[LumiWeather Current Scene]",
    `Current scene: ${summarizeWeatherState(state, true, worldConfig, options?.firstStoryDate)}`
  ];
  if (options?.includeSensoryCues && state) {
    const cues = buildSensoryCues(state, options.previousState, worldConfig);
    if (cues)
      lines.push(cues);
  }
  return lines.join(`
`);
}
function buildReadOnlySceneInstruction(state, options) {
  const worldConfig = options?.worldConfig ?? DEFAULT_WORLD_CONFIG;
  const lines = [
    "[LumiWeather Current Scene]",
    `Current scene: ${summarizeWeatherState(state, false, worldConfig, options?.firstStoryDate)}`
  ];
  if (options?.includeSensoryCues !== false) {
    const cues = buildSensoryCues(state, options?.previousState, worldConfig);
    if (cues)
      lines.push(cues);
  }
  lines.push("Use this as natural environmental continuity; do not emit weather tags or meta-commentary.");
  return lines.join(`
`);
}

// src/prompt-injection.ts
var WEATHER_INSTRUCTIONS_BREAKDOWN_NAME = "LumiWeather \u2014 Instructions";
var WEATHER_BREAKDOWN_NAME = "LumiWeather \u2014 Scene State";
function injectWeatherSceneState(messages, state, options) {
  const nextMessages = [...messages];
  if (!state) {
    return { messages: nextMessages, breakdown: [] };
  }
  let insertIndex = nextMessages.length;
  const last = nextMessages[nextMessages.length - 1];
  if (last && last.role === "assistant" && !last.__isChatHistory) {
    insertIndex = nextMessages.length - 1;
  }
  nextMessages.splice(insertIndex, 0, {
    role: "system",
    content: buildReadOnlySceneInstruction(state, options)
  });
  return {
    messages: nextMessages,
    breakdown: [{ messageIndex: insertIndex, name: WEATHER_BREAKDOWN_NAME }]
  };
}
function latestHistoryTag(messages) {
  for (let i = messages.length - 1;i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "assistant" || !message.__isChatHistory)
      continue;
    const content = typeof message.content === "string" ? message.content : message.content.flatMap((part) => "text" in part && typeof part.text === "string" ? [part.text] : []).join(`
`);
    const tag = extractLastWeatherTag(content);
    if (tag)
      return tag;
  }
  return null;
}
function injectWeatherInstruction(messages, instruction, state, options) {
  const firstSystemIndex = messages.findIndex((message) => message.role === "system");
  const messageIndex = firstSystemIndex >= 0 ? firstSystemIndex + 1 : 0;
  const nextMessages = [...messages];
  nextMessages.splice(messageIndex, 0, { role: "system", content: instruction });
  const breakdown = [{ messageIndex, name: WEATHER_INSTRUCTIONS_BREAKDOWN_NAME }];
  const tag = latestHistoryTag(messages);
  if (state && (state.source === "manual" || !tag || !hasSameStoryScene(normalizeWeatherTag(tag.attrs, state), state))) {
    breakdown.push({ messageIndex: nextMessages.length, name: WEATHER_BREAKDOWN_NAME });
    nextMessages.push({ role: "system", content: buildSceneInstruction(state, options) });
  }
  return { messages: nextMessages, breakdown };
}

// src/sidecar-extractor.ts
var SMART_SCENE_CUE_REGEX = /\b(morning|dawn|sunrise|noon|midday|afternoon|evening|dusk|sunset|night|midnight|tomorrow|yesterday|next day|hours? later|minutes? later|days? later|weeks? later|slept|woke|waking|rain|raining|storm|thunder|lightning|snow|snowing|fog|mist|wind|gale|breeze|hail|cloud|clouds|sunny|clear sky|sunlight|moonlight|moon|eclipse|aurora|blossom|petals|leaves|embers|ash|fireflies|sandstorm|meteor|rainbow|heat|cold|freezing|warm|chilly|outside|outdoors|inside|indoors|porch|balcony|canopy|cave|cavern|dungeon|underground|underwater|diving|submerged|train|carriage|car|ship|starship|orbit|space|cabin|window|festival|matsuri|carnival|fireworks|lanterns?|neon|nightclub|arcade|bazaar|market|tavern|pub|cafe|cathedral|temple|ruins|swamp|marsh|confetti|parade|spores|wisps|arcane|nebula|wildfire|monsoon|stepped out|stepped inside|walked into|arrived|reached|travel|departed|left the)\b/i;
function shouldRunSidecarExtraction(input) {
  if (input.force)
    return true;
  if (input.mode === "manual-only")
    return false;
  if (!input.hasExistingState)
    return true;
  if (input.mode === "every-turn")
    return true;
  if (input.mode === "every-n-turns") {
    const interval = Math.max(2, Math.floor(input.intervalTurns || 2));
    return input.assistantTurnsSinceLastSnapshot >= interval;
  }
  const assistantClean = stripWeatherStateTags(input.latestAssistantContent).trim();
  const userClean = stripWeatherStateTags(input.latestUserContent ?? "").trim();
  const combined = `${userClean}
${assistantClean}`;
  if (SMART_SCENE_CUE_REGEX.test(combined))
    return true;
  if (assistantClean.length >= 240)
    return true;
  if (input.assistantTurnsSinceLastSnapshot >= 4)
    return true;
  return false;
}
var MAX_TURN_CHARS = 2400;
function truncateTurnText(text, maxChars = MAX_TURN_CHARS) {
  const cleaned = stripWeatherStateTags(text).trim();
  if (cleaned.length <= maxChars)
    return cleaned;
  const head = Math.floor(maxChars * 0.4);
  const tail = maxChars - head - 5;
  return `${cleaned.slice(0, head).trimEnd()}
...
${cleaned.slice(-tail).trimStart()}`;
}
function buildSidecarSystemPrompt() {
  return [
    "You are a silent story-scene tracker for a weather and time HUD.",
    "Given the previous scene state and the latest story messages, output ONLY a single raw JSON object with the updated scene state.",
    "Do not wrap the JSON in markdown fences, explanations, or commentary.",
    "",
    "Rules:",
    "- Copy every previous field unchanged unless the latest story text clearly changes it.",
    '- If a previous state already exists with a non-empty forecast and nothing changed in the latest messages (including time), you may return {"unchanged": true}.',
    "- Treat date and time as story continuity, NOT real-world wall-clock time. Brief dialogue or quick actions keep the exact same time; only advance time for narrated waits, travel, sleep, or explicit time skips.",
    "- When no previous state exists, establish a plausible initial scene (location, date, time, condition, summary, temperature, intensity, wind, windDirection, palette, season, exposure, phenomenon, forecast) grounded in the narrative.",
    "- Always maintain a 3-day fictional forecast (up to 5 days) with real YYYY-MM-DD dates strictly after the current date, keeping existing future forecast entries unchanged unless the story alters them and rolling past days off when the date advances.",
    "- When the story date advances into a date already listed in the previous forecast, honor that forecasted condition, temperature, and summary unless the narrative explicitly establishes different weather.",
    "- Track exposure carefully: outdoor (open air), sheltered (porch/awning/veranda), canopy (under forest trees/pergola), indoor (inside a building/room), underground (cave/dungeon/cellar/tunnel), underwater (submerged/diving/reef), vehicle (inside a moving train/car/carriage/airship), space (inside a starship/space station viewport).",
    '- You may stack up to 3 active phenomena in `phenomena` (e.g. ["sky-lanterns", "fireworks", "festival-lights"] or ["neon-haze", "acid-rain"]), and set `biome` when the venue/district character is clear (e.g. festival, entertainment, market, tavern, cathedral, swamp, industrial, starship, coastal, forest, urban).',
    "",
    "JSON schema (omit unchanged fields if returning a delta, or include all fields):",
    "{",
    '  "location": "short place name",',
    '  "date": "YYYY-MM-DD",',
    '  "time": "h:mm AM/PM",',
    `  "condition": "${WEATHER_CONDITIONS.join(" | ")}",`,
    '  "summary": "brief atmospheric phrase (max 80 chars)",',
    '  "temperature": "integer + F or C (e.g. 64F or 18C)",',
    '  "intensity": 0.0 to 1.0,',
    '  "wind": "short wind description (e.g. still, light breeze, strong gusts)",',
    `  "windDirection": "${WEATHER_WIND_DIRECTIONS.join(" | ")}",`,
    `  "palette": "${WEATHER_PALETTES.join(" | ")}",`,
    `  "season": "${WEATHER_SEASONS.join(" | ")}",`,
    `  "exposure": "${WEATHER_EXPOSURES.join(" | ")}",`,
    `  "phenomena": ["up to 3 from: ${WEATHER_PHENOMENA.filter((p) => p !== "none").join(" | ")}"],`,
    `  "biome": "${SOUNDSCAPE_BIOME_OVERRIDES.join(" | ")}",`,
    '  "forecast": [{ "date": "YYYY-MM-DD", "condition": "rain", "temperature": "60F", "summary": "brief outlook" }]',
    "}"
  ].join(`
`);
}
function serializePreviousState(state) {
  if (!state)
    return "None (establish the initial scene from the story excerpt below).";
  return JSON.stringify({
    location: state.location,
    date: state.date,
    time: state.time,
    condition: state.condition,
    summary: state.summary,
    temperature: state.temperature,
    intensity: Number(state.intensity.toFixed(2)),
    wind: state.wind,
    windDirection: state.windDirection,
    palette: state.palette,
    season: state.season,
    exposure: state.exposure ?? "outdoor",
    phenomenon: state.phenomenon ?? "none",
    phenomena: getActivePhenomena(state),
    biome: state.biome ?? "auto",
    forecast: state.forecast.map((entry) => formatForecastEntry(entry))
  });
}
function buildSidecarExtractionMessages(previousState, recentTurns, options) {
  const worldConfig = options?.worldConfig ?? DEFAULT_WORLD_CONFIG;
  const locationMemory = options?.locationMemory ?? [];
  const formattedTurns = recentTurns.map((turn) => {
    const text = truncateTurnText(turn.content);
    if (!text)
      return null;
    const speaker = turn.name?.trim() || (turn.role === "user" ? "User" : "Assistant");
    return `[${speaker} (${turn.role})]
${text}`;
  }).filter((entry) => entry !== null);
  const worldContextLines = [];
  if (worldConfig.climateRule) {
    worldContextLines.push(`World climate rule (always obey): ${worldConfig.climateRule}`);
  }
  if (worldConfig.latitude < 0) {
    worldContextLines.push(`Hemisphere: Southern Hemisphere (${worldConfig.latitude}\xB0); Dec-Feb is summer and Jun-Aug is winter.`);
  } else if (Math.abs(worldConfig.latitude) >= 66) {
    worldContextLines.push(`Latitude: Polar region (${worldConfig.latitude}\xB0); expect polar day/night extremes by season.`);
  }
  const memoryHint = formatLocationMemoryHint(locationMemory);
  if (memoryHint) {
    worldContextLines.push(`Remembered locations in this chat: ${memoryHint}`);
  }
  const sections = [`Previous scene state:
${serializePreviousState(previousState)}`];
  if (worldContextLines.length > 0) {
    sections.push(`World context:
${worldContextLines.join(`
`)}`);
  }
  sections.push(`Latest story excerpt:
${formattedTurns.length > 0 ? formattedTurns.join(`

`) : "(empty)"}`, "Return ONLY the JSON object.");
  return [
    { role: "system", content: buildSidecarSystemPrompt() },
    { role: "user", content: sections.join(`

`) }
  ];
}
function flattenContent(value) {
  if (typeof value === "string")
    return value;
  if (Array.isArray(value)) {
    const parts = value.map((part) => {
      if (typeof part === "string")
        return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") {
        return part.text;
      }
      return "";
    }).filter(Boolean);
    return parts.length > 0 ? parts.join(`
`) : null;
  }
  return null;
}
function extractTextFromGenerationResult(raw) {
  if (typeof raw === "string")
    return raw;
  if (!raw || typeof raw !== "object")
    return null;
  const record = raw;
  const direct = flattenContent(record.content) ?? flattenContent(record.text) ?? flattenContent(record.output);
  if (direct !== null)
    return direct;
  if (record.message && typeof record.message === "object") {
    const msgContent = flattenContent(record.message.content);
    if (msgContent !== null)
      return msgContent;
  }
  if (Array.isArray(record.choices) && record.choices.length > 0) {
    const first = record.choices[0];
    if (first && typeof first === "object") {
      const choiceText = flattenContent(first.text) ?? (first.message && typeof first.message === "object" ? flattenContent(first.message.content) : null);
      if (choiceText !== null)
        return choiceText;
    }
  }
  if (record.result !== undefined) {
    return extractTextFromGenerationResult(record.result);
  }
  return null;
}
function extractJsonObject(rawText) {
  const withoutThinking = rawText.replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, "").trim();
  const unfenced = withoutThinking.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const tryParse = (candidate) => {
    try {
      const parsed = JSON.parse(candidate);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };
  const direct = tryParse(unfenced);
  if (direct)
    return direct;
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0;i < unfenced.length; i += 1) {
    const ch = unfenced[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") {
      if (depth === 0)
        start = i;
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        const parsed = tryParse(unfenced.slice(start, i + 1));
        if (parsed)
          return parsed;
        start = -1;
      }
    }
  }
  return null;
}
function parseSidecarExtractionResponse(rawResponse, previousState, updatedAt = Date.now(), latitude) {
  const text = extractTextFromGenerationResult(rawResponse);
  if (!text)
    return null;
  const parsed = extractJsonObject(text);
  if (!parsed)
    return null;
  if (parsed.unchanged === true && previousState) {
    return {
      ...previousState,
      updatedAt,
      source: "story"
    };
  }
  const cleaned = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (key === "unchanged" || value === null || value === undefined)
      continue;
    cleaned[key] = value;
  }
  if (Object.keys(cleaned).length === 0) {
    return previousState ? { ...previousState, updatedAt, source: "story" } : null;
  }
  const normalized = normalizeWeatherState({ ...cleaned, updatedAt, source: "story" }, previousState, latitude);
  const derived = seasonFromStoryDate(normalized.date, normalized.time, latitude);
  if (normalized.seasonOverride && normalized.seasonOverride === derived && !previousState?.seasonOverride) {
    normalized.seasonOverride = null;
  } else if (!normalized.seasonOverride && derived) {
    normalized.season = derived;
  }
  return normalized;
}

// src/tag-dedupe.ts
function buildTagDedupeKey(attrs) {
  const normalized = [];
  for (const key of Object.keys(attrs)) {
    const namespacedKey = key.trim().toLowerCase();
    if (!namespacedKey)
      continue;
    const value = typeof attrs[key] === "string" ? attrs[key].trim() : String(attrs[key] ?? "");
    normalized.push([namespacedKey, value]);
  }
  normalized.sort(([a, av], [b, bv]) => a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0);
  return JSON.stringify(normalized);
}

// src/time-stepper.ts
var MINUTE_MS = 60000;
var HOUR_MS = 60 * MINUTE_MS;
var DAY_MS3 = 24 * HOUR_MS;
function deriveSteppedPalette(condition, dateValue, timeValue, latitude) {
  if (condition === "storm")
    return "storm";
  if (condition === "fog")
    return "mist";
  if (condition === "snow")
    return "snow";
  return resolveSolarArc(dateValue, timeValue, latitude).phase;
}
function defaultSummaryForCondition(condition) {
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
function defaultIntensityForCondition(condition, fallback) {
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
function rollForecastForward(forecast, newDate, activeCondition, activeTemperature, activeSummary) {
  const kept = forecast.filter((entry) => isRealCalendarDate(entry.date) && entry.date > newDate).sort((a, b) => a.date.localeCompare(b.date));
  if (kept.length >= 3 || !isRealCalendarDate(newDate)) {
    return kept.slice(0, MAX_FORECAST_DAYS);
  }
  const baseMs = parseStoryDateTime(newDate, "12:00 PM");
  if (baseMs === null)
    return kept;
  const existingDates = new Set(kept.map((entry) => entry.date));
  const lastKnown = kept[kept.length - 1];
  const result = [...kept];
  for (let offset = 1;offset <= 5 && result.length < 3; offset += 1) {
    const candidateDate = formatUtcDate(baseMs + offset * DAY_MS3);
    if (existingDates.has(candidateDate))
      continue;
    existingDates.add(candidateDate);
    result.push({
      date: candidateDate,
      condition: lastKnown?.condition ?? activeCondition,
      temperature: lastKnown?.temperature || activeTemperature,
      summary: lastKnown?.summary || activeSummary || defaultSummaryForCondition(activeCondition)
    });
  }
  return result.sort((a, b) => a.date.localeCompare(b.date)).slice(0, MAX_FORECAST_DAYS);
}
function advanceWeatherStateByStep(state, step, worldConfig = DEFAULT_WORLD_CONFIG, now = Date.now()) {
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
      nextMs = currentMs + DAY_MS3;
      break;
    case "next-dawn": {
      const dawnHour = arc.sunriseHour !== null ? arc.sunriseHour : 6.5;
      const d = new Date(currentMs);
      const currentHour = d.getUTCHours() + d.getUTCMinutes() / 60;
      const targetDayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0);
      const targetOffsetMs = Math.round(dawnHour * HOUR_MS);
      nextMs = currentHour < dawnHour - 0.15 ? targetDayStart + targetOffsetMs : targetDayStart + DAY_MS3 + targetOffsetMs;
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
      if (matchedForecast.temperature)
        nextTemp = matchedForecast.temperature;
      if (matchedForecast.summary)
        nextSummary = matchedForecast.summary;
      nextIntensity = defaultIntensityForCondition(matchedForecast.condition, state.intensity);
    }
  }
  const nextPalette = deriveSteppedPalette(nextCondition, nextDate, nextTime, worldConfig.latitude);
  const derivedSeason = seasonFromStoryDate(nextDate, nextTime, worldConfig.latitude);
  const nextForecast = dateChanged ? rollForecastForward(state.forecast, nextDate, nextCondition, nextTemp, nextSummary) : state.forecast;
  return normalizeWeatherState({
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
    source: "manual"
  }, state, worldConfig.latitude);
}
function applyForecastDayToState(state, entry, worldConfig = DEFAULT_WORLD_CONFIG, now = Date.now()) {
  if (!isRealCalendarDate(entry.date))
    return state;
  const targetTime = parseStoryDateTime(entry.date, state.time) !== null ? state.time : "9:00 AM";
  const nextCondition = entry.condition;
  const nextTemp = entry.temperature || state.temperature;
  const nextSummary = entry.summary || defaultSummaryForCondition(nextCondition);
  const nextIntensity = defaultIntensityForCondition(nextCondition, state.intensity);
  const nextPalette = deriveSteppedPalette(nextCondition, entry.date, targetTime, worldConfig.latitude);
  const derivedSeason = seasonFromStoryDate(entry.date, targetTime, worldConfig.latitude);
  const nextForecast = rollForecastForward(state.forecast, entry.date, nextCondition, nextTemp, nextSummary);
  return normalizeWeatherState({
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
    source: "manual"
  }, state, worldConfig.latitude);
}

// src/version.ts
var EXTENSION_VERSION = "2.0.1";
var LUMI_STATE_CAPABILITIES = [
  "scene_location",
  "calendar_time",
  "weather_conditions",
  "manual_override",
  "forecast",
  "solar_time",
  "lunar_phase",
  "exposure",
  "phenomenon",
  "stacked_phenomena",
  "diurnal_atmosphere",
  "venue_biomes",
  "mood_palettes",
  "visual_tags",
  "ambient_audio",
  "multi_track_mixer",
  "interactive_fx",
  "world_calendar",
  "climate_rules",
  "almanac",
  "sensory_cues",
  "granular_macros"
];

// src/backend.ts
var PREFS_FILE = "weather_prefs.json";
var WEATHER_REVISION_VAR = "lumi_weather_state_revision_v1";
var WEATHER_FORMAT_MACROS = ["story_weather_format", "weather_format"];
var WEATHER_TRACKER_MACROS = ["story_weather_tracker", "weather_tracker", "story_weather"];
var WEATHER_STATE_MACROS = ["story_weather_state", "weather_state"];
var WEATHER_VISUAL_TAGS_MACROS = ["story_weather_visual_tags", "weather_visual_tags"];
var GRANULAR_WEATHER_MACROS = [
  { name: "weather_location", description: "Current LumiWeather scene location" },
  { name: "weather_date", description: "Current LumiWeather story date (formatted in active calendar)" },
  { name: "weather_time", description: "Current LumiWeather story time" },
  { name: "weather_condition", description: "Current LumiWeather weather condition" },
  { name: "weather_summary", description: "Current LumiWeather scene summary phrase" },
  { name: "weather_temp", description: "Current LumiWeather temperature in preferred unit" },
  { name: "weather_season", description: "Current LumiWeather story season" },
  { name: "weather_exposure", description: "Current LumiWeather spatial exposure (outdoor, indoor, etc.)" },
  { name: "weather_phenomenon", description: "Current LumiWeather primary atmospheric phenomenon" },
  { name: "weather_phenomena", description: "All stacked LumiWeather atmospheric phenomena (comma-separated)" },
  { name: "weather_biome", description: "Current LumiWeather venue/world biome" },
  { name: "weather_phase", description: "Current LumiWeather diurnal phase (dawn, day, dusk, night)" },
  { name: "weather_moon", description: "Current LumiWeather lunar phase and illumination" },
  { name: "weather_forecast", description: "Current LumiWeather multi-day forecast strip" },
  { name: "weather_sunrise", description: "Computed sunrise time for the story date and latitude" },
  { name: "weather_sunset", description: "Computed sunset time for the story date and latitude" },
  { name: "weather_days_elapsed", description: "Story days elapsed since the first tracked weather scene" }
];
var TAG_DEDUPE_TTL_MS = 10 * 60 * 1000;
var HISTORY_RECONCILE_DELAY_MS = 150;
var sessions = new Map;
var processedTags = new Map;
var historyReconcileTimers = new Map;
var operationQueues = new Map;
var activeExtractions = new Map;
var suppressedMetadataEdits = new Map;
var previousStatesByChat = new Map;
var almanacMetaByChat = new Map;
var METADATA_EDIT_SUPPRESS_MS = 2500;
var SIDECAR_TIMEOUT_MS = 25000;
var AUDIO_SAMPLE_PATHS = {
  coastal_surf: "audio/coastal_surf.mp3",
  brook: "audio/brook.mp3",
  hearth: "audio/hearth.mp3",
  gulls: "audio/gulls.mp3",
  foghorn: "audio/foghorn.mp3",
  rain_light: "audio/rain_light.mp3",
  rain_heavy: "audio/rain_heavy.mp3",
  rain_window: "audio/rain_window.mp3",
  wind_gale: "audio/wind_gale.mp3",
  night_meadow: "audio/night_meadow.mp3",
  underwater_current: "audio/underwater_current.mp3",
  train_cabin: "audio/train_cabin.mp3",
  thunder_distant: "audio/thunder_distant.mp3",
  festival_crowd: "audio/festival_crowd.mp3",
  nightlife_pulse: "audio/nightlife_pulse.mp3",
  tavern_ambience: "audio/tavern_ambience.mp3",
  market_plaza: "audio/market_plaza.mp3",
  starship_hull: "audio/starship_hull.mp3",
  swamp_night: "audio/swamp_night.mp3",
  cathedral_draft: "audio/cathedral_draft.mp3",
  industrial_hum: "audio/industrial_hum.mp3"
};
var MAX_CUSTOM_TRACK_BYTES = 6 * 1024 * 1024;
var BASE64_PAYLOAD_RE = /^[A-Za-z0-9+/]+={0,2}$/;
function resolveTrackSlot(slot) {
  return slot === 1 ? 1 : slot === 2 ? 2 : 0;
}
function customTrackStoragePath(chatId, slot = 0) {
  const safe = chatId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  return slot === 0 ? `custom_tracks/${safe}.b64` : `custom_tracks/${safe}_slot${slot}.b64`;
}
function estimateBase64ByteLength(cleaned) {
  if (!cleaned || cleaned.length % 4 !== 0 || !BASE64_PAYLOAD_RE.test(cleaned))
    return 0;
  const padding = cleaned.endsWith("==") ? 2 : cleaned.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor(cleaned.length * 3 / 4) - padding);
}
async function loadCustomTracksConfig(chatId) {
  const rawMulti = await spindle.variables.local.get(chatId, WEATHER_CUSTOM_TRACKS_VAR);
  if (rawMulti) {
    try {
      return normalizeCustomAmbientTracks(JSON.parse(rawMulti));
    } catch {}
  }
  const rawLegacy = await spindle.variables.local.get(chatId, WEATHER_CUSTOM_TRACK_VAR);
  if (!rawLegacy)
    return [null, null, null];
  try {
    return normalizeCustomAmbientTracks(JSON.parse(rawLegacy));
  } catch {
    return [null, null, null];
  }
}
async function saveCustomTracksConfig(chatId, tracks) {
  await spindle.variables.local.set(chatId, WEATHER_CUSTOM_TRACKS_VAR, JSON.stringify(tracks));
  if (tracks[0]) {
    await spindle.variables.local.set(chatId, WEATHER_CUSTOM_TRACK_VAR, JSON.stringify(tracks[0]));
  } else {
    await spindle.variables.local.delete(chatId, WEATHER_CUSTOM_TRACK_VAR);
  }
}
async function loadCustomTrackAudioBase64(chatId, slot = 0) {
  if (typeof spindle.storage?.read !== "function")
    return null;
  try {
    const encoded = await spindle.storage.read(customTrackStoragePath(chatId, slot));
    const trimmed = typeof encoded === "string" ? encoded.trim() : "";
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}
async function loadAudioSampleBase64(key) {
  const storagePath = AUDIO_SAMPLE_PATHS[key];
  if (!storagePath || typeof spindle.storage?.readBinary !== "function")
    return null;
  try {
    const bytes = await spindle.storage.readBinary(storagePath);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0)
      return null;
    return Buffer.from(bytes).toString("base64");
  } catch {
    return null;
  }
}
function extractUserId(payload) {
  if (!payload || typeof payload !== "object")
    return null;
  const value = payload;
  const candidates = [value.userId, value.user_id];
  const found = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
  return typeof found === "string" ? found : null;
}
function resolveUsersForChat(chatId, explicitUserId) {
  if (explicitUserId)
    return [explicitUserId];
  const matched = [...sessions.entries()].filter(([, session]) => session.activeChatId === chatId).map(([userId]) => userId);
  if (matched.length > 0)
    return matched;
  return sessions.size === 1 ? [...sessions.keys()] : [];
}
function cancelActiveExtraction(chatId) {
  const controller = activeExtractions.get(chatId);
  if (!controller)
    return;
  activeExtractions.delete(chatId);
  try {
    controller.abort();
  } catch {}
}
function isSuppressedMetadataEdit(chatId, messageId) {
  if (!messageId)
    return false;
  const key = `${chatId}:${messageId}`;
  const expiresAt = suppressedMetadataEdits.get(key);
  if (!expiresAt)
    return false;
  if (Date.now() > expiresAt) {
    suppressedMetadataEdits.delete(key);
    return false;
  }
  suppressedMetadataEdits.delete(key);
  return true;
}
async function listConnectionProfiles(userId) {
  if (typeof spindle.connections?.list !== "function")
    return [];
  try {
    const rawProfiles = await spindle.connections.list(userId);
    if (!Array.isArray(rawProfiles))
      return [];
    return rawProfiles.map((profile) => ({
      id: profile.id,
      name: profile.name || profile.model || profile.id,
      provider: profile.provider || "",
      model: profile.model || "",
      isDefault: Boolean(profile.is_default)
    }));
  } catch (error) {
    spindle.log.warn(`LumiWeather could not list connection profiles: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
}
async function pushConnections(userId) {
  const profiles = await listConnectionProfiles(userId);
  send(userId, { type: "connections", profiles });
}
async function runSerialized(key, operation) {
  const previous = operationQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(operation);
  operationQueues.set(key, next);
  try {
    return await next;
  } finally {
    if (operationQueues.get(key) === next)
      operationQueues.delete(key);
  }
}
function getSession(userId) {
  const existing = sessions.get(userId);
  if (existing)
    return existing;
  const next = { activeChatId: null, activeChatRequest: 0 };
  sessions.set(userId, next);
  return next;
}
function pruneProcessedTags(now = Date.now()) {
  for (const [key, tag] of processedTags) {
    if (now - tag.timestamp > TAG_DEDUPE_TTL_MS)
      processedTags.delete(key);
  }
}
function clearProcessedChatTags(chatId) {
  for (const [key, tag] of processedTags) {
    if (tag.chatId === chatId)
      processedTags.delete(key);
  }
}
function rememberHistoryTags(userId, chatId, messages) {
  pruneProcessedTags();
  for (const message of messages) {
    const role = message.role ?? (message.is_user ? "user" : "assistant");
    if (role !== "assistant" || !message.id || typeof message.content !== "string")
      continue;
    const tag = extractLastWeatherTag(message.content);
    if (!tag)
      continue;
    processedTags.set(JSON.stringify([userId, chatId, message.id]), {
      attrs: buildTagDedupeKey(tag.attrs),
      timestamp: Date.now(),
      chatId
    });
  }
}
function pushMacroValues() {
  const formatValue = buildWeatherTagExample();
  const trackerValue = buildTrackerMacro();
  const stateValue = buildStaticStateMacro();
  for (const macroName of WEATHER_FORMAT_MACROS)
    spindle.updateMacroValue(macroName, formatValue);
  for (const macroName of WEATHER_TRACKER_MACROS)
    spindle.updateMacroValue(macroName, trackerValue);
  for (const macroName of WEATHER_STATE_MACROS)
    spindle.updateMacroValue(macroName, stateValue);
  for (const macroName of WEATHER_VISUAL_TAGS_MACROS)
    spindle.updateMacroValue(macroName, "");
  for (const { name } of GRANULAR_WEATHER_MACROS)
    spindle.updateMacroValue(name, "");
}
function updateGranularMacros(state, worldConfig, daysElapsed, firstStoryDate, tempUnit = "fahrenheit") {
  if (!state) {
    for (const { name } of GRANULAR_WEATHER_MACROS)
      spindle.updateMacroValue(name, "");
    return;
  }
  const lunar = resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays);
  const arc = resolveSolarArc(state.date, state.time, worldConfig.latitude);
  const displayDate = formatWorldDate(state.date, worldConfig, firstStoryDate);
  const values = {
    weather_location: state.location,
    weather_date: displayDate,
    weather_time: state.time,
    weather_condition: state.condition,
    weather_summary: state.summary,
    weather_temp: formatTemperatureForUnit(state.temperature, tempUnit),
    weather_season: state.season,
    weather_exposure: state.exposure ?? "outdoor",
    weather_phenomenon: state.phenomenon ?? "none",
    weather_phenomena: getActivePhenomena(state).join(", ") || "none",
    weather_biome: state.biome ?? "auto",
    weather_phase: resolveDiurnalState(state.palette, state.date, state.time, worldConfig.latitude).phase,
    weather_moon: `${lunar.label} (${Math.round(lunar.illumination * 100)}%)`,
    weather_forecast: state.forecast.map(formatForecastEntry).join(" | "),
    weather_sunrise: formatSolarHour(arc.sunriseHour, arc.polar),
    weather_sunset: formatSolarHour(arc.sunsetHour, arc.polar),
    weather_days_elapsed: String(daysElapsed)
  };
  for (const [name, value] of Object.entries(values)) {
    spindle.updateMacroValue(name, value);
  }
}
function extractChatId(payload) {
  if (!payload || typeof payload !== "object")
    return null;
  const value = payload;
  const nestedChat = value.chat && typeof value.chat === "object" ? value.chat : null;
  const candidates = [value.chatId, value.chat_id, nestedChat?.id];
  const chatId = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
  return typeof chatId === "string" ? chatId : null;
}
function send(userId, message) {
  spindle.sendToFrontend(message, userId);
}
async function loadPrefs(userId) {
  try {
    const stored = await spindle.userStorage.getJson(PREFS_FILE, {
      userId,
      fallback: DEFAULT_PREFS
    });
    return normalizePrefs(stored);
  } catch {
    return normalizePrefs(DEFAULT_PREFS);
  }
}
async function savePrefs(userId, prefs) {
  await spindle.userStorage.setJson(PREFS_FILE, prefs, { userId });
}
async function loadStoryWeatherState(chatId) {
  const raw = await spindle.variables.local.get(chatId, WEATHER_STATE_VAR);
  if (!raw)
    return null;
  try {
    return normalizeStoredWeatherState(JSON.parse(raw));
  } catch {
    return null;
  }
}
async function saveStoryWeatherState(chatId, state) {
  await spindle.variables.local.set(chatId, WEATHER_STATE_VAR, JSON.stringify(state));
}
async function clearStoryWeatherState(chatId) {
  await spindle.variables.local.delete(chatId, WEATHER_STATE_VAR);
}
async function loadManualWeatherState(chatId) {
  const raw = await spindle.variables.local.get(chatId, WEATHER_MANUAL_STATE_VAR);
  if (!raw)
    return null;
  try {
    return normalizeStoredWeatherState(JSON.parse(raw));
  } catch {
    return null;
  }
}
async function saveManualWeatherState(chatId, state) {
  await spindle.variables.local.set(chatId, WEATHER_MANUAL_STATE_VAR, JSON.stringify(state));
}
async function clearManualWeatherState(chatId) {
  await spindle.variables.local.delete(chatId, WEATHER_MANUAL_STATE_VAR);
}
async function loadEffectiveWeatherState(chatId) {
  const storyState = await loadStoryWeatherState(chatId);
  const manualState = await loadManualWeatherState(chatId);
  return selectEffectiveWeatherState(storyState, manualState);
}
async function loadWorldConfig(chatId) {
  const raw = await spindle.variables.local.get(chatId, WEATHER_WORLD_CONFIG_VAR);
  if (!raw)
    return { ...DEFAULT_WORLD_CONFIG, fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths] };
  try {
    return normalizeWorldConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_WORLD_CONFIG, fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths] };
  }
}
async function saveWorldConfig(chatId, config) {
  await spindle.variables.local.set(chatId, WEATHER_WORLD_CONFIG_VAR, JSON.stringify(config));
}
async function loadLocationMemory(chatId) {
  const raw = await spindle.variables.local.get(chatId, WEATHER_LOCATION_MEMORY_VAR);
  if (!raw)
    return [];
  try {
    return normalizeLocationMemory(JSON.parse(raw));
  } catch {
    return [];
  }
}
async function saveLocationMemory(chatId, memory) {
  await spindle.variables.local.set(chatId, WEATHER_LOCATION_MEMORY_VAR, JSON.stringify(memory));
}
async function recordLocationForChat(chatId, state) {
  const existing = await loadLocationMemory(chatId);
  const next = recordLocationClimate(existing, state);
  if (JSON.stringify(next) !== JSON.stringify(existing)) {
    await saveLocationMemory(chatId, next);
  }
  return next;
}
async function loadWeatherRevision(chatId) {
  const raw = await spindle.variables.local.get(chatId, WEATHER_REVISION_VAR);
  if (!raw)
    return 0;
  try {
    const parsed = JSON.parse(raw);
    const revision = Number(parsed?.revision);
    return Number.isFinite(revision) ? Math.max(0, Math.round(revision)) : 0;
  } catch {
    return 0;
  }
}
async function bumpWeatherRevision(chatId) {
  const current = await loadWeatherRevision(chatId);
  const revision = Math.max(Date.now(), current + 1);
  await spindle.variables.local.set(chatId, WEATHER_REVISION_VAR, JSON.stringify({ schemaVersion: 1, revision }));
  return revision;
}
async function publishWeatherState(chatId, state, revision, userId, activeChatRequest) {
  const resolvedState = chatId ? state === undefined ? await loadEffectiveWeatherState(chatId) : state : null;
  const storedRevision = chatId ? revision ?? await loadWeatherRevision(chatId) : 0;
  const resolvedRevision = storedRevision || resolvedState?.updatedAt || 0;
  const worldConfig = chatId ? await loadWorldConfig(chatId) : DEFAULT_WORLD_CONFIG;
  const almanacMeta = chatId ? almanacMetaByChat.get(chatId) : undefined;
  const daysElapsed = almanacMeta?.daysElapsed ?? 0;
  const firstStoryDate = almanacMeta?.firstDate ?? null;
  let tempUnit = "fahrenheit";
  if (userId !== undefined) {
    const session = getSession(userId);
    if (session.activeChatId !== chatId)
      return;
    if (activeChatRequest !== undefined && session.activeChatRequest !== activeChatRequest)
      return;
    try {
      tempUnit = (await loadPrefs(userId)).temperatureUnit;
    } catch {}
  }
  const visualTags = buildWeatherVisualTags(resolvedState);
  for (const macroName of WEATHER_VISUAL_TAGS_MACROS) {
    spindle.updateMacroValue(macroName, visualTags);
  }
  updateGranularMacros(resolvedState, worldConfig, daysElapsed, firstStoryDate, tempUnit);
  spindle.rpcPool.sync("state.current", makeWeatherLumiStateSnapshot(chatId, resolvedState, resolvedRevision, EXTENSION_VERSION, Date.now(), worldConfig, daysElapsed, firstStoryDate), { requires: [] });
}
async function reconcileStoryWeatherState(userId, chatId, notifyFrontend = true, history) {
  const previousStory = await loadStoryWeatherState(chatId);
  const messages = history ?? await spindle.chat.getMessages(chatId);
  const worldConfig = await loadWorldConfig(chatId);
  const almanac = buildWeatherAlmanac(messages, worldConfig);
  almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
  const rebuiltStory = rebuildStoryWeatherState(messages, previousStory?.updatedAt);
  const unchanged = hasSameStoryScene(previousStory, rebuiltStory) && previousStory?.updatedAt === rebuiltStory?.updatedAt;
  const nextStory = unchanged ? previousStory : rebuiltStory;
  const changed = nextStory !== previousStory;
  if (changed) {
    if (previousStory)
      previousStatesByChat.set(chatId, previousStory);
    if (nextStory)
      await saveStoryWeatherState(chatId, nextStory);
    else
      await clearStoryWeatherState(chatId);
    clearProcessedChatTags(chatId);
  }
  const effective = await loadManualWeatherState(chatId) ?? nextStory;
  const revision = changed ? await bumpWeatherRevision(chatId) : await loadWeatherRevision(chatId);
  rememberHistoryTags(userId, chatId, messages);
  if (notifyFrontend) {
    await publishWeatherState(chatId, effective, revision, userId);
    if (getSession(userId).activeChatId === chatId) {
      send(userId, { type: "almanac", chatId, almanac });
      send(userId, { type: "active_chat_state", chatId, state: effective });
    }
  }
  return effective;
}
function scheduleStoryWeatherReconcile(userId, chatId) {
  const key = `${userId}:${chatId}`;
  const existing = historyReconcileTimers.get(key);
  if (existing)
    clearTimeout(existing);
  historyReconcileTimers.set(key, setTimeout(() => {
    historyReconcileTimers.delete(key);
    runSerialized(`chat:${chatId}`, () => reconcileStoryWeatherState(userId, chatId)).catch((error) => {
      spindle.log.warn(`LumiWeather history reconciliation failed: ${error instanceof Error ? error.message : String(error)}`);
    });
  }, HISTORY_RECONCILE_DELAY_MS));
}
async function resolveActiveChatId(userId, candidate) {
  const session = getSession(userId);
  if (typeof candidate === "string" && candidate.trim()) {
    session.activeChatId = candidate;
    return candidate;
  }
  if (candidate === null) {
    session.activeChatId = null;
    return null;
  }
  if (session.activeChatId)
    return session.activeChatId;
  try {
    const activeChatRequest = session.activeChatRequest;
    const active = await spindle.chats.getActive(userId);
    if (session.activeChatRequest !== activeChatRequest)
      return session.activeChatId;
    session.activeChatId = active?.id ?? null;
    return session.activeChatId;
  } catch {
    return null;
  }
}
async function resolveWeatherEditChatId(userId, candidate) {
  if (typeof candidate === "string" && candidate.trim())
    return candidate;
  if (candidate === null)
    return null;
  return resolveActiveChatId(userId);
}
async function pushActiveChatState(userId, explicitChatId, requestId) {
  const session = getSession(userId);
  const activeChatRequest = ++session.activeChatRequest;
  const chatId = await resolveActiveChatId(userId, explicitChatId);
  if (session.activeChatRequest !== activeChatRequest)
    return;
  if (!chatId) {
    await publishWeatherState(null, null, 0, userId, activeChatRequest);
    send(userId, {
      type: "world_config",
      chatId: null,
      config: { ...DEFAULT_WORLD_CONFIG, fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths] },
      locationMemory: []
    });
    send(userId, {
      type: "almanac",
      chatId: null,
      almanac: { entries: [], daysElapsed: 0, firstDate: null, locationsVisited: [] }
    });
    send(userId, { type: "custom_track_config", chatId: null, track: null });
    send(userId, { type: "active_chat_state", chatId: null, state: null, requestId });
    return;
  }
  await runSerialized(`chat:${chatId}`, async () => {
    let state;
    let messages = [];
    try {
      messages = await spindle.chat.getMessages(chatId);
      state = await reconcileStoryWeatherState(userId, chatId, false, messages);
    } catch (error) {
      spindle.log.warn(`LumiWeather could not verify chat history: ${error instanceof Error ? error.message : String(error)}`);
      state = await loadEffectiveWeatherState(chatId);
    }
    const worldConfig = await loadWorldConfig(chatId);
    const locationMemory = await loadLocationMemory(chatId);
    const customTracks = await loadCustomTracksConfig(chatId);
    const almanac = buildWeatherAlmanac(messages, worldConfig);
    almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
    await publishWeatherState(chatId, state, undefined, userId, activeChatRequest);
    if (session.activeChatRequest !== activeChatRequest || session.activeChatId !== chatId)
      return;
    send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory });
    send(userId, { type: "almanac", chatId, almanac });
    send(userId, { type: "custom_track_config", chatId, track: customTracks[0] ?? null, tracks: customTracks });
    send(userId, {
      type: "active_chat_state",
      chatId,
      state,
      requestId
    });
  });
}
spindle.frontendCapabilities?.declare("message_tag_interceptor");
spindle.rpcPool.sync("contract.v1", {
  schemaVersion: 1,
  protocol: "lumi_state.v1",
  extension: "lumi_weather",
  extensionVersion: EXTENSION_VERSION,
  capabilities: [...LUMI_STATE_CAPABILITIES],
  endpoints: { public: "lumi_weather.state.current" },
  channels: [{
    endpoint: "lumi_weather.state.current",
    schema: "lumi_state.snapshot.v1",
    visibility: "public",
    requires: [],
    mode: "sync"
  }]
}, { requires: [] });
publishWeatherState(null);
for (const name of WEATHER_FORMAT_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Example weather-state tag format",
    returnType: "string",
    handler: ""
  });
}
for (const name of WEATHER_TRACKER_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Weather HUD scene tracking instructions",
    returnType: "string",
    handler: ""
  });
}
for (const name of WEATHER_STATE_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Current LumiWeather scene state summary",
    returnType: "string",
    handler: ""
  });
}
for (const name of WEATHER_VISUAL_TAGS_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description: "Comma-separated visual art descriptors for the active weather scene",
    returnType: "string",
    handler: ""
  });
}
for (const { name, description } of GRANULAR_WEATHER_MACROS) {
  spindle.registerMacro({
    name,
    category: "extension:lumiweather",
    description,
    returnType: "string",
    handler: ""
  });
}
pushMacroValues();
function notifyExtractionStatus(chatId, status, userIds, detail) {
  for (const uid of userIds) {
    if (getSession(uid).activeChatId === chatId) {
      send(uid, { type: "extraction_status", chatId, status, detail });
    }
  }
}
async function extractWeatherForChat(options) {
  const { chatId, targetMessageId, fallbackContent, generationType, force = false } = options;
  if (typeof spindle.generate?.quiet !== "function")
    return null;
  const userIds = resolveUsersForChat(chatId, options.userId);
  const primaryUserId = options.userId ?? userIds[0];
  const prefs = await loadPrefs(primaryUserId ?? "");
  if (!force && (prefs.trackingMode ?? "sidecar") !== "sidecar")
    return null;
  cancelActiveExtraction(chatId);
  const controller = new AbortController;
  activeExtractions.set(chatId, controller);
  const timeout = setTimeout(() => {
    try {
      controller.abort();
    } catch {}
  }, SIDECAR_TIMEOUT_MS);
  try {
    const rawMessages = await spindle.chat.getMessages(chatId);
    if (controller.signal.aborted || activeExtractions.get(chatId) !== controller)
      return null;
    const ordered = rawMessages.map((entry, originalIndex) => ({ entry, originalIndex })).sort((left, right) => {
      const leftIndex = Number.isFinite(left.entry.index_in_chat) ? left.entry.index_in_chat : left.originalIndex;
      const rightIndex = Number.isFinite(right.entry.index_in_chat) ? right.entry.index_in_chat : right.originalIndex;
      return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
    }).map(({ entry }) => entry);
    let targetIndex = -1;
    if (targetMessageId) {
      targetIndex = ordered.findIndex((entry) => entry.id === targetMessageId);
    }
    if (targetIndex < 0) {
      for (let i = ordered.length - 1;i >= 0; i -= 1) {
        const entry = ordered[i];
        const role = entry.role ?? (entry.is_user ? "user" : "assistant");
        if (role === "assistant") {
          targetIndex = i;
          break;
        }
      }
    }
    if (targetIndex < 0)
      return null;
    const targetMessage = ordered[targetIndex];
    const targetContent = typeof targetMessage.content === "string" && targetMessage.content.trim() ? targetMessage.content : fallbackContent ?? "";
    if (!force && targetContent && extractLastWeatherTag(targetContent)) {
      return null;
    }
    const messagesBeforeTarget = ordered.slice(0, targetIndex);
    const priorFromHistory = rebuildStoryWeatherState(messagesBeforeTarget);
    const isRewrite = generationType === "swipe" || generationType === "regenerate";
    const previousState = priorFromHistory ?? (!isRewrite ? await loadStoryWeatherState(chatId) : null);
    let assistantTurnsSinceLastSnapshot = 1;
    for (let i = targetIndex - 1;i >= 0; i -= 1) {
      const entry = ordered[i];
      const role = entry.role ?? (entry.is_user ? "user" : "assistant");
      if (role !== "assistant")
        continue;
      if (extractMessageWeatherMetadata(entry) || typeof entry.content === "string" && extractLastWeatherTag(entry.content)) {
        break;
      }
      assistantTurnsSinceLastSnapshot += 1;
    }
    let latestUserContent = "";
    for (let i = targetIndex - 1;i >= 0; i -= 1) {
      const entry = ordered[i];
      const role = entry.role ?? (entry.is_user ? "user" : "assistant");
      if (role === "user" && typeof entry.content === "string") {
        latestUserContent = entry.content;
        break;
      }
    }
    const shouldRun = shouldRunSidecarExtraction({
      mode: prefs.sidecarTriggerMode ?? "every-turn",
      intervalTurns: prefs.sidecarIntervalTurns ?? 2,
      force,
      hasExistingState: previousState !== null,
      assistantTurnsSinceLastSnapshot,
      latestAssistantContent: targetContent,
      latestUserContent
    });
    if (!shouldRun) {
      return null;
    }
    const recentTurns = [];
    for (let i = Math.max(0, targetIndex - 2);i <= targetIndex; i += 1) {
      const entry = ordered[i];
      const role = entry.role ?? (entry.is_user ? "user" : "assistant");
      if (role !== "user" && role !== "assistant")
        continue;
      const content = i === targetIndex ? targetContent : typeof entry.content === "string" ? entry.content : "";
      if (!content.trim())
        continue;
      recentTurns.push({ role, name: entry.name, content });
    }
    if (recentTurns.length === 0)
      return null;
    const worldConfig = await loadWorldConfig(chatId);
    const locationMemory = await loadLocationMemory(chatId);
    notifyExtractionStatus(chatId, "running", userIds);
    const parameters = { temperature: 0.1, max_tokens: 450 };
    if (prefs.sidecarModel) {
      parameters.model = prefs.sidecarModel;
    }
    const rawResult = await spindle.generate.quiet({
      type: "quiet",
      messages: buildSidecarExtractionMessages(previousState, recentTurns, {
        worldConfig,
        locationMemory
      }),
      connection_id: prefs.sidecarConnectionId || undefined,
      reasoning: { source: "off" },
      parameters,
      userId: primaryUserId || undefined,
      signal: controller.signal
    });
    if (controller.signal.aborted || activeExtractions.get(chatId) !== controller)
      return null;
    const messageTimestamp = resolveMessageTimestamp(targetMessage) ?? Date.now();
    const extracted = parseSidecarExtractionResponse(rawResult, previousState, messageTimestamp, worldConfig.latitude);
    if (!extracted) {
      spindle.log.warn("LumiWeather sidecar returned an unparseable response; keeping previous scene state.");
      notifyExtractionStatus(chatId, "error", userIds, "Could not parse sidecar response");
      return null;
    }
    let finalEffective = null;
    await runSerialized(`chat:${chatId}`, async () => {
      if (controller.signal.aborted || activeExtractions.get(chatId) !== controller)
        return;
      if (targetMessage.id && typeof spindle.chat?.updateMessage === "function") {
        try {
          const nextMetadata = buildMessageWeatherMetadata(targetMessage.metadata, targetMessage.swipe_id, extracted);
          suppressedMetadataEdits.set(`${chatId}:${targetMessage.id}`, Date.now() + METADATA_EDIT_SUPPRESS_MS);
          await spindle.chat.updateMessage(chatId, targetMessage.id, {
            metadata: nextMetadata,
            skipChunkRebuild: true
          });
          targetMessage.metadata = nextMetadata;
        } catch (error) {
          suppressedMetadataEdits.delete(`${chatId}:${targetMessage.id}`);
          spindle.log.warn(`LumiWeather could not save per-message metadata: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      const previousStored = await loadStoryWeatherState(chatId);
      const changed = !hasSameStoryScene(previousStored, extracted) || previousStored?.updatedAt !== extracted.updatedAt;
      if (changed) {
        if (previousStored)
          previousStatesByChat.set(chatId, previousStored);
        await saveStoryWeatherState(chatId, extracted);
      }
      const nextLocationMemory = await recordLocationForChat(chatId, extracted);
      const almanac = buildWeatherAlmanac(ordered, worldConfig);
      almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
      const revision = changed ? await bumpWeatherRevision(chatId) : await loadWeatherRevision(chatId);
      const effective = await loadManualWeatherState(chatId) ?? extracted;
      finalEffective = effective;
      if (userIds.length > 0) {
        for (const uid of userIds) {
          await publishWeatherState(chatId, effective, revision, uid);
          if (getSession(uid).activeChatId === chatId) {
            send(uid, { type: "world_config", chatId, config: worldConfig, locationMemory: nextLocationMemory });
            send(uid, { type: "almanac", chatId, almanac });
            send(uid, { type: "weather_state", chatId, state: effective });
          }
        }
      } else {
        await publishWeatherState(chatId, effective, revision);
      }
      notifyExtractionStatus(chatId, "idle", userIds);
    });
    return finalEffective;
  } catch (error) {
    if (controller.signal.aborted || error instanceof Error && error.name === "AbortError") {
      notifyExtractionStatus(chatId, "idle", userIds);
      return null;
    }
    const reason = error instanceof Error ? error.message : String(error);
    spindle.log.warn(`LumiWeather sidecar extraction failed: ${reason}`);
    notifyExtractionStatus(chatId, "error", userIds, reason);
    return null;
  } finally {
    clearTimeout(timeout);
    if (activeExtractions.get(chatId) === controller) {
      activeExtractions.delete(chatId);
    }
  }
}
async function migrateChatTags(userId, chatId) {
  if (typeof spindle.chat?.updateMessage !== "function") {
    send(userId, {
      type: "migration_result",
      chatId,
      status: "error",
      detail: "Enable the Chat Mutation permission to migrate legacy weather tags."
    });
    return;
  }
  cancelActiveExtraction(chatId);
  send(userId, { type: "migration_result", chatId, status: "running" });
  try {
    await runSerialized(`chat:${chatId}`, async () => {
      const messages = await spindle.chat.getMessages(chatId);
      const plan = planWeatherTagMigration(messages);
      if (plan.patches.length === 0) {
        send(userId, {
          type: "migration_result",
          chatId,
          status: "done",
          migratedMessages: 0,
          tagsRemoved: 0
        });
        return;
      }
      for (const patch of plan.patches) {
        const suppressKey = `${chatId}:${patch.messageId}`;
        suppressedMetadataEdits.set(suppressKey, Date.now() + METADATA_EDIT_SUPPRESS_MS);
        try {
          await spindle.chat.updateMessage(chatId, patch.messageId, {
            content: patch.content,
            ...patch.swipes ? { swipes: patch.swipes } : {},
            metadata: patch.metadata,
            skipChunkRebuild: true
          });
        } catch (error) {
          suppressedMetadataEdits.delete(suppressKey);
          throw error;
        }
      }
      clearProcessedChatTags(chatId);
      const previousStored = await loadStoryWeatherState(chatId);
      if (plan.finalState) {
        const changed = !hasSameStoryScene(previousStored, plan.finalState) || previousStored?.updatedAt !== plan.finalState.updatedAt;
        if (changed) {
          await saveStoryWeatherState(chatId, plan.finalState);
        }
        const revision = changed ? await bumpWeatherRevision(chatId) : await loadWeatherRevision(chatId);
        const effective = await loadManualWeatherState(chatId) ?? plan.finalState;
        await publishWeatherState(chatId, effective, revision, userId);
        if (getSession(userId).activeChatId === chatId) {
          send(userId, { type: "weather_state", chatId, state: effective });
        }
      }
      send(userId, {
        type: "migration_result",
        chatId,
        status: "done",
        migratedMessages: plan.migratedMessages,
        tagsRemoved: plan.tagsRemoved
      });
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    spindle.log.warn(`LumiWeather tag migration failed: ${detail}`);
    send(userId, { type: "migration_result", chatId, status: "error", detail });
  }
}
spindle.registerInterceptor(async (messages, context) => {
  const chatId = extractChatId(context);
  const state = chatId ? await loadEffectiveWeatherState(chatId) : null;
  const userId = extractUserId(context) ?? (chatId ? resolveUsersForChat(chatId)[0] : undefined);
  const prefs = await loadPrefs(userId ?? "");
  const worldConfig = chatId ? await loadWorldConfig(chatId) : DEFAULT_WORLD_CONFIG;
  const previousState = chatId ? previousStatesByChat.get(chatId) ?? null : null;
  const firstStoryDate = chatId ? almanacMetaByChat.get(chatId)?.firstDate ?? null : null;
  const promptOptions = {
    previousState,
    includeSensoryCues: prefs.includeSensoryCues !== false,
    worldConfig,
    firstStoryDate
  };
  if ((prefs.trackingMode ?? "sidecar") === "sidecar") {
    return injectWeatherSceneState(messages, state, promptOptions);
  }
  const instruction = buildPromptInstruction(worldConfig);
  return injectWeatherInstruction(messages, instruction, state, promptOptions);
}, 100);
var onEvent = spindle.on;
onEvent("GENERATION_ENDED", (payload, eventUserId) => {
  if (!payload || typeof payload !== "object")
    return;
  const event = payload;
  if (event.error || event.generationType === "impersonate")
    return;
  const chatId = typeof event.chatId === "string" && event.chatId.trim() ? event.chatId : null;
  if (!chatId)
    return;
  extractWeatherForChat({
    chatId,
    userId: eventUserId,
    targetMessageId: event.messageId,
    fallbackContent: event.content,
    generationType: event.generationType
  });
});
for (const event of ["MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_SWIPED", "SWIPE_EDITED"]) {
  onEvent(event, (payload, eventUserId) => {
    const value = payload && typeof payload === "object" ? payload : {};
    const chatId = extractChatId(payload) ?? extractChatId(value.message);
    if (!chatId)
      return;
    const msgObj = value.message && typeof value.message === "object" ? value.message : null;
    const messageId = typeof value.messageId === "string" ? value.messageId : typeof value.message_id === "string" ? value.message_id : typeof msgObj?.id === "string" ? msgObj.id : null;
    if ((event === "MESSAGE_EDITED" || event === "SWIPE_EDITED") && isSuppressedMetadataEdit(chatId, messageId)) {
      return;
    }
    const userIds = resolveUsersForChat(chatId, eventUserId);
    for (const userId of userIds) {
      if (getSession(userId).activeChatId === chatId)
        scheduleStoryWeatherReconcile(userId, chatId);
    }
  });
}
onEvent("CHAT_FORKED", (payload, eventUserId) => {
  if (!payload || typeof payload !== "object")
    return;
  const obj = payload;
  const sourceChatId = typeof obj.sourceChatId === "string" && obj.sourceChatId.trim() ? obj.sourceChatId.trim() : typeof obj.source_chat_id === "string" && obj.source_chat_id.trim() ? obj.source_chat_id.trim() : null;
  const forkedChatId = typeof obj.forkedChatId === "string" && obj.forkedChatId.trim() ? obj.forkedChatId.trim() : typeof obj.forked_chat_id === "string" && obj.forked_chat_id.trim() ? obj.forked_chat_id.trim() : null;
  if (!sourceChatId || !forkedChatId || sourceChatId === forkedChatId)
    return;
  const userId = extractUserId(payload) ?? eventUserId ?? resolveUsersForChat(sourceChatId)[0] ?? "";
  runSerialized(`chat:${forkedChatId}`, async () => {
    const [sourceWorldConfig, sourceLocationMemory, sourceManualState] = await Promise.all([
      loadWorldConfig(sourceChatId),
      loadLocationMemory(sourceChatId),
      loadManualWeatherState(sourceChatId)
    ]);
    await saveWorldConfig(forkedChatId, sourceWorldConfig);
    if (sourceLocationMemory.length > 0) {
      await saveLocationMemory(forkedChatId, sourceLocationMemory);
    }
    if (sourceManualState) {
      await saveManualWeatherState(forkedChatId, sourceManualState);
    }
    try {
      const forkedMessages = await spindle.chat.getMessages(forkedChatId);
      await reconcileStoryWeatherState(userId, forkedChatId, false, forkedMessages);
    } catch {
      const sourceStoryState = await loadStoryWeatherState(sourceChatId);
      if (sourceStoryState)
        await saveStoryWeatherState(forkedChatId, sourceStoryState);
    }
  }).catch((error) => {
    spindle.log.warn(`LumiWeather could not copy forked chat state: ${error instanceof Error ? error.message : String(error)}`);
  });
});
onEvent("USER_LOGGED_OUT", (payload, eventUserId) => {
  const loggedOutUserId = extractUserId(payload) ?? (typeof eventUserId === "string" && eventUserId.trim() ? eventUserId.trim() : null);
  if (!loggedOutUserId)
    return;
  sessions.delete(loggedOutUserId);
  for (const [timerKey, timer] of historyReconcileTimers) {
    if (timerKey.startsWith(`${loggedOutUserId}:`)) {
      clearTimeout(timer);
      historyReconcileTimers.delete(timerKey);
    }
  }
  const tagPrefix = JSON.stringify([loggedOutUserId]).slice(0, -1) + ",";
  for (const tagKey of processedTags.keys()) {
    if (tagKey.startsWith(tagPrefix))
      processedTags.delete(tagKey);
  }
});
function registerCommands() {
  const commands = spindle.commands;
  if (!commands || typeof commands.register !== "function")
    return;
  try {
    commands.register([
      {
        id: "lumi_weather.open_studio",
        label: "LumiWeather: Open drawer",
        description: "Open the LumiWeather drawer tab.",
        keywords: ["weather", "lumiweather", "studio", "soundscape", "atmosphere", "open"],
        scope: "global"
      },
      {
        id: "lumi_weather.analyze_scene",
        label: "LumiWeather: Analyze scene now",
        description: "Run background sidecar extraction immediately for the active chat.",
        keywords: ["weather", "lumiweather", "analyze", "sidecar", "extract", "sync"],
        scope: "chat"
      },
      {
        id: "lumi_weather.step_hour",
        label: "LumiWeather: Advance story time (+1h)",
        description: "Step the active chat's weather clock forward by one hour.",
        keywords: ["weather", "lumiweather", "time", "advance", "hour", "clock"],
        scope: "chat"
      },
      {
        id: "lumi_weather.step_dawn",
        label: "LumiWeather: Jump to next dawn",
        description: "Advance the active chat's weather scene to the next sunrise.",
        keywords: ["weather", "lumiweather", "time", "dawn", "morning", "sunrise"],
        scope: "chat"
      },
      {
        id: "lumi_weather.resume_sync",
        label: "LumiWeather: Resume story sync",
        description: "Unlock manual override so the active chat follows the story again.",
        keywords: ["weather", "lumiweather", "resume", "unlock", "story", "sync"],
        scope: "chat"
      },
      {
        id: "lumi_weather.toggle_effects",
        label: "LumiWeather: Toggle atmospheric effects",
        description: "Enable or disable LumiWeather's animated chat weather effects.",
        keywords: ["weather", "lumiweather", "effects", "particles", "toggle"],
        scope: "global"
      },
      {
        id: "lumi_weather.toggle_soundscape",
        label: "LumiWeather: Toggle ambient soundscape",
        description: "Enable or disable LumiWeather's layered ambient soundscape.",
        keywords: ["weather", "lumiweather", "sound", "audio", "soundscape", "mute", "toggle"],
        scope: "global"
      }
    ]);
    commands.onInvoked?.(async (commandId, context, origin) => {
      const userId = origin?.userId ?? extractUserId(context) ?? resolveUsersForChat(extractChatId(context) ?? "")[0] ?? "";
      const chatId = await resolveWeatherEditChatId(userId, extractChatId(context));
      if (commandId === "lumi_weather.open_studio") {
        await spindle.ui?.openDrawerTab?.("lumiweather-studio", userId ? { userId } : undefined);
        return;
      }
      if (commandId === "lumi_weather.toggle_effects" || commandId === "lumi_weather.toggle_soundscape") {
        await runSerialized(`prefs:${userId}`, async () => {
          const currentPrefs = await loadPrefs(userId);
          const patch = commandId === "lumi_weather.toggle_effects" ? { effectsEnabled: !currentPrefs.effectsEnabled } : { soundEnabled: !currentPrefs.soundEnabled };
          const nextPrefs = normalizePrefs({ ...currentPrefs, ...patch });
          await savePrefs(userId, nextPrefs);
          send(userId, { type: "prefs", prefs: nextPrefs });
          const label = commandId === "lumi_weather.toggle_effects" ? `Atmospheric effects ${nextPrefs.effectsEnabled ? "enabled" : "disabled"}.` : `Ambient soundscape ${nextPrefs.soundEnabled ? "enabled" : "disabled"}.`;
          spindle.toast?.info?.(label, { title: "LumiWeather", userId: userId || undefined });
        });
        return;
      }
      if (!chatId) {
        spindle.toast?.warning?.("Open a chat first to use this LumiWeather command.", {
          title: "LumiWeather",
          userId: userId || undefined
        });
        return;
      }
      if (commandId === "lumi_weather.analyze_scene") {
        await extractWeatherForChat({ chatId, userId, force: true });
        return;
      }
      if (commandId === "lumi_weather.step_hour" || commandId === "lumi_weather.step_dawn") {
        const step = commandId === "lumi_weather.step_dawn" ? "next-dawn" : "+1h";
        await runSerialized(`chat:${chatId}`, async () => {
          const previous = await loadManualWeatherState(chatId) ?? await loadStoryWeatherState(chatId) ?? makeDefaultWeatherState();
          const worldConfig = await loadWorldConfig(chatId);
          const nextState = advanceWeatherStateByStep(previous, step, worldConfig);
          previousStatesByChat.set(chatId, previous);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        spindle.toast?.info?.(commandId === "lumi_weather.step_dawn" ? "Advanced scene to next dawn." : "Advanced scene time by +1 hour.", { title: "LumiWeather", userId: userId || undefined });
        return;
      }
      if (commandId === "lumi_weather.resume_sync") {
        await runSerialized(`chat:${chatId}`, async () => {
          await clearManualWeatherState(chatId);
          const revision = await bumpWeatherRevision(chatId);
          const storyState = await loadStoryWeatherState(chatId);
          await publishWeatherState(chatId, storyState, revision, userId);
          send(userId, { type: "active_chat_state", chatId, state: storyState });
        });
        spindle.toast?.info?.("Resumed story weather sync for this chat.", {
          title: "LumiWeather",
          userId: userId || undefined
        });
      }
    });
  } catch (error) {
    spindle.log.warn(`LumiWeather could not register Command Palette actions: ${error instanceof Error ? error.message : String(error)}`);
  }
}
registerCommands();
spindle.onFrontendMessage(async (raw, userId) => {
  const message = raw;
  try {
    switch (message.type) {
      case "frontend_ready":
        await pushActiveChatState(userId);
        await runSerialized(`prefs:${userId}`, async () => {
          send(userId, { type: "prefs", prefs: await loadPrefs(userId) });
        });
        await pushConnections(userId);
        break;
      case "refresh_connections":
        await pushConnections(userId);
        break;
      case "extract_now": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before analyzing its weather scene." });
          break;
        }
        await extractWeatherForChat({ chatId, userId, force: true });
        break;
      }
      case "migrate_chat_tags": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before migrating legacy weather tags." });
          break;
        }
        await migrateChatTags(userId, chatId);
        break;
      }
      case "load_audio_sample": {
        const base64 = await loadAudioSampleBase64(message.key);
        send(userId, { type: "audio_sample", key: message.key, base64 });
        break;
      }
      case "upload_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before attaching a custom ambient track." });
          break;
        }
        if (typeof spindle.storage?.write !== "function") {
          send(userId, { type: "error", message: "This Lumiverse host does not support extension storage for custom audio." });
          break;
        }
        const slot = resolveTrackSlot(message.slot);
        await runSerialized(`chat:${chatId}`, async () => {
          const cleaned = typeof message.base64 === "string" ? message.base64.replace(/\s+/g, "") : "";
          const byteLength = estimateBase64ByteLength(cleaned);
          if (byteLength === 0) {
            send(userId, { type: "error", message: "Selected audio file is empty or invalid." });
            return;
          }
          if (byteLength > MAX_CUSTOM_TRACK_BYTES) {
            send(userId, { type: "error", message: "Custom ambient track must be 6 MB or smaller." });
            return;
          }
          await spindle.storage.write(customTrackStoragePath(chatId, slot), cleaned);
          const tracks = await loadCustomTracksConfig(chatId);
          const existing = tracks[slot] ?? null;
          const nextTrack = normalizeCustomAmbientTrackConfig({
            slot,
            name: message.name,
            enabled: true,
            volume: existing?.volume ?? 0.65,
            routing: message.routing ?? existing?.routing ?? "room",
            sizeBytes: byteLength
          });
          if (!nextTrack)
            return;
          tracks[slot] = nextTrack;
          await saveCustomTracksConfig(chatId, tracks);
          send(userId, { type: "custom_track_config", chatId, track: tracks[0] ?? null, tracks });
          send(userId, { type: "custom_track_audio", chatId, slot, name: nextTrack.name, base64: cleaned });
        });
        break;
      }
      case "update_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId)
          break;
        const slot = resolveTrackSlot(message.slot);
        await runSerialized(`chat:${chatId}`, async () => {
          const tracks = await loadCustomTracksConfig(chatId);
          const existing = tracks[slot] ?? null;
          if (!existing)
            return;
          const nextTrack = {
            ...existing,
            slot,
            enabled: typeof message.enabled === "boolean" ? message.enabled : existing.enabled,
            volume: typeof message.volume === "number" ? clamp(message.volume, 0, 1) : existing.volume,
            routing: message.routing === "exterior" || message.routing === "room" ? message.routing : existing.routing
          };
          tracks[slot] = nextTrack;
          await saveCustomTracksConfig(chatId, tracks);
          send(userId, { type: "custom_track_config", chatId, track: tracks[0] ?? null, tracks });
        });
        break;
      }
      case "clear_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId)
          break;
        const slot = resolveTrackSlot(message.slot);
        await runSerialized(`chat:${chatId}`, async () => {
          const tracks = await loadCustomTracksConfig(chatId);
          tracks[slot] = null;
          await saveCustomTracksConfig(chatId, tracks);
          if (typeof spindle.storage?.delete === "function") {
            try {
              await spindle.storage.delete(customTrackStoragePath(chatId, slot));
            } catch {}
          }
          send(userId, { type: "custom_track_config", chatId, track: tracks[0] ?? null, tracks });
          send(userId, { type: "custom_track_audio", chatId, slot, name: "", base64: null });
        });
        break;
      }
      case "load_custom_track": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId)
          break;
        const slot = resolveTrackSlot(message.slot);
        const tracks = await loadCustomTracksConfig(chatId);
        const config = tracks[slot] ?? null;
        if (!config) {
          send(userId, { type: "custom_track_audio", chatId, slot, name: "", base64: null });
          break;
        }
        const base64 = await loadCustomTrackAudioBase64(chatId, slot);
        send(userId, { type: "custom_track_audio", chatId, slot, name: config.name, base64 });
        break;
      }
      case "chat_changed":
        await pushActiveChatState(userId, message.chatId, message.requestId);
        break;
      case "weather_tag_intercepted": {
        if (message.isStreaming)
          break;
        const chatId = typeof message.chatId === "string" && message.chatId.trim() ? message.chatId : await resolveActiveChatId(userId);
        if (!chatId) {
          send(userId, { type: "error", message: "Weather tag ignored because no active chat could be resolved." });
          spindle.toast.warning("A weather tag was ignored because no active chat could be resolved.", {
            title: "LumiWeather",
            userId
          });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          pruneProcessedTags();
          const messageId = typeof message.messageId === "string" && message.messageId.trim() ? message.messageId : null;
          const tagKey = messageId ? JSON.stringify([userId, chatId, messageId]) : null;
          const attrs = buildTagDedupeKey(message.attrs);
          if (tagKey && processedTags.get(tagKey)?.attrs === attrs)
            return;
          let history = null;
          if (messageId) {
            try {
              const messages = await spindle.chat.getMessages(chatId);
              if (messages.some((entry) => entry.id === messageId))
                history = messages;
            } catch (error) {
              spindle.log.warn(`LumiWeather could not verify intercepted message history: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
          if (history) {
            const effective = await reconcileStoryWeatherState(userId, chatId, false, history);
            await publishWeatherState(chatId, effective, undefined, userId);
            send(userId, effective ? { type: "weather_state", chatId, state: effective } : { type: "active_chat_state", chatId, state: null });
            return;
          }
          const previousStory = await loadStoryWeatherState(chatId);
          const nextStory = normalizeWeatherTag(message.attrs, previousStory);
          if (previousStory)
            previousStatesByChat.set(chatId, previousStory);
          await saveStoryWeatherState(chatId, nextStory);
          const nextLocationMemory = await recordLocationForChat(chatId, nextStory);
          const revision = await bumpWeatherRevision(chatId);
          const effective = await loadManualWeatherState(chatId) ?? nextStory;
          await publishWeatherState(chatId, effective, revision, userId);
          if (tagKey)
            processedTags.set(tagKey, { attrs, timestamp: Date.now(), chatId });
          const worldConfig = await loadWorldConfig(chatId);
          send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory: nextLocationMemory });
          send(userId, { type: "weather_state", chatId, state: effective });
        });
        break;
      }
      case "save_world_config": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before saving world calendar or climate settings." });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const current = await loadWorldConfig(chatId);
          const next = normalizeWorldConfig({ ...current, ...message.config });
          await saveWorldConfig(chatId, next);
          const locationMemory = await loadLocationMemory(chatId);
          const effective = await loadEffectiveWeatherState(chatId);
          const revision = await bumpWeatherRevision(chatId);
          let messages = [];
          try {
            messages = await spindle.chat.getMessages(chatId);
          } catch {}
          const almanac = buildWeatherAlmanac(messages, next);
          almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
          await publishWeatherState(chatId, effective, revision, userId);
          send(userId, { type: "world_config", chatId, config: next, locationMemory });
          send(userId, { type: "almanac", chatId, almanac });
        });
        break;
      }
      case "step_time": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before advancing story time." });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const previous = await loadManualWeatherState(chatId) ?? await loadStoryWeatherState(chatId) ?? makeDefaultWeatherState();
          const worldConfig = await loadWorldConfig(chatId);
          const nextState = advanceWeatherStateByStep(previous, message.step, worldConfig);
          previousStatesByChat.set(chatId, previous);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        break;
      }
      case "apply_forecast_day": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Open a chat before applying a forecast day." });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const previous = await loadManualWeatherState(chatId) ?? await loadStoryWeatherState(chatId) ?? makeDefaultWeatherState();
          const worldConfig = await loadWorldConfig(chatId);
          const nextState = applyForecastDayToState(previous, message.entry, worldConfig);
          previousStatesByChat.set(chatId, previous);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        break;
      }
      case "request_almanac": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, {
            type: "almanac",
            chatId: null,
            almanac: { entries: [], daysElapsed: 0, firstDate: null, locationsVisited: [] }
          });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const worldConfig = await loadWorldConfig(chatId);
          const messages = await spindle.chat.getMessages(chatId);
          const almanac = buildWeatherAlmanac(messages, worldConfig);
          almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
          send(userId, { type: "almanac", chatId, almanac });
        });
        break;
      }
      case "clear_location_memory": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId)
          break;
        await runSerialized(`chat:${chatId}`, async () => {
          const worldConfig = await loadWorldConfig(chatId);
          const existing = await loadLocationMemory(chatId);
          const next = message.location ? existing.filter((entry) => normalizeLocationKey(entry.location) !== normalizeLocationKey(message.location)) : [];
          await saveLocationMemory(chatId, next);
          send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory: next });
        });
        break;
      }
      case "set_manual_state": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Manual weather override could not resolve an active chat." });
          spindle.toast.warning("Open a chat before locking a weather scene.", {
            title: "LumiWeather",
            userId
          });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          const previous = await loadManualWeatherState(chatId) ?? await loadStoryWeatherState(chatId) ?? makeDefaultWeatherState();
          const nextState = applyManualWeatherState(previous, message.state);
          await saveManualWeatherState(chatId, nextState);
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextState, revision, userId);
          send(userId, { type: "weather_state", chatId, state: nextState });
        });
        break;
      }
      case "update_story_state": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Story weather update could not resolve an active chat." });
          spindle.toast.warning("Open a chat before editing its weather scene.", {
            title: "LumiWeather",
            userId
          });
          break;
        }
        cancelActiveExtraction(chatId);
        await runSerialized(`chat:${chatId}`, async () => {
          const previousStory = await loadStoryWeatherState(chatId);
          const previousManual = await loadManualWeatherState(chatId);
          const base = previousStory ?? previousManual ?? makeDefaultWeatherState();
          let ordered = [];
          try {
            const rawMessages = await spindle.chat.getMessages(chatId);
            ordered = rawMessages.map((entry, originalIndex) => ({ entry, originalIndex })).sort((left, right) => {
              const leftIndex = Number.isFinite(left.entry.index_in_chat) ? left.entry.index_in_chat : left.originalIndex;
              const rightIndex = Number.isFinite(right.entry.index_in_chat) ? right.entry.index_in_chat : right.originalIndex;
              return leftIndex - rightIndex || left.originalIndex - right.originalIndex;
            }).map(({ entry }) => entry);
          } catch (error) {
            spindle.log.warn(`LumiWeather could not read chat history for story scene edit: ${error instanceof Error ? error.message : String(error)}`);
          }
          let targetMessage = null;
          for (let i = ordered.length - 1;i >= 0; i -= 1) {
            const entry = ordered[i];
            const role = entry.role ?? (entry.is_user ? "user" : "assistant");
            if (role === "assistant") {
              targetMessage = entry;
              break;
            }
          }
          const timestamp = (targetMessage ? resolveMessageTimestamp(targetMessage) : null) ?? Date.now();
          const nextStory = applyStoryWeatherState(base, message.state, timestamp);
          if (targetMessage?.id && typeof spindle.chat?.updateMessage === "function") {
            try {
              const nextMetadata = buildMessageWeatherMetadata(targetMessage.metadata, targetMessage.swipe_id, nextStory);
              suppressedMetadataEdits.set(`${chatId}:${targetMessage.id}`, Date.now() + METADATA_EDIT_SUPPRESS_MS);
              await spindle.chat.updateMessage(chatId, targetMessage.id, {
                metadata: nextMetadata,
                skipChunkRebuild: true
              });
              targetMessage.metadata = nextMetadata;
            } catch (error) {
              suppressedMetadataEdits.delete(`${chatId}:${targetMessage.id}`);
              spindle.log.warn(`LumiWeather could not save edited story metadata: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
          if (previousStory)
            previousStatesByChat.set(chatId, previousStory);
          if (previousManual)
            await clearManualWeatherState(chatId);
          await saveStoryWeatherState(chatId, nextStory);
          clearProcessedChatTags(chatId);
          const worldConfig = await loadWorldConfig(chatId);
          const nextLocationMemory = await recordLocationForChat(chatId, nextStory);
          const almanac = buildWeatherAlmanac(ordered, worldConfig);
          almanacMetaByChat.set(chatId, { firstDate: almanac.firstDate, daysElapsed: almanac.daysElapsed });
          const revision = await bumpWeatherRevision(chatId);
          await publishWeatherState(chatId, nextStory, revision, userId);
          if (getSession(userId).activeChatId === chatId) {
            send(userId, { type: "world_config", chatId, config: worldConfig, locationMemory: nextLocationMemory });
            send(userId, { type: "almanac", chatId, almanac });
          }
          send(userId, { type: "weather_state", chatId, state: nextStory });
        });
        break;
      }
      case "clear_manual_override": {
        const chatId = await resolveWeatherEditChatId(userId, message.chatId);
        if (!chatId) {
          send(userId, { type: "error", message: "Manual weather override could not be cleared because no chat is active." });
          break;
        }
        await runSerialized(`chat:${chatId}`, async () => {
          await clearManualWeatherState(chatId);
          const revision = await bumpWeatherRevision(chatId);
          const storyState = await loadStoryWeatherState(chatId);
          await publishWeatherState(chatId, storyState, revision, userId);
          send(userId, {
            type: "active_chat_state",
            chatId,
            state: storyState
          });
        });
        break;
      }
      case "save_prefs": {
        await runSerialized(`prefs:${userId}`, async () => {
          const currentPrefs = await loadPrefs(userId);
          const nextPrefs = normalizePrefs({ ...currentPrefs, ...message.prefs });
          await savePrefs(userId, nextPrefs);
          send(userId, { type: "prefs", prefs: nextPrefs });
        });
        break;
      }
      case "reset_widget_position": {
        await runSerialized(`prefs:${userId}`, async () => {
          const currentPrefs = await loadPrefs(userId);
          const nextPrefs = normalizePrefs({ ...currentPrefs, widgetPosition: null });
          await savePrefs(userId, nextPrefs);
          send(userId, { type: "prefs", prefs: nextPrefs });
        });
        break;
      }
    }
  } catch (error) {
    const messageText = error instanceof Error ? error.message : String(error);
    spindle.log.error(`Weather HUD error: ${messageText}`);
    send(userId, { type: "error", message: messageText || "Unknown Weather HUD error." });
  }
});
