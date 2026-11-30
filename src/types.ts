export type WeatherCondition = "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog";
export type WeatherLayerMode = "back" | "front" | "both";
export type WeatherPalette = "dawn" | "day" | "dusk" | "night" | "storm" | "mist" | "snow";
export type WeatherWindDirection = "none" | "north" | "northeast" | "east" | "southeast" | "south" | "southwest" | "west" | "northwest";
export type ReducedMotionMode = "system" | "always" | "never";
export type TemperatureUnit = "fahrenheit" | "celsius";
export type WeatherSourceMode = "story" | "manual";
export type WeatherSeason = "spring" | "summer" | "autumn" | "winter";
export type WeatherClockMode = "auto" | "live" | "story";
export type WeatherTrackingMode = "sidecar" | "tags";
export type WeatherExposure = "outdoor" | "sheltered" | "indoor" | "underground";
export type WeatherPhenomenon =
  | "none"
  | "aurora"
  | "blossoms"
  | "embers"
  | "ashfall"
  | "fireflies"
  | "sandstorm";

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
  /** Secondary atmospheric phenomenon; defaults to `"none"` when omitted. */
  phenomenon?: WeatherPhenomenon;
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
  | "rain_window";

export type SoundscapeBiomeOverride = "auto" | "none" | "coastal" | "forest" | "water";
export type SoundscapeHearthMode = "auto" | "on" | "off";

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
  soundEnabled?: boolean;
  soundWarmthEnabled?: boolean;
  soundBiomeOverride?: SoundscapeBiomeOverride;
  soundHearthMode?: SoundscapeHearthMode;
  waterEnabled?: boolean;
  wildlifeEnabled?: boolean;
  airBedEnabled?: boolean;
  phenomenaAudioEnabled?: boolean;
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
  | { type: "clear_manual_override"; chatId?: string | null }
  | { type: "save_prefs"; prefs: Partial<WeatherPrefs> }
  | { type: "refresh_connections" }
  | { type: "extract_now"; chatId?: string | null }
  | { type: "migrate_chat_tags"; chatId?: string | null }
  | { type: "load_audio_sample"; key: SoundscapeSampleKey }
  | { type: "reset_widget_position" };

export type BackendToFrontend =
  | { type: "prefs"; prefs: WeatherPrefs }
  | { type: "connections"; profiles: ConnectionProfileSummary[] }
  | { type: "audio_sample"; key: SoundscapeSampleKey; base64: string | null }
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
  | { type: "error"; message: string };
