export type WeatherCondition = "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog";
export type WeatherLayerMode = "back" | "front" | "both";
export type WeatherPerformancePreset = "high" | "balanced" | "performance" | "eco";
export type WeatherFpsCap = "auto" | 60 | 30 | 20 | 15;
export type WeatherPalette =
  | "dawn"
  | "day"
  | "dusk"
  | "night"
  | "storm"
  | "mist"
  | "snow"
  | "festival"
  | "neon"
  | "golden-hour"
  | "twilight"
  | "ethereal"
  | "noir";
export type WeatherWindDirection = "none" | "north" | "northeast" | "east" | "southeast" | "south" | "southwest" | "west" | "northwest";
export type ReducedMotionMode = "system" | "always" | "never";
export type TemperatureUnit = "fahrenheit" | "celsius";
export type WeatherSourceMode = "story" | "manual";
export type WeatherSeason = "spring" | "summer" | "autumn" | "winter";
export type WeatherClockMode = "auto" | "live" | "story";
export type WeatherTrackingMode = "sidecar" | "tags";
export type SidecarTriggerMode = "every-turn" | "smart" | "every-n-turns" | "manual-only";
export type WeatherCalendarMode = "gregorian" | "day-counter" | "fantasy" | "stardate";
export type WeatherTimeStep = "+15m" | "+1h" | "+6h" | "next-dawn" | "next-day";
export type WeatherPresetCategory = "weather" | "festivals" | "interiors" | "fantasy" | "scifi";
export type WeatherExposure =
  | "outdoor"
  | "sheltered"
  | "indoor"
  | "underground"
  | "underwater"
  | "vehicle"
  | "space"
  | "canopy";
export type WeatherPhenomenon =
  | "none"
  | "aurora"
  | "blossoms"
  | "embers"
  | "ashfall"
  | "fireflies"
  | "sandstorm"
  | "autumn-leaves"
  | "meteor-shower"
  | "rainbow"
  | "eclipse"
  | "blood-moon"
  | "heat-haze"
  | "hail"
  | "fireworks"
  | "sky-lanterns"
  | "festival-lights"
  | "neon-haze"
  | "confetti"
  | "god-rays"
  | "pollen"
  | "diamond-dust"
  | "leaf-canopy"
  | "monsoon"
  | "wildfire-haze"
  | "whirlwind"
  | "will-o-wisps"
  | "arcane-aether"
  | "spores"
  | "cosmic-nebula"
  | "acid-rain";

export interface WeatherWorldConfig {
  /** Latitude in degrees [-89, 89]. Negative values represent the Southern Hemisphere. */
  latitude: number;
  calendarMode: WeatherCalendarMode;
  calendarEraLabel: string;
  /** Optional YYYY-MM-DD anchor date for Day Counter mode. */
  dayCounterAnchorDate: string | null;
  dayCounterStart: number;
  /** Custom 12-month names used in Fantasy calendar mode. */
  fantasyMonths: string[];
  /** Primary synodic lunar cycle in days (default Earth: 29.530588853). */
  lunarCycleDays: number;
  secondMoonEnabled: boolean;
  secondMoonCycleDays: number;
  /** Per-chat climate constraint injected into sidecar & tag prompts. */
  climateRule: string;
}

export interface LocationClimateMemoryEntry {
  location: string;
  condition: WeatherCondition;
  temperature: string;
  palette: WeatherPalette;
  exposure: WeatherExposure;
  phenomenon: WeatherPhenomenon;
  lastVisitedDate: string;
  visits: number;
}

export interface AlmanacEntry {
  messageId: string | null;
  messageIndex: number;
  date: string;
  displayDate: string;
  time: string;
  location: string;
  condition: WeatherCondition;
  summary: string;
  temperature: string;
  palette: WeatherPalette;
  exposure: WeatherExposure;
  phenomenon: WeatherPhenomenon;
  deltaSummary: string;
  state: WeatherState;
}

export interface WeatherAlmanac {
  entries: AlmanacEntry[];
  daysElapsed: number;
  firstDate: string | null;
  locationsVisited: string[];
}

/** Which scene layer a resolved token set is being computed for. */
export type WeatherLayerKind = "back" | "front";

/**
 * Every value a scene layer paints with, after intensity and layer adjustments.
 * Field names describe the destination CSS custom property; the property mapping
 * itself lives in `frontend.ts`.
 */
