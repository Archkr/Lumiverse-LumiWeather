import type {
  SpindleComponentsHelper,
  SpindleModelComboboxHandle,
} from "lumiverse-spindle-types";
import { buildPresetWeatherState, matchWeatherScenePreset, WEATHER_SCENE_PRESETS } from "../presets";
import { decodeForecastText, encodeForecastText, forecastTextHint } from "../forecast-text";
import { formatForecastEntry, MAX_FORECAST_DAYS, normalizeTemperatureToken } from "../forecast-utils";
import {
  WEATHER_EXPOSURES,
  WEATHER_PHENOMENA,
  WEATHER_SEASONS,
  WEATHER_WIND_DIRECTIONS,
  formatTemperatureForUnit,
  parseStoryDateTime,
  resolveLunarPhase,
} from "../shared";
import type {
  ConnectionProfileSummary,
  CustomAmbientTrackConfig,
  CustomAmbientTrackRouting,
  LocationClimateMemoryEntry,
  SidecarTriggerMode,
  SoundVolumeChannel,
  SoundscapeBiomeOverride,
  SoundscapeHearthMode,
  SoundscapeMixPreset,
  WeatherAlmanac,
  WeatherCalendarMode,
  WeatherCondition,
  WeatherExposure,
  WeatherPalette,
  WeatherPhenomenon,
  WeatherPrefs,
  WeatherSeason,
  WeatherState,
  WeatherTimeStep,
  WeatherTrackingMode,
  WeatherWindDirection,
  WeatherWorldConfig,
} from "../types";
import { describeActiveSoundscapeLayers, type SoundscapeProfile } from "../soundscape";
import { formatSolarHour, resolveSolarArc } from "../time-utils";
import { DEFAULT_WORLD_CONFIG, LATITUDE_PRESETS, formatWorldDate } from "../world-config";

const MAX_CUSTOM_TRACK_BYTES = 6 * 1024 * 1024;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function formatLabelWords(raw: string): string {
  return raw
    .split("-")
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ""))
    .join(" ");
}

const CONDITIONS: WeatherCondition[] = ["clear", "cloudy", "rain", "storm", "snow", "fog"];
const PALETTES: WeatherPalette[] = ["dawn", "day", "dusk", "night", "storm", "mist", "snow"];
let settingsInstanceCount = 0;

export interface SettingsUI {
  root: HTMLElement;
  sync(
    prefs: WeatherPrefs,
    state: WeatherState | null,
    statusOverride?: string,
    chatId?: string | null,
    options?: {
      connections?: ConnectionProfileSummary[];
      extractionStatus?: "idle" | "running" | "error";
      extractionDetail?: string;
      migrationStatus?: "idle" | "running" | "done" | "error";
      migrationDetail?: string;
      worldConfig?: WeatherWorldConfig;
      locationMemory?: LocationClimateMemoryEntry[];
      almanac?: WeatherAlmanac;
      customTrack?: CustomAmbientTrackConfig | null;
      soundProfile?: SoundscapeProfile | null;
    },
  ): void;
  reportError(message: string): void;
  destroy(): void;
}

function createCodeBlock(text: string): HTMLPreElement {
  const code = document.createElement("pre");
  code.className = "weather-settings-code";
  code.textContent = text;
  return code;
}

function createLabeledInput(labelText: string, input: HTMLElement): HTMLLabelElement {
  const label = document.createElement("label");
  label.className = "weather-settings-label";
  label.textContent = labelText;
  label.appendChild(input);
  return label;
}

function createSection(titleText: string, copyText?: string) {
  const section = document.createElement("section");
  section.className = "weather-settings-section weather-settings-glass-panel";

  const header = document.createElement("div");
  header.className = "weather-settings-section-header";

  const title = document.createElement("strong");
  title.className = "weather-settings-section-title";
  title.textContent = titleText;
  header.appendChild(title);

  if (copyText) {
    const copy = document.createElement("p");
    copy.className = "weather-settings-section-copy";
    copy.textContent = copyText;
    header.appendChild(copy);
  }

  const body = document.createElement("div");
  body.className = "weather-settings-section-body";

  section.appendChild(header);
  section.appendChild(body);

  return { section, body };
}

function formatRelativeTime(timestampMs: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - timestampMs) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

function applyStateToInputs(
  state: Partial<WeatherState>,
  fields: {
    conditionSelect: HTMLSelectElement;
    paletteSelect: HTMLSelectElement;
    seasonSelect: HTMLSelectElement;
    exposureSelect: HTMLSelectElement;
    phenomenonSelect: HTMLSelectElement;
    locationInput: HTMLInputElement;
    dateInput: HTMLInputElement;
    timeInput: HTMLInputElement;
    temperatureInput: HTMLInputElement;
    windInput: HTMLInputElement;
    windDirectionSelect: HTMLSelectElement;
    summaryInput: HTMLInputElement;
    forecastInput: HTMLTextAreaElement;
    sceneIntensity: HTMLInputElement;
    sceneIntensityValue: HTMLSpanElement;
  },
): void {
  if (state.condition) fields.conditionSelect.value = state.condition;
  if (state.palette) fields.paletteSelect.value = state.palette;
  if (state.exposure) fields.exposureSelect.value = state.exposure;
  if (state.phenomenon) fields.phenomenonSelect.value = state.phenomenon;
  if (state.location !== undefined) fields.locationInput.value = state.location;
  if (state.date !== undefined) fields.dateInput.value = /^\d{4}-\d{2}-\d{2}$/.test(state.date) ? state.date : "";
  if (state.time !== undefined) fields.timeInput.value = state.time;
  if (state.temperature !== undefined) fields.temperatureInput.value = state.temperature;
  if (state.wind !== undefined) fields.windInput.value = state.wind;
  if (state.windDirection) fields.windDirectionSelect.value = state.windDirection;
  if (state.summary !== undefined) fields.summaryInput.value = state.summary;
  // Full states include the resolved season; an absent override on those means
  // "Derived from date". Partial preset patches leave the season control alone.
  if ("seasonOverride" in state || "season" in state) fields.seasonSelect.value = state.seasonOverride ?? "";
  // Only an omitted forecast leaves the draft alone; an explicit empty list is a
  // real change and must clear the field.
  if (state.forecast !== undefined) fields.forecastInput.value = encodeForecastText(state.forecast);
  if (typeof state.intensity === "number" && Number.isFinite(state.intensity)) {
    fields.sceneIntensity.value = state.intensity.toFixed(2);
    fields.sceneIntensityValue.textContent = `${Math.round(state.intensity * 100)}%`;
    fields.sceneIntensity.setAttribute("aria-valuetext", fields.sceneIntensityValue.textContent);
  }
}