export interface SceneTokens {
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  glow: string;
  beamColor: string;
  horizonColor: string;
  cloudCore: string;
  cloudEdge: string;
  fogColor: string;
  mistColor: string;
  skyOpacity: number;
  glowOpacity: number;
  beamOpacity: number;
  cloudOpacity: number;
  horizonOpacity: number;
  mistOpacity: number;
  fogOpacity: number;
  rainOpacity: number;
  snowOpacity: number;
  moteOpacity: number;
  starOpacity: number;
  moonlightOpacity: number;
  flashOpacity: number;
  auroraOpacity: number;
  windowDropletOpacity: number;
  phenomenonOpacity: number;
}

export interface WidgetPosition {
  x: number;
  y: number;
}

/** One projected day. `date` is always a real `YYYY-MM-DD` calendar value. */
export interface ForecastEntry {
  date: string;
  condition: WeatherCondition;
  summary: string;
  temperature: string;
}

export interface WeatherState {
  location: string;
  date: string;
  time: string;
  condition: WeatherCondition;
  summary: string;
  temperature: string;
  intensity: number;
  wind: string;
  windDirection: WeatherWindDirection;
  palette: WeatherPalette;
  season: WeatherSeason;
  /** Null derives from the date; absent on pre-fix persisted states. */
  seasonOverride?: WeatherSeason | null;
  /** Scene shelter/interior framing; defaults to `"outdoor"` when omitted. */
  exposure?: WeatherExposure;
  /** Primary atmospheric phenomenon; mirrors `phenomena[0] ?? "none"` for legacy compatibility. */
  phenomenon?: WeatherPhenomenon;
  /** Stacked atmospheric phenomena (up to 3 simultaneous non-"none" effects). */
  phenomena?: WeatherPhenomenon[];
  /** Optional story-inferred or manually chosen venue/world biome for soundscape & diurnal tuning. */
  biome?: SoundscapeBiomeOverride;
  forecast: ForecastEntry[];
  updatedAt: number;
  source: WeatherSourceMode;
}

export type SoundVolumeChannel =
  | "soundVolume"
  | "rainVolume"
  | "windVolume"
  | "thunderVolume"
  | "ambienceVolume";

export type SoundscapeSampleKey =
  | "coastal_surf"
  | "brook"
  | "hearth"
  | "gulls"
  | "foghorn"
  | "rain_light"
  | "rain_heavy"
  | "rain_window"
  | "wind_gale"
  | "night_meadow"
  | "underwater_current"
  | "train_cabin"
  | "thunder_distant"
  | "festival_crowd"
  | "nightlife_pulse"
  | "tavern_ambience"
  | "market_plaza"
  | "starship_hull"
  | "swamp_night"
  | "cathedral_draft"
  | "industrial_hum";

export type SoundscapeBiomeOverride =
  | "auto"
  | "none"
  | "coastal"
  | "forest"
  | "water"
  | "urban"
  | "cozy-interior"
  | "alpine"
  | "desert"
  | "nautical"
  | "festival"
  | "entertainment"
  | "market"
  | "tavern"
  | "cathedral"
  | "swamp"
  | "industrial"
  | "starship";
export type SoundscapeHearthMode = "auto" | "on" | "off";
export type SoundscapeMixPreset = "balanced" | "asmr" | "cinematic" | "study";
export type CustomAmbientTrackRouting = "room" | "exterior";
export type CustomAmbientTrackSlot = 0 | 1 | 2;

export interface CustomAmbientTrackConfig {
  /** Mixer slot index (0..2); defaults to 0 for legacy single-track configs. */
  slot?: CustomAmbientTrackSlot;
  name: string;
  enabled: boolean;
  volume: number;
  routing: CustomAmbientTrackRouting;
  sizeBytes: number;
}

export interface ConnectionProfileSummary {
  id: string;
  name: string;
  provider: string;
  model: string;
  isDefault: boolean;
}