export function createSettingsUI(
  sendToBackend: (payload: unknown) => void,
  options?: {
    components?: SpindleComponentsHelper;
    inDrawer?: boolean;
  },
): SettingsUI {
  const instanceId = `lumiweather-settings-${++settingsInstanceCount}`;
  const root = document.createElement("section");
  root.className = options?.inDrawer
    ? "weather-settings-card weather-settings-card--drawer"
    : "weather-settings-card";

  const header = document.createElement("header");
  header.className = "weather-settings-card-header";

  const headerGlow = document.createElement("span");
  headerGlow.className = "weather-settings-header-glow";

  const titleWrap = document.createElement("div");
  titleWrap.className = "weather-settings-titlewrap";

  const eyebrow = document.createElement("span");
  eyebrow.className = "weather-settings-eyebrow";
  eyebrow.textContent = "Ambient scene studio";

  const title = document.createElement("h3");
  title.textContent = "LumiWeather Studio";

  titleWrap.appendChild(eyebrow);
  titleWrap.appendChild(title);

  const status = document.createElement("span");
  status.className = "weather-settings-status";
  status.setAttribute("role", "status");

  header.appendChild(headerGlow);
  header.appendChild(titleWrap);
  header.appendChild(status);

  const body = document.createElement("div");
  body.className = "weather-settings-card-body";

  const preview = document.createElement("div");
  preview.className = "weather-settings-preview weather-settings-scene-hero";

  const previewGlow = document.createElement("span");
  previewGlow.className = "weather-settings-preview-glow";
  const previewLabel = document.createElement("span");
  previewLabel.className = "weather-settings-preview-label";
  previewLabel.textContent = "Live chat scene";
  const previewValue = document.createElement("strong");
  previewValue.className = "weather-settings-preview-value";
  const previewHint = document.createElement("span");
  previewHint.className = "weather-settings-preview-hint";
  previewHint.textContent = "Updates only from this chat's weather tag.";
  preview.appendChild(previewGlow);
  preview.appendChild(previewLabel);
  preview.appendChild(previewValue);
  preview.appendChild(previewHint);

  const promptSection = createSection(
    "Scene tracking",
    "Choose how LumiWeather keeps track of weather, time, and location without cluttering story replies.",
  );
  const effectsSection = createSection("Effects", "Overall ambience, density, and motion.");
  const placementSection = createSection("Placement", "Control whether the weather stays behind the chat, in front, or both.");
  const motionSection = createSection("Motion", "Fine-tune animation pacing without breaking story sync.");
  const soundSection = createSection("Soundscape mixer", "Balance master volume and individual procedural audio layers.");

  const trackingModeSelect = document.createElement("select");
  trackingModeSelect.className = "weather-settings-select";
  trackingModeSelect.innerHTML = `
    <option value="sidecar">Background sidecar AI (no tags in prose)</option>
    <option value="tags">Legacy XML tags ({{weather_tracker}})</option>
  `;
  trackingModeSelect.addEventListener("change", () => {
    sendToBackend({
      type: "save_prefs",
      prefs: { trackingMode: trackingModeSelect.value as WeatherTrackingMode },
    });
  });
  const trackingModeLabel = createLabeledInput("Tracking mode", trackingModeSelect);

  const sidecarGroup = document.createElement("div");
  sidecarGroup.className = "weather-settings-copy-group";

  const sidecarCopy = document.createElement("p");
  sidecarCopy.className = "weather-settings-section-copy";
  sidecarCopy.textContent = "After each reply, a lightweight background call extracts scene updates with reasoning off and injects only the current weather state at the end of context (prompt-cache friendly, zero tags in prose).";

  const sidecarConnectionSelect = document.createElement("select");
  sidecarConnectionSelect.className = "weather-settings-select";
  sidecarConnectionSelect.innerHTML = `<option value="">Active / default connection</option>`;
  sidecarConnectionSelect.addEventListener("change", () => {
    pendingModelValue = null;
    if (modelSaveTimer !== null) {
      window.clearTimeout(modelSaveTimer);
      modelSaveTimer = null;
    }
    sendToBackend({
      type: "save_prefs",
      prefs: {
        sidecarConnectionId: sidecarConnectionSelect.value || null,
        sidecarModel: null,
      },
    });
  });
  const sidecarConnectionLabel = createLabeledInput("Sidecar connection profile", sidecarConnectionSelect);

  let modelSaveTimer: number | null = null;
  let pendingModelValue: string | null = null;
  let modelCombobox: SpindleModelComboboxHandle | null = null;
  let fallbackModelInput: HTMLInputElement | null = null;
  let lastModelConnectionKey = "";
  let lastModelPlaceholder = "";

  const scheduleModelSave = (rawValue: string, immediate = false) => {
    const trimmed = rawValue.trim();
    pendingModelValue = trimmed;
    if (modelSaveTimer !== null) {
      window.clearTimeout(modelSaveTimer);
      modelSaveTimer = null;
    }
    const commit = () => {
      const valueToSave = pendingModelValue;
      pendingModelValue = null;
      if (valueToSave === null) return;
      sendToBackend({
        type: "save_prefs",
        prefs: { sidecarModel: valueToSave || null },
      });
    };
    if (immediate) {
      commit();
      return;
    }
    modelSaveTimer = window.setTimeout(() => {
      modelSaveTimer = null;
      commit();
    }, 260);
  };

  const sidecarModelField = document.createElement("div");
  sidecarModelField.className = "weather-settings-model-field";

  const sidecarModelHeader = document.createElement("div");
  sidecarModelHeader.className = "weather-settings-model-header";

  const sidecarModelTitle = document.createElement("span");
  sidecarModelTitle.className = "weather-settings-label";
  sidecarModelTitle.textContent = "Sidecar model override";

  const clearModelButton = document.createElement("button");
  clearModelButton.type = "button";
  clearModelButton.className = "weather-settings-link-btn";
  clearModelButton.textContent = "Use profile default";
  clearModelButton.hidden = true;
  clearModelButton.addEventListener("click", () => {
    if (modelCombobox) modelCombobox.update({ value: "" });
    if (fallbackModelInput) fallbackModelInput.value = "";
    scheduleModelSave("", true);
  });

  sidecarModelHeader.appendChild(sidecarModelTitle);
  sidecarModelHeader.appendChild(clearModelButton);

  const sidecarModelSlot = document.createElement("div");
  sidecarModelSlot.className = "weather-settings-model-slot";

  if (typeof options?.components?.mountModelCombobox === "function") {
    modelCombobox = options.components.mountModelCombobox(sidecarModelSlot, {
      value: "",
      connection: { kind: "llm" },
      appearance: "standard",
      placeholder: "Use connection default model",
      browseHint: "Leave empty to use the selected connection profile's default model.",
      onChange: (value) => {
        clearModelButton.hidden = !value.trim();
        scheduleModelSave(value);
      },
    });
  } else {
    fallbackModelInput = document.createElement("input");
    fallbackModelInput.type = "text";
    fallbackModelInput.className = "weather-settings-input";
    fallbackModelInput.placeholder = "Use connection default model";
    fallbackModelInput.setAttribute("aria-label", "Sidecar model override");
    fallbackModelInput.addEventListener("input", () => {
      clearModelButton.hidden = !fallbackModelInput!.value.trim();
      scheduleModelSave(fallbackModelInput!.value);
    });
    fallbackModelInput.addEventListener("change", () => {
      scheduleModelSave(fallbackModelInput!.value, true);
    });
    sidecarModelSlot.appendChild(fallbackModelInput);
  }

  sidecarModelField.appendChild(sidecarModelHeader);
  sidecarModelField.appendChild(sidecarModelSlot);

  const sidecarActions = document.createElement("div");
  sidecarActions.className = "weather-settings-actions";

  const analyzeNowButton = document.createElement("button");
  analyzeNowButton.type = "button";
  analyzeNowButton.className = "weather-settings-button weather-settings-button-primary";
  analyzeNowButton.textContent = "Analyze scene now";
  analyzeNowButton.addEventListener("click", () => {
    sendToBackend({ type: "extract_now" });
  });

  const refreshConnectionsButton = document.createElement("button");
  refreshConnectionsButton.type = "button";
  refreshConnectionsButton.className = "weather-settings-button";
  refreshConnectionsButton.textContent = "Refresh profiles";
  refreshConnectionsButton.addEventListener("click", () => {
    sendToBackend({ type: "refresh_connections" });
  });

  sidecarActions.appendChild(analyzeNowButton);
  sidecarActions.appendChild(refreshConnectionsButton);

  const migrateTagsButton = document.createElement("button");
  migrateTagsButton.type = "button";
  migrateTagsButton.className = "weather-settings-button";
  migrateTagsButton.textContent = "Migrate legacy tags in this chat";
  migrateTagsButton.title = "Converts old <weather-state> tags in this chat into hidden message metadata and strips the XML from prose.";
  migrateTagsButton.addEventListener("click", () => {
    sendToBackend({ type: "migrate_chat_tags" });
  });

  const sidecarStatusCopy = document.createElement("p");
  sidecarStatusCopy.className = "weather-settings-section-copy";
  sidecarStatusCopy.hidden = true;

  const sidecarTriggerSelect = document.createElement("select");
  sidecarTriggerSelect.className = "weather-settings-select";
  sidecarTriggerSelect.innerHTML = `
    <option value="every-turn">Every assistant turn</option>
    <option value="smart">Smart skip (skip short pure dialogue)</option>
    <option value="every-n-turns">Every N assistant turns</option>
    <option value="manual-only">Manual only (Analyze button)</option>
  `;
  sidecarTriggerSelect.addEventListener("change", () => {
    sendToBackend({
      type: "save_prefs",
      prefs: { sidecarTriggerMode: sidecarTriggerSelect.value as SidecarTriggerMode },
    });
  });
  const sidecarTriggerLabel = createLabeledInput("Extraction cadence", sidecarTriggerSelect);

  const sidecarIntervalInput = document.createElement("input");
  sidecarIntervalInput.type = "number";
  sidecarIntervalInput.className = "weather-settings-input";
  sidecarIntervalInput.min = "2";
  sidecarIntervalInput.max = "10";
  sidecarIntervalInput.step = "1";
  sidecarIntervalInput.value = "2";
  sidecarIntervalInput.addEventListener("change", () => {
    const val = Math.min(10, Math.max(2, Math.round(Number(sidecarIntervalInput.value) || 2)));
    sidecarIntervalInput.value = String(val);
    sendToBackend({ type: "save_prefs", prefs: { sidecarIntervalTurns: val } });
  });
  const sidecarIntervalLabel = createLabeledInput("Extract every N turns", sidecarIntervalInput);

  const sensoryCuesLabel = document.createElement("label");
  sensoryCuesLabel.className = "weather-settings-label";
  sensoryCuesLabel.textContent = "Include sensory & shift cues in prompt";
  const sensoryCuesToggle = document.createElement("input");
  sensoryCuesToggle.type = "checkbox";
  sensoryCuesToggle.className = "weather-settings-checkbox";
  sensoryCuesToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { includeSensoryCues: sensoryCuesToggle.checked } });
  });
  sensoryCuesLabel.appendChild(sensoryCuesToggle);

  sidecarGroup.appendChild(sidecarCopy);
  sidecarGroup.appendChild(sidecarConnectionLabel);
  sidecarGroup.appendChild(sidecarModelField);
  sidecarGroup.appendChild(sidecarTriggerLabel);
  sidecarGroup.appendChild(sidecarIntervalLabel);
  sidecarGroup.appendChild(sidecarActions);
  sidecarGroup.appendChild(migrateTagsButton);
  sidecarGroup.appendChild(sidecarStatusCopy);

  const promptRecommended = document.createElement("div");
  promptRecommended.className = "weather-settings-copy-group";

  const promptRecommendedLabel = document.createElement("strong");
  promptRecommendedLabel.className = "weather-settings-copy-title";
  promptRecommendedLabel.textContent = "Legacy tag prompt snippet";

  const promptRecommendedCopy = document.createElement("p");
  promptRecommendedCopy.className = "weather-settings-section-copy";
  promptRecommendedCopy.textContent = "Only needed in Legacy XML tags mode. Place this in the active character or preset system prompt so the main model emits <weather-state> tags.";

  promptRecommended.appendChild(promptRecommendedLabel);
  promptRecommended.appendChild(promptRecommendedCopy);
  promptRecommended.appendChild(createCodeBlock("{{weather_tracker}}"));

  const promptOptional = document.createElement("div");
  promptOptional.className = "weather-settings-copy-group";

  const promptOptionalLabel = document.createElement("strong");
  promptOptionalLabel.className = "weather-settings-copy-title";
  promptOptionalLabel.textContent = "Optional reference macros";

  const promptOptionalCopy = document.createElement("p");
  promptOptionalCopy.className = "weather-settings-section-copy";
  promptOptionalCopy.textContent = "Use {{weather_visual_tags}} for image-generation prompts. Current scene state is injected automatically at the end of context.";

  promptOptional.appendChild(promptOptionalLabel);
  promptOptional.appendChild(promptOptionalCopy);
  promptOptional.appendChild(
    createCodeBlock(
      "{{weather_visual_tags}}\n{{weather_location}} · {{weather_date}} · {{weather_time}} · {{weather_temp}}\n{{weather_condition}} · {{weather_summary}} · {{weather_season}} · {{weather_exposure}}\n{{weather_phenomenon}} · {{weather_moon}} · {{weather_sunrise}} · {{weather_sunset}}\n{{weather_days_elapsed}} · {{weather_forecast}}",
    ),
  );

  promptSection.body.appendChild(trackingModeLabel);
  promptSection.body.appendChild(sensoryCuesLabel);
  promptSection.body.appendChild(sidecarGroup);
  promptSection.body.appendChild(promptRecommended);
  promptSection.body.appendChild(promptOptional);

  const effectsLabel = document.createElement("label");
  effectsLabel.className = "weather-settings-label";
  effectsLabel.textContent = "Animated effects";

  const effectsToggle = document.createElement("input");
  effectsToggle.type = "checkbox";
  effectsToggle.className = "weather-settings-checkbox";
  effectsToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { effectsEnabled: effectsToggle.checked } });
  });
  effectsLabel.appendChild(effectsToggle);

  const lightningLabel = document.createElement("label");
  lightningLabel.className = "weather-settings-label";
  lightningLabel.textContent = "Lightning flashes";

  const lightningToggle = document.createElement("input");
  lightningToggle.type = "checkbox";
  lightningToggle.className = "weather-settings-checkbox";
  lightningToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { lightningFlashEnabled: lightningToggle.checked } });
  });
  lightningLabel.appendChild(lightningToggle);

  const indoorWarmthLabel = document.createElement("label");
  indoorWarmthLabel.className = "weather-settings-label";
  indoorWarmthLabel.textContent = "Indoor hearth glow";
  const indoorWarmthToggle = document.createElement("input");
  indoorWarmthToggle.type = "checkbox";
  indoorWarmthToggle.className = "weather-settings-checkbox";
  indoorWarmthToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { indoorWarmthEnabled: indoorWarmthToggle.checked } });
  });
  indoorWarmthLabel.appendChild(indoorWarmthToggle);

  const parallaxLabel = document.createElement("label");
  parallaxLabel.className = "weather-settings-label";
  parallaxLabel.textContent = "Subtle depth parallax";
  const parallaxToggle = document.createElement("input");
  parallaxToggle.type = "checkbox";
  parallaxToggle.className = "weather-settings-checkbox";
  parallaxToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { parallaxEnabled: parallaxToggle.checked } });
  });
  parallaxLabel.appendChild(parallaxToggle);

  const soundLabel = document.createElement("label");
  soundLabel.className = "weather-settings-label";
  soundLabel.textContent = "Ambient soundscape";

  const soundToggle = document.createElement("input");
  soundToggle.type = "checkbox";
  soundToggle.className = "weather-settings-checkbox";
  soundToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { soundEnabled: soundToggle.checked } });
  });
  soundLabel.appendChild(soundToggle);

  const soundWarmthLabel = document.createElement("label");
  soundWarmthLabel.className = "weather-settings-label";
  soundWarmthLabel.textContent = "Soft ASMR warmth";

  const soundWarmthToggle = document.createElement("input");
  soundWarmthToggle.type = "checkbox";
  soundWarmthToggle.className = "weather-settings-checkbox";
  soundWarmthToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { soundWarmthEnabled: soundWarmthToggle.checked } });
  });
  soundWarmthLabel.appendChild(soundWarmthToggle);

  const soundBiomeSelect = document.createElement("select");
  soundBiomeSelect.className = "weather-settings-select";
  soundBiomeSelect.innerHTML = `
    <option value="auto">Auto (from location &amp; summary)</option>
    <option value="coastal">Coastal (ocean tide &amp; gulls)</option>
    <option value="nautical">Nautical (sea swell, rigging &amp; harbor)</option>
    <option value="water">Water (woodland brook)</option>
    <option value="forest">Forest (owls, birds &amp; night meadow)</option>
    <option value="urban">Urban (distant city hum)</option>
    <option value="cozy-interior">Cozy Interior (hearth &amp; quiet clock)</option>
    <option value="alpine">Alpine (highland wind &amp; cold air)</option>
    <option value="desert">Desert (dry breeze &amp; sand grit)</option>
    <option value="none">None (weather only)</option>
  `;
  soundBiomeSelect.addEventListener("change", () => {
    sendToBackend({
      type: "save_prefs",
      prefs: { soundBiomeOverride: soundBiomeSelect.value as SoundscapeBiomeOverride },
    });
  });
  const soundBiomeLabel = createLabeledInput("Biome ambience", soundBiomeSelect);

  const soundMixPresetSelect = document.createElement("select");
  soundMixPresetSelect.className = "weather-settings-select";
  soundMixPresetSelect.innerHTML = `
    <option value="balanced">Balanced (natural acoustics)</option>
    <option value="asmr">Cozy ASMR (intimate, warm, quiet thunder)</option>
    <option value="cinematic">Cinematic (dramatic storms &amp; shimmer)</option>
    <option value="study">Deep Focus / Study (steady beds, low distractions)</option>
  `;
  soundMixPresetSelect.addEventListener("change", () => {
    sendToBackend({
      type: "save_prefs",
      prefs: { soundMixPreset: soundMixPresetSelect.value as SoundscapeMixPreset },
    });
  });
  const soundMixPresetLabel = createLabeledInput("Acoustic mix preset", soundMixPresetSelect);

  const soundDuckLabel = document.createElement("label");
  soundDuckLabel.className = "weather-settings-label";
  soundDuckLabel.textContent = "Duck during TTS / voice playback";
  const soundDuckToggle = document.createElement("input");
  soundDuckToggle.type = "checkbox";
  soundDuckToggle.className = "weather-settings-checkbox";
  soundDuckToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { soundDuckOnTts: soundDuckToggle.checked } });
  });
  soundDuckLabel.appendChild(soundDuckToggle);

  const soundBackgroundLabel = document.createElement("label");
  soundBackgroundLabel.className = "weather-settings-label";
  soundBackgroundLabel.textContent = "Keep playing in background tabs";
  const soundBackgroundToggle = document.createElement("input");
  soundBackgroundToggle.type = "checkbox";
  soundBackgroundToggle.className = "weather-settings-checkbox";
  soundBackgroundToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { soundPlayInBackground: soundBackgroundToggle.checked } });
  });
  soundBackgroundLabel.appendChild(soundBackgroundToggle);

  // Live Active Soundscape Layers readout
  const activeLayersWrap = document.createElement("div");
  activeLayersWrap.className = "weather-settings-active-layers";
  const activeLayersHeader = document.createElement("div");
  activeLayersHeader.className = "weather-settings-active-layers-header";
  const activeLayersTitle = document.createElement("span");
  activeLayersTitle.className = "weather-settings-copy-title";
  activeLayersTitle.textContent = "Active sound layers";
  const activeLayersAcoustics = document.createElement("span");
  activeLayersAcoustics.className = "weather-settings-active-layers-acoustics";
  activeLayersAcoustics.textContent = "Inactive";
  activeLayersHeader.appendChild(activeLayersTitle);
  activeLayersHeader.appendChild(activeLayersAcoustics);
  const activeLayersChips = document.createElement("div");
  activeLayersChips.className = "weather-settings-layer-chips";
  activeLayersWrap.appendChild(activeLayersHeader);
  activeLayersWrap.appendChild(activeLayersChips);

  // Per-chat custom ambient track slot
  const customTrackWrap = document.createElement("div");
  customTrackWrap.className = "weather-settings-copy-group weather-settings-custom-track";
  const customTrackHeader = document.createElement("div");
  customTrackHeader.className = "weather-settings-model-header";
  const customTrackTitle = document.createElement("strong");
  customTrackTitle.className = "weather-settings-copy-title";
  customTrackTitle.textContent = "Per-chat custom ambient loop";
  const customTrackClearBtn = document.createElement("button");
  customTrackClearBtn.type = "button";
  customTrackClearBtn.className = "weather-settings-link-btn";
  customTrackClearBtn.textContent = "Remove";
  customTrackClearBtn.hidden = true;
  customTrackClearBtn.addEventListener("click", () => {
    sendToBackend({ type: "clear_custom_track" });
  });
  customTrackHeader.appendChild(customTrackTitle);
  customTrackHeader.appendChild(customTrackClearBtn);

  const customTrackCopy = document.createElement("p");
  customTrackCopy.className = "weather-settings-section-copy";
  customTrackCopy.textContent = "Layer a custom MP3, OGG, or WAV loop (max 6 MB) for this chat — tavern lute, starship deck, or cafe hum.";

  const customTrackFileInput = document.createElement("input");
  customTrackFileInput.type = "file";
  customTrackFileInput.accept = "audio/*";
  customTrackFileInput.hidden = true;

  const customTrackUploadBtn = document.createElement("button");
  customTrackUploadBtn.type = "button";
  customTrackUploadBtn.className = "weather-settings-button";
  customTrackUploadBtn.textContent = "Upload audio loop…";
  customTrackUploadBtn.addEventListener("click", () => {
    customTrackFileInput.value = "";
    customTrackFileInput.click();
  });

  const customTrackStatus = document.createElement("p");
  customTrackStatus.className = "weather-settings-section-copy";
  customTrackStatus.hidden = true;

  const customTrackControls = document.createElement("div");
  customTrackControls.className = "weather-settings-custom-track-controls";
  customTrackControls.hidden = true;

  const customTrackEnableLabel = document.createElement("label");
  customTrackEnableLabel.className = "weather-settings-label";
  customTrackEnableLabel.textContent = "Play custom track";
  const customTrackEnableToggle = document.createElement("input");
  customTrackEnableToggle.type = "checkbox";
  customTrackEnableToggle.className = "weather-settings-checkbox";
  customTrackEnableToggle.addEventListener("change", () => {
    sendToBackend({ type: "update_custom_track", enabled: customTrackEnableToggle.checked });
  });
  customTrackEnableLabel.appendChild(customTrackEnableToggle);

  const customTrackRoutingSelect = document.createElement("select");
  customTrackRoutingSelect.className = "weather-settings-select";
  customTrackRoutingSelect.innerHTML = `
    <option value="room">Room (near space, clear indoors)</option>
    <option value="exterior">Exterior (muffled by indoor walls)</option>
  `;
  customTrackRoutingSelect.addEventListener("change", () => {
    sendToBackend({
      type: "update_custom_track",
      routing: customTrackRoutingSelect.value as CustomAmbientTrackRouting,
    });
  });
  const customTrackRoutingLabel = createLabeledInput("Acoustic routing", customTrackRoutingSelect);

  const customTrackVolumeLabel = document.createElement("label");
  customTrackVolumeLabel.className = "weather-settings-label";
  customTrackVolumeLabel.textContent = "Track volume";
  const customTrackVolumeRow = document.createElement("div");
  customTrackVolumeRow.className = "weather-settings-row";
  const customTrackVolumeSlider = document.createElement("input");
  customTrackVolumeSlider.type = "range";
  customTrackVolumeSlider.className = "weather-settings-range";
  customTrackVolumeSlider.setAttribute("aria-label", "Custom ambient track volume");
  customTrackVolumeSlider.min = "0.00";
  customTrackVolumeSlider.max = "1.00";
  customTrackVolumeSlider.step = "0.05";
  const customTrackVolumeValue = document.createElement("span");
  customTrackVolumeValue.className = "weather-settings-value";
  customTrackVolumeSlider.addEventListener("input", () => {
    const vol = Number.parseFloat(customTrackVolumeSlider.value);
    customTrackVolumeValue.textContent = `${Math.round(vol * 100)}%`;
    customTrackVolumeSlider.setAttribute("aria-valuetext", customTrackVolumeValue.textContent);
    sendToBackend({ type: "update_custom_track", volume: vol });
  });
  customTrackVolumeRow.appendChild(customTrackVolumeSlider);
  customTrackVolumeRow.appendChild(customTrackVolumeValue);
  customTrackVolumeLabel.appendChild(customTrackVolumeRow);

  customTrackControls.appendChild(customTrackEnableLabel);
  customTrackControls.appendChild(customTrackRoutingLabel);
  customTrackControls.appendChild(customTrackVolumeLabel);

  customTrackFileInput.addEventListener("change", async () => {
    const file = customTrackFileInput.files?.[0];
    if (!file) return;
    if (file.size > MAX_CUSTOM_TRACK_BYTES) {
      customTrackStatus.hidden = false;
      customTrackStatus.textContent = `File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max is 6 MB.`;
      return;
    }
    customTrackStatus.hidden = false;
    customTrackStatus.textContent = `Uploading "${file.name}"…`;
    try {
      const buffer = await file.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      sendToBackend({
        type: "upload_custom_track",
        name: file.name,
        base64,
        routing: (customTrackRoutingSelect.value as CustomAmbientTrackRouting) || "room",
      });
    } catch {
      customTrackStatus.textContent = "Could not read the selected audio file.";
    }
  });

  customTrackWrap.appendChild(customTrackHeader);
  customTrackWrap.appendChild(customTrackCopy);
  customTrackWrap.appendChild(customTrackFileInput);
  customTrackWrap.appendChild(customTrackUploadBtn);
  customTrackWrap.appendChild(customTrackStatus);
  customTrackWrap.appendChild(customTrackControls);

  const soundHearthSelect = document.createElement("select");
  soundHearthSelect.className = "weather-settings-select";
  soundHearthSelect.innerHTML = `
    <option value="auto">Auto (winter indoors &amp; embers)</option>
    <option value="on">Always on (cozy fireplace)</option>
    <option value="off">Off</option>
  `;
  soundHearthSelect.addEventListener("change", () => {
    sendToBackend({
      type: "save_prefs",
      prefs: { soundHearthMode: soundHearthSelect.value as SoundscapeHearthMode },
    });
  });
  const soundHearthLabel = createLabeledInput("Cozy hearth", soundHearthSelect);

  const waterLabel = document.createElement("label");
  waterLabel.className = "weather-settings-label";
  waterLabel.textContent = "Ocean & brook water";

  const waterToggle = document.createElement("input");
  waterToggle.type = "checkbox";
  waterToggle.className = "weather-settings-checkbox";
  waterToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { waterEnabled: waterToggle.checked } });
  });
  waterLabel.appendChild(waterToggle);

  const wildlifeLabel = document.createElement("label");
  wildlifeLabel.className = "weather-settings-label";
  wildlifeLabel.textContent = "Wildlife & nature calls";

  const wildlifeToggle = document.createElement("input");
  wildlifeToggle.type = "checkbox";
  wildlifeToggle.className = "weather-settings-checkbox";
  wildlifeToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { wildlifeEnabled: wildlifeToggle.checked } });
  });
  wildlifeLabel.appendChild(wildlifeToggle);

  const airBedLabel = document.createElement("label");
  airBedLabel.className = "weather-settings-label";
  airBedLabel.textContent = "Air bed / room tone";

  const airBedToggle = document.createElement("input");
  airBedToggle.type = "checkbox";
  airBedToggle.className = "weather-settings-checkbox";
  airBedToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { airBedEnabled: airBedToggle.checked } });
  });
  airBedLabel.appendChild(airBedToggle);

  const phenomenaAudioLabel = document.createElement("label");
  phenomenaAudioLabel.className = "weather-settings-label";
  phenomenaAudioLabel.textContent = "Phenomena & wind chimes";

  const phenomenaAudioToggle = document.createElement("input");
  phenomenaAudioToggle.type = "checkbox";
  phenomenaAudioToggle.className = "weather-settings-checkbox";
  phenomenaAudioToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { phenomenaAudioEnabled: phenomenaAudioToggle.checked } });
  });
  phenomenaAudioLabel.appendChild(phenomenaAudioToggle);

  const settingsVolumeControls: Partial<
    Record<SoundVolumeChannel, { slider: HTMLInputElement; value: HTMLSpanElement }>
  > = {};

  const createSettingsVolumeRow = (channel: SoundVolumeChannel, labelText: string): HTMLLabelElement => {
    const label = document.createElement("label");
    label.className = "weather-settings-label";
    label.textContent = labelText;

    const row = document.createElement("div");
    row.className = "weather-settings-row";

    const slider = document.createElement("input");
    slider.type = "range";
    slider.className = "weather-settings-range";
    slider.setAttribute("aria-label", labelText);
    slider.min = "0.00";
    slider.max = "1.00";
    slider.step = "0.05";

    const value = document.createElement("span");
    value.className = "weather-settings-value";

    slider.addEventListener("input", () => {
      const nextVol = Number.parseFloat(slider.value);
      value.textContent = `${Math.round(nextVol * 100)}%`;
      slider.setAttribute("aria-valuetext", value.textContent);
      sendToBackend({ type: "save_prefs", prefs: { [channel]: nextVol } });
    });

    row.appendChild(slider);
    row.appendChild(value);
    label.appendChild(row);
    settingsVolumeControls[channel] = { slider, value };
    return label;
  };

  const soundVolumeLabel = createSettingsVolumeRow("soundVolume", "Master volume");
  const rainVolumeLabel = createSettingsVolumeRow("rainVolume", "Rain volume");
  const windVolumeLabel = createSettingsVolumeRow("windVolume", "Wind volume");
  const thunderVolumeLabel = createSettingsVolumeRow("thunderVolume", "Thunder volume");
  const ambienceVolumeLabel = createSettingsVolumeRow("ambienceVolume", "Ambience & phenomena volume");

  const layerLabel = document.createElement("label");
  layerLabel.className = "weather-settings-label";
  layerLabel.textContent = "Effect placement";

  const layerSelect = document.createElement("select");
  layerSelect.className = "weather-settings-select";
  layerSelect.innerHTML = `
    <option value="back">Back only</option>
    <option value="front">Front only</option>
    <option value="both">Front and back</option>
  `;
  layerSelect.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { layerMode: layerSelect.value } });
  });
  layerLabel.appendChild(layerSelect);

  const temperatureUnitLabel = document.createElement("label");
  temperatureUnitLabel.className = "weather-settings-label";
  temperatureUnitLabel.textContent = "Temperature unit";

  const temperatureUnitSelect = document.createElement("select");
  temperatureUnitSelect.className = "weather-settings-select";
  temperatureUnitSelect.innerHTML = `
    <option value="fahrenheit">Fahrenheit</option>
    <option value="celsius">Celsius</option>
  `;
  temperatureUnitSelect.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { temperatureUnit: temperatureUnitSelect.value } });
  });
  temperatureUnitLabel.appendChild(temperatureUnitSelect);

  const intensityLabel = document.createElement("label");
  intensityLabel.className = "weather-settings-label";
  intensityLabel.textContent = "Animation intensity";

  const intensityRow = document.createElement("div");
  intensityRow.className = "weather-settings-row";

  const intensitySlider = document.createElement("input");
  intensitySlider.type = "range";
  intensitySlider.className = "weather-settings-range";
  intensitySlider.setAttribute("aria-label", "Animation intensity");
  intensitySlider.min = "0.25";
  intensitySlider.max = "1.50";
  intensitySlider.step = "0.05";

  const intensityValue = document.createElement("span");
  intensityValue.className = "weather-settings-value";

  intensitySlider.addEventListener("input", () => {
    pendingIntensity = Number.parseFloat(intensitySlider.value);
    intensityValue.textContent = `${Math.round(pendingIntensity * 100)}%`;
    intensitySlider.setAttribute("aria-valuetext", intensityValue.textContent);
    if (intensitySaveTimer !== null) window.clearTimeout(intensitySaveTimer);
    intensitySaveTimer = window.setTimeout(() => {
      intensitySaveTimer = null;
      const intensity = pendingIntensity;
      pendingIntensity = null;
      if (intensity !== null) sendToBackend({ type: "save_prefs", prefs: { intensity } });
    }, 120);
  });

  intensityRow.appendChild(intensitySlider);
  intensityRow.appendChild(intensityValue);
  intensityLabel.appendChild(intensityRow);

  const motionLabel = document.createElement("label");
  motionLabel.className = "weather-settings-label";
  motionLabel.textContent = "Reduced motion";

  const motionSelect = document.createElement("select");
  motionSelect.className = "weather-settings-select";
  motionSelect.innerHTML = `
    <option value="never">Always animate</option>
    <option value="system">Follow system setting</option>
    <option value="always">Always reduce motion</option>
  `;
  motionSelect.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { reducedMotion: motionSelect.value } });
  });
  motionLabel.appendChild(motionSelect);

  const pauseLabel = document.createElement("label");
  pauseLabel.className = "weather-settings-label";
  pauseLabel.textContent = "Pause motion";

  const pauseToggle = document.createElement("input");
  pauseToggle.type = "checkbox";
  pauseToggle.className = "weather-settings-checkbox";
  pauseToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { pauseEffects: pauseToggle.checked } });
  });
  pauseLabel.appendChild(pauseToggle);

  const clockLabel = document.createElement("label");
  clockLabel.className = "weather-settings-label";
  clockLabel.textContent = "HUD clock";

  const clockSelect = document.createElement("select");
  clockSelect.className = "weather-settings-select";
  clockSelect.innerHTML = `
    <option value="auto">Story time, live in manual lock</option>
    <option value="live">Always follow real time</option>
    <option value="story">Always follow story time</option>
  `;
  clockSelect.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { clockMode: clockSelect.value } });
  });
  clockLabel.appendChild(clockSelect);

  const forecastLabel = document.createElement("label");
  forecastLabel.className = "weather-settings-label";
  forecastLabel.textContent = "Show forecast outlook";

  const forecastToggle = document.createElement("input");
  forecastToggle.type = "checkbox";
  forecastToggle.className = "weather-settings-checkbox";
  forecastToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { showForecast: forecastToggle.checked } });
  });
  forecastLabel.appendChild(forecastToggle);

  const transitionsLabel = document.createElement("label");
  transitionsLabel.className = "weather-settings-label";
  transitionsLabel.textContent = "Blend scene changes";

  const transitionsToggle = document.createElement("input");
  transitionsToggle.type = "checkbox";
  transitionsToggle.className = "weather-settings-checkbox";
  transitionsToggle.addEventListener("change", () => {
    sendToBackend({ type: "save_prefs", prefs: { transitionsEnabled: transitionsToggle.checked } });
  });
  transitionsLabel.appendChild(transitionsToggle);

  effectsSection.body.appendChild(effectsLabel);
  effectsSection.body.appendChild(lightningLabel);
  effectsSection.body.appendChild(indoorWarmthLabel);
  effectsSection.body.appendChild(parallaxLabel);
  soundSection.body.appendChild(soundLabel);
  soundSection.body.appendChild(activeLayersWrap);
  soundSection.body.appendChild(soundMixPresetLabel);
  soundSection.body.appendChild(soundWarmthLabel);
  soundSection.body.appendChild(soundDuckLabel);
  soundSection.body.appendChild(soundBackgroundLabel);
  soundSection.body.appendChild(soundBiomeLabel);
  soundSection.body.appendChild(soundHearthLabel);
  soundSection.body.appendChild(waterLabel);
  soundSection.body.appendChild(wildlifeLabel);
  soundSection.body.appendChild(airBedLabel);
  soundSection.body.appendChild(phenomenaAudioLabel);
  soundSection.body.appendChild(soundVolumeLabel);
  soundSection.body.appendChild(rainVolumeLabel);
  soundSection.body.appendChild(windVolumeLabel);
  soundSection.body.appendChild(thunderVolumeLabel);
  soundSection.body.appendChild(ambienceVolumeLabel);
  soundSection.body.appendChild(customTrackWrap);
  placementSection.body.appendChild(layerLabel);
  placementSection.body.appendChild(temperatureUnitLabel);
  motionSection.body.appendChild(intensityLabel);
  motionSection.body.appendChild(motionLabel);
  motionSection.body.appendChild(pauseLabel);
  motionSection.body.appendChild(transitionsLabel);
  motionSection.body.appendChild(clockLabel);
  motionSection.body.appendChild(forecastLabel);

  const manualCard = document.createElement("section");
  manualCard.className = "weather-settings-manual-card weather-settings-glass-panel";

  const manualHeader = document.createElement("div");
  manualHeader.className = "weather-settings-manual-header";

  const manualTitleWrap = document.createElement("div");
  manualTitleWrap.className = "weather-settings-manual-titlewrap";

  const manualEyebrow = document.createElement("span");
  manualEyebrow.className = "weather-settings-section-title";
  manualEyebrow.textContent = "Manual scene";

  const manualTitle = document.createElement("strong");
  manualTitle.textContent = "Lock the current chat to a custom weather scene";

  manualTitleWrap.appendChild(manualEyebrow);
  manualTitleWrap.appendChild(manualTitle);

  const manualModePill = document.createElement("span");
  manualModePill.className = "weather-settings-status-pill";

  manualHeader.appendChild(manualTitleWrap);
  manualHeader.appendChild(manualModePill);

  const manualHint = document.createElement("p");
  manualHint.className = "weather-settings-manual-hint";
  manualHint.textContent = "Quick presets apply immediately. The full editor below lets you refine the current scene and keep it locked until you resume story sync.";

  const manualError = document.createElement("p");
  manualError.id = `${instanceId}-error`;
  manualError.className = "weather-settings-error";
  manualError.setAttribute("role", "alert");
  manualError.hidden = true;

  const manualToggle = document.createElement("input");
  manualToggle.type = "checkbox";
  manualToggle.className = "weather-settings-checkbox";
  const manualToggleLabel = createLabeledInput("Manual override", manualToggle);

  const presetGrid = document.createElement("div");
  presetGrid.className = "weather-settings-preset-grid";
  const presetButtons = new Map<string, HTMLButtonElement>();

  const conditionSelect = document.createElement("select");
  conditionSelect.className = "weather-settings-select";
  conditionSelect.innerHTML = CONDITIONS.map((condition) => `<option value="${condition}">${condition.charAt(0).toUpperCase()}${condition.slice(1)}</option>`).join("");

  const paletteSelect = document.createElement("select");
  paletteSelect.className = "weather-settings-select";
  paletteSelect.innerHTML = PALETTES.map((palette) => `<option value="${palette}">${palette.charAt(0).toUpperCase()}${palette.slice(1)}</option>`).join("");

  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.className = "weather-settings-input";

  const locationInput = document.createElement("input");
  locationInput.type = "text";
  locationInput.className = "weather-settings-input";
  locationInput.placeholder = "Moon Harbor";

  const timeInput = document.createElement("input");
  timeInput.type = "text";
  timeInput.className = "weather-settings-input";
  timeInput.placeholder = "3:00 PM";

  const temperatureInput = document.createElement("input");
  temperatureInput.type = "text";
  temperatureInput.className = "weather-settings-input";
  temperatureInput.placeholder = "61F or 16C";

  const windInput = document.createElement("input");
  windInput.type = "text";
  windInput.className = "weather-settings-input";
  windInput.placeholder = "breezy";

  const windDirectionSelect = document.createElement("select");
  windDirectionSelect.className = "weather-settings-select";
  windDirectionSelect.setAttribute("aria-label", "Wind direction");
  windDirectionSelect.innerHTML = WEATHER_WIND_DIRECTIONS.map((direction) =>
    `<option value="${direction}">${direction.charAt(0).toUpperCase()}${direction.slice(1)}</option>`,
  ).join("");

  // An empty value means "no override", so the season keeps being derived from
  // the story date instead of being frozen to whatever the date implied before.
  const seasonSelect = document.createElement("select");
  seasonSelect.className = "weather-settings-select";
  seasonSelect.innerHTML = [
    `<option value="">Derived from date</option>`,
    ...WEATHER_SEASONS.map((season) => `<option value="${season}">${season.charAt(0).toUpperCase()}${season.slice(1)}</option>`),
  ].join("");

  const exposureSelect = document.createElement("select");
  exposureSelect.className = "weather-settings-select";
  exposureSelect.innerHTML = WEATHER_EXPOSURES.map(
    (exposure) => `<option value="${exposure}">${formatLabelWords(exposure)}</option>`,
  ).join("");

  const phenomenonSelect = document.createElement("select");
  phenomenonSelect.className = "weather-settings-select";
  phenomenonSelect.innerHTML = WEATHER_PHENOMENA.map(
    (phenomenon) => `<option value="${phenomenon}">${formatLabelWords(phenomenon)}</option>`,
  ).join("");

  const windControls = document.createElement("div");
  windControls.className = "weather-settings-wind-controls";
  windControls.appendChild(windInput);
  windControls.appendChild(windDirectionSelect);

  const summaryInput = document.createElement("input");
  summaryInput.type = "text";
  summaryInput.className = "weather-settings-input";
  summaryInput.placeholder = "Steady afternoon rain";

  const forecastInput = document.createElement("textarea");
  forecastInput.className = "weather-settings-input weather-settings-textarea";
  forecastInput.setAttribute("aria-label", "Outlook");
  forecastInput.rows = 3;
  forecastInput.placeholder = "2026-01-16: snow, 30F, heavy flurries";
  forecastInput.spellcheck = false;

  const forecastHint = document.createElement("p");
  forecastHint.id = `${instanceId}-forecast-hint`;
  forecastHint.className = "weather-settings-section-copy";
  forecastHint.textContent = forecastTextHint();
  forecastInput.setAttribute("aria-describedby", `${forecastHint.id} ${manualError.id}`);

  const forecastField = document.createElement("div");
  forecastField.className = "weather-settings-forecast-field";
  forecastField.appendChild(forecastInput);
  forecastField.appendChild(forecastHint);

  const sceneIntensityRow = document.createElement("div");
  sceneIntensityRow.className = "weather-settings-row";
  const sceneIntensity = document.createElement("input");
  sceneIntensity.type = "range";
  sceneIntensity.className = "weather-settings-range";
  sceneIntensity.setAttribute("aria-label", "Scene intensity");
  sceneIntensity.min = "0.00";
  sceneIntensity.max = "1.00";
  sceneIntensity.step = "0.05";
  const sceneIntensityValue = document.createElement("span");
  sceneIntensityValue.className = "weather-settings-value";
  sceneIntensity.addEventListener("input", () => {
    markManualDraftDirty();
    sceneIntensityValue.textContent = `${Math.round(Number.parseFloat(sceneIntensity.value) * 100)}%`;
    sceneIntensity.setAttribute("aria-valuetext", sceneIntensityValue.textContent);
  });
  sceneIntensityRow.appendChild(sceneIntensity);
  sceneIntensityRow.appendChild(sceneIntensityValue);

  const fields = {
    conditionSelect,
    paletteSelect,
    seasonSelect,
    exposureSelect,
    phenomenonSelect,
    locationInput,
    dateInput,
    timeInput,
    temperatureInput,
    windInput,
    windDirectionSelect,
    summaryInput,
    forecastInput,
    sceneIntensity,
    sceneIntensityValue,
  };

  let currentState: WeatherState | null = null;
  let currentChatId: string | null | undefined;
  let manualDraftDirty = false;
  let intensitySaveTimer: number | null = null;
  let pendingIntensity: number | null = null;

  const manualFields = [
    conditionSelect,
    paletteSelect,
    seasonSelect,
    exposureSelect,
    phenomenonSelect,
    dateInput,
    locationInput,
    timeInput,
    temperatureInput,
    windInput,
    windDirectionSelect,
    summaryInput,
    forecastInput,
    sceneIntensity,
  ];

  const clearManualError = () => {
    manualError.hidden = true;
    manualError.textContent = "";
    for (const field of manualFields) field.removeAttribute("aria-invalid");
  };

  const markManualDraftDirty = () => {
    manualDraftDirty = true;
    clearManualError();
  };

  for (const field of [
    conditionSelect,
    paletteSelect,
    seasonSelect,
    exposureSelect,
    phenomenonSelect,
    dateInput,
    locationInput,
    timeInput,
    temperatureInput,
    windInput,
    windDirectionSelect,
    summaryInput,
    forecastInput,
  ]) {
    field.addEventListener("input", markManualDraftDirty);
    field.addEventListener("change", markManualDraftDirty);
  }
  for (const field of [dateInput, timeInput, temperatureInput]) field.setAttribute("aria-describedby", manualError.id);

  const buildManualState = (): Partial<WeatherState> => ({
    location: locationInput.value.trim() || currentState?.location,
    date: dateInput.value || currentState?.date,
    time: timeInput.value.trim() || currentState?.time,
    condition: conditionSelect.value as WeatherCondition,
    summary: summaryInput.value.trim() || currentState?.summary,
    temperature: temperatureInput.value.trim() || currentState?.temperature,
    wind: windInput.value.trim() || currentState?.wind,
    windDirection: windDirectionSelect.value as WeatherWindDirection,
    palette: paletteSelect.value as WeatherPalette,
    // Null survives JSON transport and explicitly clears the previous override.
    seasonOverride: (seasonSelect.value || null) as WeatherSeason | null,
    exposure: exposureSelect.value as WeatherExposure,
    phenomenon: phenomenonSelect.value as WeatherPhenomenon,
    forecast: decodeForecastText(forecastInput.value).entries,
    intensity: Number.parseFloat(sceneIntensity.value),
    source: "manual",
  });

  const updatePresetSelection = (state: WeatherState | null) => {
    const activePresetId = matchWeatherScenePreset(state);
    for (const [presetId, button] of presetButtons) {
      button.classList.toggle("weather-settings-preset-active", presetId === activePresetId);
      button.setAttribute("aria-pressed", String(presetId === activePresetId));
    }
  };

  const showManualError = (message: string, field: HTMLElement): false => {
    clearManualError();
    manualError.textContent = message;
    manualError.hidden = false;
    field.setAttribute("aria-invalid", "true");
    field.focus();
    return false;
  };

  const applyManualState = (state?: Partial<WeatherState>): boolean => {
    const nextState = state ?? buildManualState();
    const hasDate = typeof nextState.date === "string" && nextState.date.trim();
    const hasTime = typeof nextState.time === "string" && nextState.time.trim();
    if ((hasDate && !hasTime) || (!hasDate && hasTime) || (hasDate && hasTime && parseStoryDateTime(nextState.date!, nextState.time!) === null)) {
      return showManualError("Use a valid story date and time, such as 2026-01-15 and 3:00 PM.", hasDate ? timeInput : dateInput);
    }
    if (typeof nextState.temperature === "string" && nextState.temperature.trim() && !normalizeTemperatureToken(nextState.temperature)) {
      return showManualError("Temperature must include a numeric value and F or C, such as 61F or 16C.", temperatureInput);
    }
    // Forecast lines are validated from the editor text rather than from the
    // decoded entries, because decoding drops unparseable lines and would
    // otherwise apply a silently incomplete outlook.
    if (state === undefined) {
      const forecast = decodeForecastText(forecastInput.value);
      if (forecast.invalidLines.length > 0) {
        return showManualError(`Fix the outlook line "${
          forecast.invalidLines[0].slice(0, 40)
        }". Use one day per line, such as 2026-01-16: snow, 30F, heavy flurries.`, forecastInput);
      }
      if (forecast.duplicateDates.length > 0) return showManualError(`Use ${forecast.duplicateDates[0]} only once in the outlook.`, forecastInput);
      if (forecast.exceedsDayLimit) return showManualError(`The outlook supports up to ${MAX_FORECAST_DAYS} days. Remove the extra days before applying.`, forecastInput);
    }
    manualDraftDirty = false;
    clearManualError();
    manualToggle.checked = true;
    sendToBackend({ type: "set_manual_state", state: nextState });
    return true;
  };

  for (const preset of WEATHER_SCENE_PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "weather-settings-preset";
    button.innerHTML = `
      <span class="weather-settings-preset-label">${preset.label}</span>
      <span class="weather-settings-preset-copy">${preset.description}</span>
    `;
    button.addEventListener("click", () => {
      const nextState = buildPresetWeatherState(preset.id, currentState);
      if (!nextState) return;
      applyStateToInputs({ ...(currentState ?? {}), ...nextState }, fields);
      manualDraftDirty = false;
      applyManualState(nextState);
    });
    presetButtons.set(preset.id, button);
    presetGrid.appendChild(button);
  }

  manualToggle.addEventListener("change", () => {
    if (manualToggle.checked) {
      if (!applyManualState()) manualToggle.checked = currentState?.source === "manual";
    } else {
      manualDraftDirty = false;
      clearManualError();
      sendToBackend({ type: "clear_manual_override" });
    }
  });

  const manualGrid = document.createElement("div");
  manualGrid.className = "weather-settings-manual-grid";
  manualGrid.appendChild(createLabeledInput("Condition", conditionSelect));
  manualGrid.appendChild(createLabeledInput("Palette", paletteSelect));
  manualGrid.appendChild(createLabeledInput("Season", seasonSelect));
  manualGrid.appendChild(createLabeledInput("Exposure", exposureSelect));
  manualGrid.appendChild(createLabeledInput("Phenomenon", phenomenonSelect));
  manualGrid.appendChild(createLabeledInput("Location", locationInput));
  manualGrid.appendChild(createLabeledInput("Story date", dateInput));
  manualGrid.appendChild(createLabeledInput("Story time", timeInput));
  manualGrid.appendChild(createLabeledInput("Temperature", temperatureInput));
  manualGrid.appendChild(createLabeledInput("Wind", windControls));
  manualGrid.appendChild(createLabeledInput("Summary", summaryInput));

  const forecastFieldLabel = createLabeledInput("Outlook", forecastField);
  forecastFieldLabel.classList.add("weather-settings-manual-field", "weather-settings-manual-field-wide");

  const sceneIntensityLabel = createLabeledInput("Scene intensity", sceneIntensityRow);

  const manualActions = document.createElement("div");
  manualActions.className = "weather-settings-actions";

  const applyButton = document.createElement("button");
  applyButton.type = "button";
  applyButton.className = "weather-settings-button weather-settings-button-primary";
  applyButton.textContent = "Apply manual weather";
  applyButton.addEventListener("click", () => {
    applyManualState();
  });

  const resumeButton = document.createElement("button");
  resumeButton.type = "button";
  resumeButton.className = "weather-settings-button";
  resumeButton.textContent = "Resume story sync";
  resumeButton.addEventListener("click", () => {
    manualToggle.checked = false;
    manualDraftDirty = false;
    clearManualError();
    sendToBackend({ type: "clear_manual_override" });
  });

  manualActions.appendChild(applyButton);
  manualActions.appendChild(resumeButton);

  const timeStepRow = document.createElement("div");
  timeStepRow.className = "weather-settings-stepper-row";
  const timeStepButtons: HTMLButtonElement[] = [];
  const manualSteps: Array<{ step: WeatherTimeStep; label: string }> = [
    { step: "+15m", label: "+15m" },
    { step: "+1h", label: "+1h" },
    { step: "+6h", label: "+6h" },
    { step: "next-dawn", label: "Next dawn" },
    { step: "next-day", label: "+1 day" },
  ];
  for (const item of manualSteps) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "weather-settings-button weather-settings-stepper-btn";
    btn.textContent = item.label;
    btn.addEventListener("click", () => {
      manualDraftDirty = false;
      sendToBackend({ type: "step_time", step: item.step });
    });
    timeStepButtons.push(btn);
    timeStepRow.appendChild(btn);
  }

  manualCard.appendChild(manualHeader);
  manualCard.appendChild(manualHint);
  manualCard.appendChild(manualError);
  manualCard.appendChild(manualToggleLabel);
  manualCard.appendChild(timeStepRow);
  manualCard.appendChild(presetGrid);
  manualCard.appendChild(manualGrid);
  manualCard.appendChild(forecastFieldLabel);
  manualCard.appendChild(sceneIntensityLabel);
  manualCard.appendChild(manualActions);

  // Per-chat World, Calendar & Climate section
  const worldSection = createSection(
    "World, calendar & climate",
    "Configure hemisphere/latitude, fictional calendars, twin moons, and climate rules for this chat.",
  );

  let worldDraftDirty = false;
  const markWorldDirty = () => {
    worldDraftDirty = true;
  };

  const latitudePresetSelect = document.createElement("select");
  latitudePresetSelect.className = "weather-settings-select";
  latitudePresetSelect.innerHTML = [
    ...LATITUDE_PRESETS.map((p) => `<option value="${p.latitude}">${p.label}</option>`),
    `<option value="custom">Custom latitude…</option>`,
  ].join("");

  const latitudeInput = document.createElement("input");
  latitudeInput.type = "number";
  latitudeInput.className = "weather-settings-input";
  latitudeInput.min = "-89";
  latitudeInput.max = "89";
  latitudeInput.step = "1";
  latitudeInput.value = String(DEFAULT_WORLD_CONFIG.latitude);
  latitudeInput.addEventListener("input", () => {
    markWorldDirty();
    const matched = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - Number(latitudeInput.value)) < 0.5);
    latitudePresetSelect.value = matched ? String(matched.latitude) : "custom";
  });
  latitudePresetSelect.addEventListener("change", () => {
    markWorldDirty();
    if (latitudePresetSelect.value !== "custom") {
      latitudeInput.value = latitudePresetSelect.value;
    }
  });

  const calendarModeSelect = document.createElement("select");
  calendarModeSelect.className = "weather-settings-select";
  calendarModeSelect.innerHTML = `
    <option value="gregorian">Gregorian (YYYY-MM-DD)</option>
    <option value="day-counter">Day Counter (Day 1, Day 2…)</option>
    <option value="fantasy">Fantasy Months (e.g. 15 Frostfall)</option>
    <option value="stardate">Stardate (SD 2026.040)</option>
  `;
  calendarModeSelect.addEventListener("change", markWorldDirty);

  const calendarEraInput = document.createElement("input");
  calendarEraInput.type = "text";
  calendarEraInput.className = "weather-settings-input";
  calendarEraInput.placeholder = "Optional era / prefix (e.g. Age of Ash)";
  calendarEraInput.maxLength = 48;
  calendarEraInput.addEventListener("input", markWorldDirty);

  const lunarCycleInput = document.createElement("input");
  lunarCycleInput.type = "number";
  lunarCycleInput.className = "weather-settings-input";
  lunarCycleInput.min = "4";
  lunarCycleInput.max = "120";
  lunarCycleInput.step = "0.5";
  lunarCycleInput.value = String(DEFAULT_WORLD_CONFIG.lunarCycleDays);
  lunarCycleInput.addEventListener("input", markWorldDirty);

  const secondMoonToggle = document.createElement("input");
  secondMoonToggle.type = "checkbox";
  secondMoonToggle.className = "weather-settings-checkbox";
  secondMoonToggle.addEventListener("change", markWorldDirty);
  const secondMoonLabel = createLabeledInput("Enable twin fantasy moon", secondMoonToggle);

  const secondMoonCycleInput = document.createElement("input");
  secondMoonCycleInput.type = "number";
  secondMoonCycleInput.className = "weather-settings-input";
  secondMoonCycleInput.min = "4";
  secondMoonCycleInput.max = "120";
  secondMoonCycleInput.step = "0.5";
  secondMoonCycleInput.value = String(DEFAULT_WORLD_CONFIG.secondMoonCycleDays);
  secondMoonCycleInput.addEventListener("input", markWorldDirty);
  const secondMoonCycleLabel = createLabeledInput("Second moon cycle (days)", secondMoonCycleInput);

  const climateRuleInput = document.createElement("textarea");
  climateRuleInput.className = "weather-settings-textarea";
  climateRuleInput.rows = 2;
  climateRuleInput.maxLength = 240;
  climateRuleInput.placeholder = "Optional world climate constraint (e.g. Perpetual volcanic winter; ashfall instead of snow; temperatures below 32F)";
  climateRuleInput.addEventListener("input", markWorldDirty);

  const worldGrid = document.createElement("div");
  worldGrid.className = "weather-settings-manual-grid";
  worldGrid.appendChild(createLabeledInput("Hemisphere / region", latitudePresetSelect));
  worldGrid.appendChild(createLabeledInput("Latitude (°N / -°S)", latitudeInput));
  worldGrid.appendChild(createLabeledInput("Calendar display", calendarModeSelect));
  worldGrid.appendChild(createLabeledInput("Era / prefix label", calendarEraInput));
  worldGrid.appendChild(createLabeledInput("Lunar cycle (days)", lunarCycleInput));
  worldGrid.appendChild(secondMoonCycleLabel);

  const worldActions = document.createElement("div");
  worldActions.className = "weather-settings-actions";

  const saveWorldButton = document.createElement("button");
  saveWorldButton.type = "button";
  saveWorldButton.className = "weather-settings-button weather-settings-button-primary";
  saveWorldButton.textContent = "Save world settings";
  saveWorldButton.addEventListener("click", () => {
    worldDraftDirty = false;
    sendToBackend({
      type: "save_world_config",
      config: {
        latitude: Number(latitudeInput.value),
        calendarMode: calendarModeSelect.value as WeatherCalendarMode,
        calendarEraLabel: calendarEraInput.value,
        lunarCycleDays: Number(lunarCycleInput.value),
        secondMoonEnabled: secondMoonToggle.checked,
        secondMoonCycleDays: Number(secondMoonCycleInput.value),
        climateRule: climateRuleInput.value,
      },
    });
  });
  worldActions.appendChild(saveWorldButton);

  const locationMemoryWrap = document.createElement("div");
  locationMemoryWrap.className = "weather-settings-copy-group";
  const locationMemoryHeader = document.createElement("div");
  locationMemoryHeader.className = "weather-settings-model-header";
  const locationMemoryTitle = document.createElement("span");
  locationMemoryTitle.className = "weather-settings-label";
  locationMemoryTitle.textContent = "Remembered locations in this chat";
  const clearLocationsButton = document.createElement("button");
  clearLocationsButton.type = "button";
  clearLocationsButton.className = "weather-settings-link-btn";
  clearLocationsButton.textContent = "Clear memory";
  clearLocationsButton.addEventListener("click", () => {
    sendToBackend({ type: "clear_location_memory" });
  });
  locationMemoryHeader.appendChild(locationMemoryTitle);
  locationMemoryHeader.appendChild(clearLocationsButton);
  const locationMemoryList = document.createElement("div");
  locationMemoryList.className = "weather-settings-location-chips";
  locationMemoryWrap.appendChild(locationMemoryHeader);
  locationMemoryWrap.appendChild(locationMemoryList);

  worldSection.body.appendChild(worldGrid);
  worldSection.body.appendChild(secondMoonLabel);
  worldSection.body.appendChild(createLabeledInput("World climate rule", climateRuleInput));
  worldSection.body.appendChild(worldActions);
  worldSection.body.appendChild(locationMemoryWrap);

  // Per-chat Weather Chronicle / Almanac section
  const almanacSection = createSection(
    "Weather chronicle (Almanac)",
    "Timeline of weather shifts, travel, and elapsed days across this chat. Click Lock to restore any past scene.",
  );
  const almanacMetaRow = document.createElement("div");
  almanacMetaRow.className = "weather-settings-almanac-meta";
  const almanacStats = document.createElement("span");
  almanacStats.className = "weather-settings-section-copy";
  const refreshAlmanacButton = document.createElement("button");
  refreshAlmanacButton.type = "button";
  refreshAlmanacButton.className = "weather-settings-link-btn";
  refreshAlmanacButton.textContent = "Refresh";
  refreshAlmanacButton.addEventListener("click", () => {
    sendToBackend({ type: "request_almanac" });
  });
  almanacMetaRow.appendChild(almanacStats);
  almanacMetaRow.appendChild(refreshAlmanacButton);

  const almanacList = document.createElement("div");
  almanacList.className = "weather-settings-almanac-list";
  almanacSection.body.appendChild(almanacMetaRow);
  almanacSection.body.appendChild(almanacList);

  const worldFields: Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement> = [
    latitudePresetSelect,
    latitudeInput,
    calendarModeSelect,
    calendarEraInput,
    lunarCycleInput,
    secondMoonToggle,
    secondMoonCycleInput,
    climateRuleInput,
    saveWorldButton,
    clearLocationsButton,
    refreshAlmanacButton,
  ];

  const resetButton = document.createElement("button");
  resetButton.type = "button";
  resetButton.className = "weather-settings-button";
  resetButton.textContent = "Reset HUD position";
  resetButton.addEventListener("click", () => {
    sendToBackend({ type: "reset_widget_position" });
  });

  const controlDeck = document.createElement("div");
  controlDeck.className = "weather-settings-control-deck";
  controlDeck.appendChild(effectsSection.section);
  controlDeck.appendChild(placementSection.section);
  controlDeck.appendChild(motionSection.section);
  controlDeck.appendChild(soundSection.section);

  body.appendChild(preview);
  body.appendChild(promptSection.section);
  body.appendChild(worldSection.section);
  body.appendChild(almanacSection.section);
  body.appendChild(controlDeck);
  body.appendChild(manualCard);
  body.appendChild(resetButton);

  root.appendChild(header);
  root.appendChild(body);

  let lastConnectionsSignature = "";
  let lastLocationMemorySig = "";
  let lastAlmanacSig = "";
  let lastActiveLayersSig = "";

  return {
    root,
    sync(prefs, state, statusOverride, chatId, options) {
      if (chatId !== currentChatId) {
        manualDraftDirty = false;
        worldDraftDirty = false;
        clearManualError();
        currentChatId = chatId;
      }
      currentState = state;
      const trackingMode: WeatherTrackingMode = prefs.trackingMode ?? "sidecar";
      const isSidecar = trackingMode === "sidecar";
      trackingModeSelect.value = trackingMode;
      sidecarGroup.hidden = !isSidecar;
      promptRecommended.hidden = isSidecar;

      const profiles = options?.connections ?? [];
      const selectedConnId = prefs.sidecarConnectionId ?? "";
      const connSig = `${selectedConnId}|${profiles.map((p) => `${p.id}:${p.name}:${p.model}:${p.isDefault}`).join(",")}`;
      if (connSig !== lastConnectionsSignature) {
        lastConnectionsSignature = connSig;
        sidecarConnectionSelect.innerHTML = "";
        const defaultOpt = document.createElement("option");
        defaultOpt.value = "";
        defaultOpt.textContent = "Active / default connection";
        sidecarConnectionSelect.appendChild(defaultOpt);
        for (const profile of profiles) {
          const opt = document.createElement("option");
          opt.value = profile.id;
          const detail = [profile.provider, profile.model].filter(Boolean).join(" · ");
          opt.textContent = `${profile.name}${detail ? ` (${detail})` : ""}${profile.isDefault ? " ★" : ""}`;
          sidecarConnectionSelect.appendChild(opt);
        }
        if (selectedConnId && !profiles.some((profile) => profile.id === selectedConnId)) {
          const savedOpt = document.createElement("option");
          savedOpt.value = selectedConnId;
          savedOpt.textContent = `Saved profile (${selectedConnId.slice(0, 8)}…)`;
          sidecarConnectionSelect.appendChild(savedOpt);
        }
      }
      sidecarConnectionSelect.value = selectedConnId;

      const selectedModel = prefs.sidecarModel ?? "";
      const activeProfile = selectedConnId
        ? profiles.find((profile) => profile.id === selectedConnId)
        : profiles.find((profile) => profile.isDefault) ?? profiles[0];
      const modelPlaceholder = activeProfile?.model
        ? `Default (${activeProfile.model})`
        : "Use connection default model";
      const modelConnectionKey = selectedConnId || "__active__";

      if (pendingModelValue === null) {
        clearModelButton.hidden = !selectedModel;
      }

      if (modelCombobox) {
        const patch: {
          value?: string;
          connection?: { kind: "llm"; id?: string };
          placeholder?: string;
        } = {};
        if (pendingModelValue === null && modelCombobox.getValue() !== selectedModel) {
          patch.value = selectedModel;
        }
        if (modelConnectionKey !== lastModelConnectionKey) {
          lastModelConnectionKey = modelConnectionKey;
          patch.connection = selectedConnId ? { kind: "llm", id: selectedConnId } : { kind: "llm" };
        }
        if (modelPlaceholder !== lastModelPlaceholder) {
          lastModelPlaceholder = modelPlaceholder;
          patch.placeholder = modelPlaceholder;
        }
        if (Object.keys(patch).length > 0) {
          modelCombobox.update(patch);
        }
      } else if (fallbackModelInput) {
        if (pendingModelValue === null) {
          fallbackModelInput.value = selectedModel;
        }
        fallbackModelInput.placeholder = modelPlaceholder;
      }

      const extractionStatus = options?.extractionStatus ?? "idle";
      const extractionDetail = options?.extractionDetail;
      const migrationStatus = options?.migrationStatus ?? "idle";
      const migrationDetail = options?.migrationDetail;
      const chatAvailable = chatId !== null && statusOverride !== "No active chat";
      analyzeNowButton.disabled = !chatAvailable || extractionStatus === "running" || migrationStatus === "running";
      analyzeNowButton.textContent = extractionStatus === "running" ? "Analyzing scene…" : "Analyze scene now";
      migrateTagsButton.disabled = !chatAvailable || migrationStatus === "running" || extractionStatus === "running";
      migrateTagsButton.textContent =
        migrationStatus === "running" ? "Migrating chat tags…" : "Migrate legacy tags in this chat";

      if (migrationStatus === "running") {
        sidecarStatusCopy.hidden = false;
        sidecarStatusCopy.textContent = "Converting legacy <weather-state> tags into per-message metadata…";
      } else if (migrationStatus === "done" && migrationDetail) {
        sidecarStatusCopy.hidden = false;
        sidecarStatusCopy.textContent = migrationDetail;
      } else if (migrationStatus === "error" && migrationDetail) {
        sidecarStatusCopy.hidden = false;
        sidecarStatusCopy.textContent = `Migration note: ${migrationDetail}`;
      } else if (extractionStatus === "running") {
        sidecarStatusCopy.hidden = false;
        sidecarStatusCopy.textContent = "Sidecar is reading the latest reply and updating the weather scene…";
      } else if (extractionStatus === "error" && extractionDetail) {
        sidecarStatusCopy.hidden = false;
        sidecarStatusCopy.textContent = `Sidecar note: ${extractionDetail}`;
      } else {
        sidecarStatusCopy.hidden = true;
        sidecarStatusCopy.textContent = "";
      }

      effectsToggle.checked = prefs.effectsEnabled;
      lightningToggle.checked = prefs.lightningFlashEnabled;
      indoorWarmthToggle.checked = prefs.indoorWarmthEnabled !== false;
      parallaxToggle.checked = prefs.parallaxEnabled !== false;
      sensoryCuesToggle.checked = prefs.includeSensoryCues !== false;
      const triggerMode: SidecarTriggerMode = prefs.sidecarTriggerMode ?? "every-turn";
      sidecarTriggerSelect.value = triggerMode;
      sidecarIntervalInput.value = String(prefs.sidecarIntervalTurns ?? 2);
      sidecarIntervalLabel.hidden = triggerMode !== "every-n-turns";
      soundToggle.checked = Boolean(prefs.soundEnabled);
      soundMixPresetSelect.value = prefs.soundMixPreset ?? "balanced";
      soundWarmthToggle.checked = prefs.soundWarmthEnabled !== false;
      soundDuckToggle.checked = prefs.soundDuckOnTts !== false;
      soundBackgroundToggle.checked = Boolean(prefs.soundPlayInBackground);
      soundBiomeSelect.value = prefs.soundBiomeOverride ?? "auto";
      soundHearthSelect.value = prefs.soundHearthMode ?? "auto";
      waterToggle.checked = prefs.waterEnabled !== false;
      wildlifeToggle.checked = prefs.wildlifeEnabled !== false;
      airBedToggle.checked = prefs.airBedEnabled !== false;
      phenomenaAudioToggle.checked = prefs.phenomenaAudioEnabled !== false;

      // Live Active Soundscape Layers readout
      const activeSummary = describeActiveSoundscapeLayers(options?.soundProfile ?? null, options?.customTrack ?? null);
      const layersSig = `${activeSummary.active}|${activeSummary.acoustics}|${activeSummary.layers.map((l) => `${l.label}:${Math.round(l.level * 20)}:${l.kind}`).join(",")}`;
      if (layersSig !== lastActiveLayersSig) {
        lastActiveLayersSig = layersSig;
        activeLayersAcoustics.textContent = activeSummary.acoustics;
        activeLayersChips.replaceChildren();
        if (!activeSummary.active || activeSummary.layers.length === 0) {
          const empty = document.createElement("span");
          empty.className = "weather-settings-section-copy";
          empty.textContent = prefs.soundEnabled ? "Waiting for an active chat scene…" : "Enable Ambient soundscape to monitor active layers.";
          activeLayersChips.appendChild(empty);
        } else {
          for (const layer of activeSummary.layers) {
            const chip = document.createElement("span");
            chip.className = "weather-settings-layer-chip";
            chip.dataset.kind = layer.kind;
            chip.textContent = `${layer.label} · ${Math.round(layer.level * 100)}%`;
            activeLayersChips.appendChild(chip);
          }
        }
      }

      // Per-chat custom ambient track sync
      const customTrack = options?.customTrack ?? null;
      customTrackUploadBtn.disabled = !chatAvailable;
      customTrackClearBtn.disabled = !chatAvailable;
      customTrackEnableToggle.disabled = !chatAvailable || !customTrack;
      customTrackRoutingSelect.disabled = !chatAvailable || !customTrack;
      customTrackVolumeSlider.disabled = !chatAvailable || !customTrack;
      if (customTrack) {
        customTrackClearBtn.hidden = false;
        customTrackControls.hidden = false;
        customTrackUploadBtn.textContent = "Replace audio loop…";
        customTrackStatus.hidden = false;
        customTrackStatus.textContent = `Active file: ${customTrack.name}`;
        customTrackEnableToggle.checked = customTrack.enabled;
        customTrackRoutingSelect.value = customTrack.routing;
        customTrackVolumeSlider.value = customTrack.volume.toFixed(2);
        customTrackVolumeValue.textContent = `${Math.round(customTrack.volume * 100)}%`;
        customTrackVolumeSlider.setAttribute("aria-valuetext", customTrackVolumeValue.textContent);
      } else {
        customTrackClearBtn.hidden = true;
        customTrackControls.hidden = true;
        customTrackUploadBtn.textContent = "Upload audio loop…";
        customTrackStatus.hidden = true;
        customTrackStatus.textContent = "";
      }
      const volumeChannels: Record<SoundVolumeChannel, number> = {
        soundVolume: prefs.soundVolume ?? 0.45,
        rainVolume: prefs.rainVolume ?? 1,
        windVolume: prefs.windVolume ?? 1,
        thunderVolume: prefs.thunderVolume ?? 1,
        ambienceVolume: prefs.ambienceVolume ?? 1,
      };
      for (const [channel, vol] of Object.entries(volumeChannels) as Array<[SoundVolumeChannel, number]>) {
        const ctrl = settingsVolumeControls[channel];
        if (!ctrl) continue;
        ctrl.slider.value = vol.toFixed(2);
        ctrl.value.textContent = `${Math.round(vol * 100)}%`;
        ctrl.slider.setAttribute("aria-valuetext", ctrl.value.textContent);
      }
      layerSelect.value = prefs.layerMode;
      temperatureUnitSelect.value = prefs.temperatureUnit;
      if (pendingIntensity === null) {
        intensitySlider.value = String(prefs.intensity.toFixed(2));
        intensityValue.textContent = `${Math.round(prefs.intensity * 100)}%`;
        intensitySlider.setAttribute("aria-valuetext", intensityValue.textContent);
      }
      motionSelect.value = prefs.reducedMotion;
      pauseToggle.checked = prefs.pauseEffects;
      transitionsToggle.checked = prefs.transitionsEnabled;
      clockSelect.value = prefs.clockMode;
      forecastToggle.checked = prefs.showForecast;

      manualToggle.disabled = !chatAvailable;
      applyButton.disabled = !chatAvailable;
      resumeButton.disabled = !chatAvailable || !state || state.source === "story";
      for (const button of presetButtons.values()) button.disabled = !chatAvailable;
      for (const button of timeStepButtons) button.disabled = !chatAvailable;
      for (const field of manualFields) field.disabled = !chatAvailable;
      for (const field of worldFields) field.disabled = !chatAvailable;

      const worldConfig = options?.worldConfig ?? DEFAULT_WORLD_CONFIG;
      if (!worldDraftDirty) {
        latitudeInput.value = String(worldConfig.latitude);
        const matchedLat = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - worldConfig.latitude) < 0.5);
        latitudePresetSelect.value = matchedLat ? String(matchedLat.latitude) : "custom";
        calendarModeSelect.value = worldConfig.calendarMode;
        calendarEraInput.value = worldConfig.calendarEraLabel;
        lunarCycleInput.value = String(worldConfig.lunarCycleDays);
        secondMoonToggle.checked = worldConfig.secondMoonEnabled;
        secondMoonCycleInput.value = String(worldConfig.secondMoonCycleDays);
        climateRuleInput.value = worldConfig.climateRule;
      }
      secondMoonCycleLabel.hidden = !secondMoonToggle.checked;

      const locationMemory = options?.locationMemory ?? [];
      const locSig = locationMemory.map((l) => `${l.location}:${l.condition}:${l.temperature}:${l.visits}`).join("|");
      if (locSig !== lastLocationMemorySig) {
        lastLocationMemorySig = locSig;
        locationMemoryList.replaceChildren();
        clearLocationsButton.hidden = locationMemory.length === 0;
        if (locationMemory.length === 0) {
          const empty = document.createElement("span");
          empty.className = "weather-settings-section-copy";
          empty.textContent = "Locations visited in this chat will be remembered automatically.";
          locationMemoryList.appendChild(empty);
        } else {
          for (const entry of locationMemory) {
            const chip = document.createElement("span");
            chip.className = "weather-settings-location-chip";
            chip.textContent = `${entry.location} · ${entry.condition} ${formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit)}`;
            chip.title = `Visited ${entry.visits} time${entry.visits === 1 ? "" : "s"}${entry.lastVisitedDate ? ` · Last: ${entry.lastVisitedDate}` : ""}`;
            locationMemoryList.appendChild(chip);
          }
        }
      }

      const almanac = options?.almanac;
      const almanacEntries = almanac?.entries ?? [];
      const almanacSig = `${prefs.temperatureUnit}|${almanac?.daysElapsed ?? 0}|${almanacEntries
        .map((e) => `${e.date}:${e.time}:${e.location}:${e.condition}:${e.temperature}:${e.deltaSummary}`)
        .join("|")}`;
      if (almanacSig !== lastAlmanacSig) {
        lastAlmanacSig = almanacSig;
        almanacStats.textContent = almanacEntries.length > 0
          ? `${almanac?.daysElapsed ?? 0} day${(almanac?.daysElapsed ?? 0) === 1 ? "" : "s"} elapsed · ${almanac?.locationsVisited.length ?? 0} location${(almanac?.locationsVisited.length ?? 0) === 1 ? "" : "s"} · ${almanacEntries.length} shift${almanacEntries.length === 1 ? "" : "s"}`
          : "No weather transitions recorded in this chat yet.";
        almanacList.replaceChildren();
        for (const entry of [...almanacEntries].reverse()) {
          const row = document.createElement("div");
          row.className = "weather-settings-almanac-row";

          const main = document.createElement("div");
          main.className = "weather-settings-almanac-main";
          const top = document.createElement("div");
          top.className = "weather-settings-almanac-top";
          top.textContent = `${entry.displayDate} · ${entry.time} — ${entry.location}`;
          const sub = document.createElement("div");
          sub.className = "weather-settings-almanac-sub";
          sub.textContent = `${entry.condition} ${formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit)} · ${entry.deltaSummary}`;
          main.appendChild(top);
          main.appendChild(sub);

          const lockBtn = document.createElement("button");
          lockBtn.type = "button";
          lockBtn.className = "weather-settings-link-btn";
          lockBtn.textContent = "Lock";
          lockBtn.title = "Lock this chat to this historical scene";
          lockBtn.addEventListener("click", () => {
            manualDraftDirty = false;
            sendToBackend({ type: "set_manual_state", state: { ...entry.state, source: "manual" } });
          });

          row.appendChild(main);
          row.appendChild(lockBtn);
          almanacList.appendChild(row);
        }
      }

      const displayTemperature = state ? formatTemperatureForUnit(state.temperature, prefs.temperatureUnit) : "";

      const stateMode = statusOverride ? "notice" : state?.source ?? "waiting";
      status.dataset.mode = stateMode;
      preview.dataset.mode = stateMode;
      preview.dataset.condition = state?.condition ?? "waiting";
      preview.dataset.phenomenon = state?.phenomenon ?? "none";
      root.dataset.phenomenon = state?.phenomenon ?? "none";

      status.textContent = statusOverride ?? (state
        ? `${state.source === "manual" ? "manual" : "story"} / ${state.condition} ${displayTemperature} · synced ${formatRelativeTime(state.updatedAt)}`
        : "Waiting for LumiWeather");

      const lunar = state ? resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays) : null;
      const solar = state ? resolveSolarArc(state.date, state.time, worldConfig.latitude) : null;
      const displayDate = state ? formatWorldDate(state.date, worldConfig, almanac?.firstDate) : "";
      previewValue.textContent = state
        ? [
            `${state.location} | ${displayDate} at ${state.time} | ${displayTemperature} | ${state.summary} | ${state.wind}${state.windDirection === "none" ? "" : ` from ${state.windDirection}`} | ${state.exposure ?? "outdoor"}${state.phenomenon && state.phenomenon !== "none" ? ` · ${formatLabelWords(state.phenomenon)}` : ""}${lunar ? ` | ${lunar.label}` : ""}${solar ? ` | ☀ ${formatSolarHour(solar.sunriseHour, solar.polar)}–${formatSolarHour(solar.sunsetHour, solar.polar)}` : ""} | placement ${prefs.layerMode}`,
            state.forecast.length > 0
              ? `Outlook: ${state.forecast.map((entry) => formatForecastEntry({ ...entry, temperature: formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit) })).join(" | ")}`
              : "",
          ].filter(Boolean).join(" · ")
        : isSidecar
          ? "The background sidecar will automatically read the story after the next reply (or click Analyze scene now)."
          : "Add {{weather_tracker}} to the active prompt, then the HUD will wake up as soon as the model emits its first weather-state tag.";

      previewHint.textContent = !chatAvailable
        ? "Open a chat to view or customize its weather scene."
        : state?.source === "manual"
          ? "This chat stays locked to your scene until you resume story sync."
          : isSidecar
            ? "Background sidecar AI keeps this chat's weather and time synced automatically."
            : "This chat's weather tag keeps the scene in sync with the story.";

      manualModePill.textContent = state?.source === "manual" ? "Manual lock" : "Story sync";
      manualModePill.dataset.mode = state?.source === "manual" ? "manual" : "story";
      manualToggle.checked = state?.source === "manual";

      if (state && !manualDraftDirty) {
        applyStateToInputs(state, fields);
      } else if (!state && !manualDraftDirty) {
        conditionSelect.value = "clear";
        paletteSelect.value = "day";
        seasonSelect.value = "";
        exposureSelect.value = "outdoor";
        phenomenonSelect.value = "none";
        locationInput.value = "";
        dateInput.value = "";
        timeInput.value = "";
        temperatureInput.value = "";
        windInput.value = "";
        windDirectionSelect.value = "none";
        summaryInput.value = "";
        forecastInput.value = "";
        sceneIntensity.value = "0.30";
        sceneIntensityValue.textContent = "30%";
      }

      updatePresetSelection(state);
      sceneIntensity.setAttribute("aria-valuetext", sceneIntensityValue.textContent ?? "");
    },
    reportError(message) {
      manualDraftDirty = true;
      clearManualError();
      manualError.textContent = message;
      manualError.hidden = false;
      manualToggle.checked = currentState?.source === "manual";
    },
    destroy() {
      if (intensitySaveTimer !== null) window.clearTimeout(intensitySaveTimer);
      if (pendingIntensity !== null) {
        sendToBackend({ type: "save_prefs", prefs: { intensity: pendingIntensity } });
        pendingIntensity = null;
      }
      if (modelSaveTimer !== null) {
        window.clearTimeout(modelSaveTimer);
        modelSaveTimer = null;
      }
      if (pendingModelValue !== null) {
        sendToBackend({ type: "save_prefs", prefs: { sidecarModel: pendingModelValue || null } });
        pendingModelValue = null;
      }
      if (modelCombobox) {
        modelCombobox.destroy();
        modelCombobox = null;
      }
      root.remove();
    },
  };
}