export interface WeatherPrefs {
  effectsEnabled: boolean;
  lightningFlashEnabled: boolean;
  layerMode: WeatherLayerMode;
  performancePreset?: WeatherPerformancePreset;
  fpsCap?: WeatherFpsCap;
  intensity: number;
  reducedMotion: ReducedMotionMode;
  temperatureUnit: TemperatureUnit;
  pauseEffects: boolean;
  widgetPosition: WidgetPosition | null;
  clockMode: WeatherClockMode;
  showForecast: boolean;
  transitionsEnabled: boolean;
  trackingMode?: WeatherTrackingMode;
  sidecarConnectionId?: string | null;
  sidecarModel?: string | null;
  sidecarTriggerMode?: SidecarTriggerMode;
  sidecarIntervalTurns?: number;
  includeSensoryCues?: boolean;
  indoorWarmthEnabled?: boolean;
  parallaxEnabled?: boolean;
  interactiveFxEnabled?: boolean;
  soundEnabled?: boolean;
  soundWarmthEnabled?: boolean;
  soundBiomeOverride?: SoundscapeBiomeOverride;
  soundHearthMode?: SoundscapeHearthMode;
  soundMixPreset?: SoundscapeMixPreset;
  soundDuckOnTts?: boolean;
  soundPlayInBackground?: boolean;
  waterEnabled?: boolean;
  wildlifeEnabled?: boolean;
  airBedEnabled?: boolean;
  phenomenaAudioEnabled?: boolean;
  microEventsEnabled?: boolean;
  worldChimesEnabled?: boolean;
  soundVolume?: number;
  rainVolume?: number;
  windVolume?: number;
  thunderVolume?: number;
  ambienceVolume?: number;
}

export type FrontendToBackend =
  | { type: "frontend_ready" }
  | { type: "chat_changed"; chatId: string | null; requestId?: number }
  | {
      type: "weather_tag_intercepted";
      chatId: string | null;
      messageId?: string | null;
      attrs: Record<string, string>;
      isStreaming?: boolean;
    }
  | { type: "set_manual_state"; chatId?: string | null; state: Partial<WeatherState> }
  | { type: "update_story_state"; chatId?: string | null; state: Partial<WeatherState> }
  | { type: "clear_manual_override"; chatId?: string | null }
  | { type: "save_prefs"; prefs: Partial<WeatherPrefs> }
  | { type: "refresh_connections" }
  | { type: "extract_now"; chatId?: string | null }
  | { type: "migrate_chat_tags"; chatId?: string | null }
  | { type: "load_audio_sample"; key: SoundscapeSampleKey }
  | { type: "reset_widget_position" }
  | { type: "save_world_config"; chatId?: string | null; config: Partial<WeatherWorldConfig> }
  | { type: "step_time"; chatId?: string | null; step: WeatherTimeStep }
  | { type: "apply_forecast_day"; chatId?: string | null; entry: ForecastEntry }
  | { type: "request_almanac"; chatId?: string | null }
  | { type: "clear_location_memory"; chatId?: string | null; location?: string }
  | { type: "upload_custom_track"; chatId?: string | null; slot?: CustomAmbientTrackSlot; name: string; base64: string; routing?: CustomAmbientTrackRouting }
  | { type: "update_custom_track"; chatId?: string | null; slot?: CustomAmbientTrackSlot; enabled?: boolean; volume?: number; routing?: CustomAmbientTrackRouting }
  | { type: "clear_custom_track"; chatId?: string | null; slot?: CustomAmbientTrackSlot }
  | { type: "load_custom_track"; chatId?: string | null; slot?: CustomAmbientTrackSlot };

export type BackendToFrontend =
  | { type: "prefs"; prefs: WeatherPrefs }
  | { type: "connections"; profiles: ConnectionProfileSummary[] }
  | { type: "audio_sample"; key: SoundscapeSampleKey; base64: string | null }
  | { type: "custom_track_config"; chatId: string | null; track: CustomAmbientTrackConfig | null; tracks?: (CustomAmbientTrackConfig | null)[] }
  | { type: "custom_track_audio"; chatId: string | null; slot?: CustomAmbientTrackSlot; name: string; base64: string | null }
  | { type: "extraction_status"; chatId: string | null; status: "idle" | "running" | "error"; detail?: string }
  | {
      type: "migration_result";
      chatId: string | null;
      status: "running" | "done" | "error";
      migratedMessages?: number;
      tagsRemoved?: number;
      detail?: string;
    }
  | { type: "active_chat_state"; chatId: string | null; state: WeatherState | null; requestId?: number }
  | { type: "weather_state"; chatId: string | null; state: WeatherState }
  | { type: "world_config"; chatId: string | null; config: WeatherWorldConfig; locationMemory: LocationClimateMemoryEntry[] }
  | { type: "almanac"; chatId: string | null; almanac: WeatherAlmanac }
  | { type: "error"; message: string };
