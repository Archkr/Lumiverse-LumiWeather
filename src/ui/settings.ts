import type {
  SpindleComponentsHelper,
  SpindleConnectionOrganizationSnapshot,
} from "lumiverse-spindle-types";
import {
  buildPresetWeatherState,
  matchWeatherScenePreset,
  WEATHER_PRESET_CATEGORIES,
  WEATHER_SCENE_PRESETS,
  type WeatherScenePreset,
} from "../presets";
import { decodeForecastText, encodeForecastText, forecastTextHint } from "../forecast-text";
import { MAX_FORECAST_DAYS, normalizeTemperatureToken } from "../forecast-utils";
import {
  MAX_STACKED_PHENOMENA,
  SOUNDSCAPE_BIOME_OVERRIDES,
  WEATHER_EXPOSURES,
  WEATHER_PALETTES,
  WEATHER_PHENOMENA,
  WEATHER_SEASONS,
  WEATHER_WIND_DIRECTIONS,
  formatTemperatureForUnit,
  getActivePhenomena,
  parseStoryDateTime,
  resolveLunarPhase,
} from "../shared";
import type {
  ConnectionProfileSummary,
  CustomAmbientTrackConfig,
  CustomAmbientTrackRouting,
  CustomAmbientTrackSlot,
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
  WeatherPresetCategory,
  WeatherSeason,
  WeatherState,
  WeatherTimeStep,
  WeatherTrackingMode,
  WeatherWindDirection,
  WeatherWorldConfig,
} from "../types";
import { describeActiveSoundscapeLayers, type SoundscapeProfile } from "../soundscape";
import { triggerAtmosphereFirework } from "../atmosphere-engine";
import {
  formatSolarHour,
  hourFromStoryTime,
  isTimePhasePalette,
  resolveDiurnalState,
  resolveHudTimePhase,
  resolveSolarArc,
  timeForDiurnalPhase,
  type SolarArc,
  type SolarPhase,
} from "../time-utils";
import { conditionIcon } from "../weather-icons";
import { DEFAULT_WORLD_CONFIG, LATITUDE_PRESETS, formatWorldDate } from "../world-config";
import {
  buildOrganizedConnectionOptions,
  createModelComboboxControl,
  createSelectControl,
  createSliderControl,
  createStepperControl,
  createSwitchControl,
  type SwitchControl,
} from "./controls";

const MAX_CUSTOM_TRACK_BYTES = 6 * 1024 * 1024;
const CONDITIONS: WeatherCondition[] = ["clear", "cloudy", "rain", "storm", "snow", "fog"];
const PALETTES: WeatherPalette[] = [...WEATHER_PALETTES];

const PALETTE_SWATCHES: Record<WeatherPalette, string> = {
  dawn: "#fb923c",
  day: "#38bdf8",
  dusk: "#f97316",
  night: "#818cf8",
  storm: "#94a3b8",
  mist: "#94a3b8",
  snow: "#7dd3fc",
  festival: "#f59e0b",
  neon: "#ec4899",
  "golden-hour": "#fbbf24",
  twilight: "#a78bfa",
  ethereal: "#2dd4bf",
  noir: "#64748b",
};

const PHENOMENON_TINTS: Partial<Record<WeatherPhenomenon, string>> = {
  aurora: "#34d399",
  blossoms: "#f472b6",
  embers: "#fb923c",
  "autumn-leaves": "#f59e0b",
  "meteor-shower": "#60a5fa",
  "blood-moon": "#f87171",
  rainbow: "#34d399",
  eclipse: "#fbbf24",
  "heat-haze": "#fb923c",
  hail: "#bae6fd",
  fireworks: "#f59e0b",
  "sky-lanterns": "#fb923c",
  "festival-lights": "#fbbf24",
  "neon-haze": "#ec4899",
  confetti: "#e879f9",
  "god-rays": "#fde047",
  pollen: "#facc15",
  "diamond-dust": "#7dd3fc",
  "leaf-canopy": "#4ade80",
  monsoon: "#38bdf8",
  "wildfire-haze": "#ea580c",
  whirlwind: "#d97706",
  "will-o-wisps": "#2dd4bf",
  "arcane-aether": "#a855f7",
  spores: "#34d399",
  "cosmic-nebula": "#c084fc",
  "acid-rain": "#10b981",
};

type PresetCategory = "all" | WeatherPresetCategory;

function presetCategoryOf(preset: WeatherScenePreset): WeatherPresetCategory {
  return preset.category;
}

function presetTintOf(preset: WeatherScenePreset): string {
  if (preset.state.phenomenon && preset.state.phenomenon !== "none") {
    return PHENOMENON_TINTS[preset.state.phenomenon] ?? PALETTE_SWATCHES[preset.state.palette];
  }
  if (preset.state.exposure === "underwater") return "#22d3ee";
  if (preset.state.exposure === "space") return "#818cf8";
  if (preset.state.exposure === "canopy") return "#4ade80";
  if (preset.state.exposure === "indoor") return "#f59e0b";
  if (preset.state.exposure === "vehicle") return "#fb923c";
  return PALETTE_SWATCHES[preset.state.palette];
}

const GRANULAR_MACROS = [
  "{{weather_location}}",
  "{{weather_date}}",
  "{{weather_time}}",
  "{{weather_temp}}",
  "{{weather_condition}}",
  "{{weather_summary}}",
  "{{weather_season}}",
  "{{weather_exposure}}",
  "{{weather_phenomenon}}",
  "{{weather_phenomena}}",
  "{{weather_biome}}",
  "{{weather_phase}}",
  "{{weather_moon}}",
  "{{weather_forecast}}",
  "{{weather_sunrise}}",
  "{{weather_sunset}}",
  "{{weather_days_elapsed}}",
] as const;

const SYNC_ICON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.5 6.36L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.36L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/></svg>`;
const LOCK_ICON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const CLOCK_ICON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;

type StudioTabId = "scene" | "atmosphere" | "tracking" | "world";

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

function formatRelativeTime(timestampMs: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - timestampMs) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Render a live SVG solar/celestial horizon arc showing where the sun (or moon)
 * currently sits between sunrise and sunset.
 */
function buildSolarArcSvg(solar: SolarArc, timeString: string): string {
  const hour = hourFromStoryTime(timeString);
  const isNight = solar.phase === "night";
  let t = 0.5;
  if (solar.polar === "day") {
    t = hour !== null ? Math.min(1, Math.max(0, hour / 24)) : 0.5;
  } else if (solar.polar === "night") {
    t = 0.5;
  } else if (
    hour !== null &&
    solar.sunriseHour !== null &&
    solar.sunsetHour !== null &&
    solar.sunsetHour > solar.sunriseHour
  ) {
    const sunrise = solar.sunriseHour;
    const sunset = solar.sunsetHour;
    if (!isNight) {
      t = (hour - sunrise) / (sunset - sunrise);
    } else {
      const nightLen = 24 - (sunset - sunrise);
      const afterSunset = hour >= sunset ? hour - sunset : hour + 24 - sunset;
      t = nightLen > 0 ? afterSunset / nightLen : 0.5;
    }
  }
  t = Math.min(1, Math.max(0, t));

  // Quadratic Bezier from (10, 30) via control (100, -14) to (190, 30)
  const x0 = 10;
  const y0 = 30;
  const cx = 100;
  const cy = -14;
  const x1 = 190;
  const y1 = 30;
  const u = 1 - t;
  const orbX = u * u * x0 + 2 * u * t * cx + t * t * x1;
  const orbY = u * u * y0 + 2 * u * t * cy + t * t * y1;

  // Approximate path length for dash progress (~198 units)
  const totalLen = 198;
  const litLen = Math.max(0, Math.min(totalLen, t * totalLen));

  const orbColor = isNight ? "#c7d2fe" : "var(--stage-accent)";
  const trackOpacity = isNight ? "0.22" : "0.26";

  return [
    `<svg class="lws-solar-svg" viewBox="0 0 200 36" preserveAspectRatio="none" aria-hidden="true">`,
    `<line x1="4" y1="30" x2="196" y2="30" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="2 3" stroke-width="1"/>`,
    `<path d="M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}" fill="none" stroke="currentColor" stroke-opacity="${trackOpacity}" stroke-width="1.5" stroke-linecap="round"/>`,
    `<path d="M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}" fill="none" stroke="${orbColor}" stroke-opacity="${isNight ? "0.55" : "0.85"}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="${litLen.toFixed(1)} ${totalLen}"/>`,
    `<circle cx="${orbX.toFixed(1)}" cy="${orbY.toFixed(1)}" r="6.5" fill="${orbColor}" fill-opacity="0.22"/>`,
    `<circle cx="${orbX.toFixed(1)}" cy="${orbY.toFixed(1)}" r="3.2" fill="${orbColor}"/>`,
    `</svg>`,
  ].join("");
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface SettingsSyncOptions {
  connections?: ConnectionProfileSummary[];
  connectionOrganization?: SpindleConnectionOrganizationSnapshot | null;
  extractionStatus?: "idle" | "running" | "error";
  extractionDetail?: string;
  migrationStatus?: "idle" | "running" | "done" | "error";
  migrationDetail?: string;
  worldConfig?: WeatherWorldConfig;
  locationMemory?: LocationClimateMemoryEntry[];
  almanac?: WeatherAlmanac;
  customTrack?: CustomAmbientTrackConfig | null;
  customTracks?: (CustomAmbientTrackConfig | null)[];
  soundProfile?: SoundscapeProfile | null;
  efficiencyMode?: boolean;
}

export interface SettingsUI {
  root: HTMLElement;
  sync(
    prefs: WeatherPrefs,
    state: WeatherState | null,
    statusOverride?: string,
    chatId?: string | null,
    options?: SettingsSyncOptions,
  ): void;
  reportError(message: string): void;
  clearError(): void;
  destroy(): void;
}

export interface CreateSettingsUIOptions {
  components?: SpindleComponentsHelper;
  inDrawer?: boolean;
  showConfirm?: (options: {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
  }) => Promise<boolean>;
}

export function createSettingsUI(
  sendToBackend: (payload: unknown) => void,
  options?: CreateSettingsUIOptions,
): SettingsUI {
  const components = options?.components;
  const inDrawer = Boolean(options?.inDrawer);
  const confirmAction = async (prompt: {
    title: string;
    message: string;
    confirmLabel?: string;
    destructive?: boolean;
  }): Promise<boolean> => {
    if (typeof options?.showConfirm === "function") {
      try {
        return await options.showConfirm({
          title: prompt.title,
          message: prompt.message,
          confirmLabel: prompt.confirmLabel ?? "Confirm",
          cancelLabel: "Cancel",
          destructive: prompt.destructive,
        });
      } catch {
        return true;
      }
    }
    return true;
  };

  const destroyables: Array<{ destroy(): void }> = [];
  const track = <T extends { destroy(): void }>(control: T): T => {
    destroyables.push(control);
    return control;
  };

  const root = el("div", `lws-root${inDrawer ? " lws-root--drawer" : ""}`);
  const shell = el("div", "lws-shell");
  root.appendChild(shell);

  let fallbackHeaderStatus: HTMLElement | null = null;
  if (!inDrawer) {
    const fallbackHeader = el("header", "lws-fallback-header");
    const title = el("h3", "lws-fallback-title", "LumiWeather");
    fallbackHeaderStatus = el("span", "lws-badge-inline", "Waiting");
    fallbackHeader.append(title, fallbackHeaderStatus);
    shell.appendChild(fallbackHeader);
  }

  // Top-level dismissible notice banner
  const noticeEl = el("div", "lws-notice");
  noticeEl.setAttribute("role", "alert");
  noticeEl.hidden = true;
  const noticeCopy = el("span", "lws-notice-copy");
  const noticeDismiss = el("button", "lws-icon-btn", "×");
  noticeDismiss.type = "button";
  noticeDismiss.setAttribute("aria-label", "Dismiss notice");
  noticeDismiss.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
  });
  noticeEl.append(noticeCopy, noticeDismiss);
  shell.appendChild(noticeEl);

  // Flush Underline 4-Tab Navigation Rail
  const tabBar = el("div", "lws-tabs");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "LumiWeather sections");

  const TAB_DEFS: Array<{ id: StudioTabId; label: string; title: string }> = [
    { id: "scene", label: "Scene", title: "Live Scene, Presets & Manual Override" },
    { id: "atmosphere", label: "FX & Audio", title: "Visual Effects & Soundscape Mixer" },
    { id: "tracking", label: "Tracking", title: "AI Scene Tracking & Macros" },
    { id: "world", label: "World", title: "World Calendar, Climate & Almanac" },
  ];

  let activeTab: StudioTabId = "scene";
  const tabButtons = new Map<StudioTabId, HTMLButtonElement>();
  const tabDots = new Map<StudioTabId, HTMLElement>();
  const tabPanels = new Map<StudioTabId, HTMLElement>();

  const setActiveTab = (next: StudioTabId) => {
    activeTab = next;
    for (const def of TAB_DEFS) {
      const btn = tabButtons.get(def.id);
      const panel = tabPanels.get(def.id);
      const isSelected = def.id === next;
      if (btn) {
        btn.setAttribute("aria-selected", String(isSelected));
        btn.tabIndex = isSelected ? 0 : -1;
      }
      if (panel) panel.hidden = !isSelected;
    }
  };

  for (const def of TAB_DEFS) {
    const btn = el("button", "lws-tab");
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(def.id === activeTab));
    btn.title = def.title;
    const content = el("span", "lws-tab-content");
    const label = el("span", "lws-tab-label", def.label);
    const dot = el("span", "lws-tab-dot");
    dot.hidden = true;
    content.append(label, dot);
    btn.appendChild(content);
    btn.addEventListener("click", () => setActiveTab(def.id));
    tabBar.appendChild(btn);
    tabButtons.set(def.id, btn);
    tabDots.set(def.id, dot);
  }
  shell.appendChild(tabBar);

  const createPanel = (id: StudioTabId): HTMLElement => {
    const panel = el("div", "lws-panel-view");
    panel.setAttribute("role", "tabpanel");
    panel.hidden = id !== activeTab;
    shell.appendChild(panel);
    tabPanels.set(id, panel);
    return panel;
  };

  const scenePanel = createPanel("scene");
  const atmospherePanel = createPanel("atmosphere");
  const trackingPanel = createPanel("tracking");
  const worldPanel = createPanel("world");

  // Layout primitives
  const makeDisclosure = (titleText: string, defaultOpen: boolean) => {
    const details = el("details", "lws-disclosure");
    details.open = defaultOpen;
    const summary = el("summary");
    const titleSpan = el("span", undefined, titleText);
    const metaSpan = el("span", "lws-summary-meta");
    summary.append(titleSpan, metaSpan);
    const body = el("div", "lws-disclosure-body");
    details.append(summary, body);
    return {
      details,
      body,
      setMeta(text: string, tone?: "warning" | "primary") {
        metaSpan.textContent = text;
        if (tone) metaSpan.dataset.tone = tone;
        else delete metaSpan.dataset.tone;
      },
    };
  };

  const makeSwitchRow = (titleText: string, control: SwitchControl, hintText?: string) => {
    const row = el("div", "lws-row");
    const copy = el("div", "lws-row-copy");
    copy.appendChild(el("div", "lws-row-title", titleText));
    if (hintText) copy.appendChild(el("div", "lws-hint", hintText));
    row.append(copy, control.element);
    return row;
  };

  const makeField = (labelText: string, controlEl: HTMLElement, headerAction?: HTMLElement) => {
    const field = el("div", "lws-field");
    if (headerAction) {
      const head = el("div", "lws-field-head");
      head.append(el("span", "lws-field-label", labelText), headerAction);
      field.append(head, controlEl);
    } else {
      field.append(el("span", "lws-field-label", labelText), controlEl);
    }
    return field;
  };

  const makeInlineBadge = (text: string) => {
    const badge = el("span", "lws-badge-inline", text);
    return {
      el: badge,
      set(nextText: string, tone?: "primary" | "success" | "warning" | "error") {
        badge.textContent = nextText;
        if (tone) badge.dataset.tone = tone;
        else delete badge.dataset.tone;
      },
    };
  };

  // Runtime state tracking
  let currentChatId: string | null = null;
  let currentState: WeatherState | null = null;
  let currentWorldConfig: WeatherWorldConfig = {
    ...DEFAULT_WORLD_CONFIG,
    fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths],
  };
  let currentConnections: ConnectionProfileSummary[] = [];
  let currentConnectionOrg: SpindleConnectionOrganizationSnapshot | null = null;
  let currentStatusOverride: string | undefined;
  let explicitError: string | null = null;
  let manualDraftDirty = false;
  let worldDraftDirty = false;
  let activePresetCategory: PresetCategory = "all";
  let intensitySaveTimer: number | null = null;
  let pendingIntensity: number | null = null;
  let modelSaveTimer: number | null = null;
  let pendingModelValue: string | null = null;
  let customTrackVolumeTimer: number | null = null;
  const volumeSaveTimers = new Map<SoundVolumeChannel, number>();

  const syncNotice = () => {
    const text = explicitError ?? currentStatusOverride ?? null;
    if (!text) {
      noticeEl.hidden = true;
      return;
    }
    noticeCopy.textContent = text;
    noticeEl.dataset.tone = explicitError ? "error" : "warning";
    noticeDismiss.hidden = !explicitError;
    noticeEl.hidden = false;
  };

  // =========================================================================
  // TAB 1: SCENE (Atmospheric Stage + Time Scrub + Compact Presets + Manual)
  // =========================================================================

  const stage = el("section", "lws-stage");

  // Top borderless status & quick action strip
  const stageBar = el("div", "lws-stage-bar");
  const stageStatus = el("div", "lws-stage-status");
  const stageDot = el("span", "lws-stage-dot");
  const stageStatusLabel = el("span", undefined, "Waiting for scene");
  stageStatus.append(stageDot, stageStatusLabel);

  const stageTools = el("div", "lws-stage-tools");
  const stageAnalyzeBtn = el("button", "lws-ghost-tool");
  stageAnalyzeBtn.type = "button";
  stageAnalyzeBtn.title = "Analyze current chat scene now";
  const stageAnalyzeIcon = el("span");
  stageAnalyzeIcon.innerHTML = SYNC_ICON_SVG;
  const stageAnalyzeLabel = el("span", undefined, "Sync");
  stageAnalyzeBtn.append(stageAnalyzeIcon, stageAnalyzeLabel);
  stageAnalyzeBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    sendToBackend({ type: "extract_now" });
  });

  const stageLockBtn = el("button", "lws-ghost-tool");
  stageLockBtn.type = "button";
  const stageLockIcon = el("span");
  stageLockIcon.innerHTML = LOCK_ICON_SVG;
  const stageLockLabel = el("span", undefined, "Lock");
  stageLockBtn.append(stageLockIcon, stageLockLabel);
  stageLockBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    manualDraftDirty = false;
    if (currentState?.source === "manual") {
      sendToBackend({ type: "clear_manual_override" });
    } else if (currentState) {
      sendToBackend({ type: "set_manual_state", state: { ...currentState, source: "manual" } });
    }
  });
  stageTools.append(stageAnalyzeBtn, stageLockBtn);
  stageBar.append(stageStatus, stageTools);

  // Main editorial hero row
  const stageHero = el("div", "lws-stage-hero");
  const stageMain = el("div", "lws-stage-main");
  const stageIconWrap = el("div", "lws-stage-icon");
  const stageCopy = el("div", "lws-stage-copy");
  const stageLocationEl = el("div", "lws-stage-location", "No active scene");
  const stageSubEl = el("div", "lws-stage-sub", "Ready to track weather");
  stageCopy.append(stageLocationEl, stageSubEl);
  stageMain.append(stageIconWrap, stageCopy);
  const stageTempEl = el("div", "lws-stage-temp", "--");
  stageHero.append(stageMain, stageTempEl);

  const stageSummaryEl = el("p", "lws-stage-summary");

  // Live Solar Horizon Arc
  const solarWrap = el("div", "lws-solar-wrap");
  const solarArcRow = el("div", "lws-solar-arc");
  const sunriseCol = el("div", "lws-solar-end");
  const sunriseVal = el("strong", undefined, "6:00 AM");
  sunriseCol.append(el("span", undefined, "Sunrise"), sunriseVal);
  const solarSvgSlot = el("div");
  const sunsetCol = el("div", "lws-solar-end lws-solar-end--right");
  const sunsetVal = el("strong", undefined, "6:00 PM");
  sunsetCol.append(el("span", undefined, "Sunset"), sunsetVal);
  solarArcRow.append(sunriseCol, solarSvgSlot, sunsetCol);
  solarWrap.appendChild(solarArcRow);

  // Borderless Telemetry Strip
  const telemetryEl = el("div", "lws-telemetry");

  // Integrated Flush 3-Day Forecast Rail
  const forecastRail = el("div", "lws-forecast-rail");
  forecastRail.hidden = true;

  stage.append(stageBar, stageHero, stageSummaryEl, solarWrap, telemetryEl, forecastRail);
  scenePanel.appendChild(stage);

  // Prominent one-click Resume Story Sync bar whenever manual override is active
  const manualBanner = el("div", "lws-manual-banner");
  manualBanner.hidden = true;
  const manualBannerCopy = el("div", "lws-manual-banner-copy");
  manualBannerCopy.append(
    el("span", "lws-manual-banner-dot"),
    el("span", undefined, "Manual scene locked"),
  );
  const quickResumeBtn = el("button", "lws-btn lws-btn-sm lws-manual-resume-btn", "Resume story sync");
  quickResumeBtn.type = "button";
  quickResumeBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    manualDraftDirty = false;
    sendToBackend({ type: "clear_manual_override" });
  });
  manualBanner.append(manualBannerCopy, quickResumeBtn);
  scenePanel.appendChild(manualBanner);

  // Unified Flush Time-Scrub Track
  const timeBar = el("div", "lws-timebar");
  const timeBarIcon = el("div", "lws-timebar-icon");
  timeBarIcon.innerHTML = CLOCK_ICON_SVG;
  timeBarIcon.title = "Step story time forward";
  timeBar.appendChild(timeBarIcon);

  const timeSteps: Array<{ step: WeatherTimeStep; label: string }> = [
    { step: "+15m", label: "+15m" },
    { step: "+1h", label: "+1h" },
    { step: "+6h", label: "+6h" },
    { step: "next-dawn", label: "Dawn" },
    { step: "next-day", label: "+1d" },
  ];
  const timeBarButtons: HTMLButtonElement[] = [];
  for (const item of timeSteps) {
    const btn = el("button", "lws-timebar-btn", item.label);
    btn.type = "button";
    btn.title = item.step === "next-dawn" ? "Advance to next dawn" : `Advance story time by ${item.label}`;
    btn.addEventListener("click", () => {
      explicitError = null;
      syncNotice();
      manualDraftDirty = false;
      sendToBackend({ type: "step_time", step: item.step });
    });
    timeBarButtons.push(btn);
    timeBar.appendChild(btn);
  }
  scenePanel.appendChild(timeBar);

  // Compact Atmospheric Preset Palette with Inline Mood Filters + Diurnal Phase Strip
  const presetsBlock = el("section", "lws-section-block");
  const presetsHead = el("div", "lws-section-head");
  presetsHead.appendChild(el("h4", "lws-section-title", "Atmosphere presets"));

  let selectedDiurnalOverride: SolarPhase | null = null;
  const diurnalStrip = el("div", "lws-filter-strip");
  diurnalStrip.title = "Switch time of day to preview day/night variations of any scene or preset";
  const diurnalDefs: Array<{ id: SolarPhase; label: string }> = [
    { id: "dawn", label: "Dawn" },
    { id: "day", label: "Day" },
    { id: "dusk", label: "Dusk" },
    { id: "night", label: "Night" },
  ];
  const diurnalBtns = new Map<SolarPhase, HTMLButtonElement>();
  const syncDiurnalButtons = (activePhase: SolarPhase | null) => {
    for (const [phaseId, btn] of diurnalBtns) {
      btn.setAttribute("aria-pressed", String(activePhase === phaseId));
    }
  };
  for (const def of diurnalDefs) {
    const btn = el("button", "lws-filter-btn", def.label);
    btn.type = "button";
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => {
      selectedDiurnalOverride = def.id;
      syncDiurnalButtons(def.id);
      if (!currentState) return;
      const nextTime = timeForDiurnalPhase(def.id, currentState.date, currentWorldConfig.latitude);
      const nextPalette = isTimePhasePalette(currentState.palette) ? def.id : currentState.palette;
      explicitError = null;
      syncNotice();
      manualDraftDirty = false;
      sendToBackend({
        type: "set_manual_state",
        state: {
          ...currentState,
          time: nextTime,
          palette: nextPalette,
          source: "manual",
        },
      });
    });
    diurnalBtns.set(def.id, btn);
    diurnalStrip.appendChild(btn);
  }

  const filterStrip = el("div", "lws-filter-strip");
  const shortCategoryLabels: Record<WeatherPresetCategory, string> = {
    festivals: "Festivals",
    weather: "Weather",
    interiors: "Cozy",
    fantasy: "Fantasy",
    scifi: "Sci-Fi",
  };
  const filterDefs: Array<{ id: PresetCategory; label: string; title: string }> = [
    { id: "all", label: "All", title: "All atmosphere presets" },
    ...WEATHER_PRESET_CATEGORIES.map((c) => ({
      id: c.id as PresetCategory,
      label: shortCategoryLabels[c.id] ?? c.label,
      title: c.label,
    })),
  ];
  const filterBtns = new Map<PresetCategory, HTMLButtonElement>();
  const presetGrid = el("div", "lws-preset-grid");
  const presetEntries: Array<{
    preset: WeatherScenePreset;
    category: WeatherPresetCategory;
    btn: HTMLButtonElement;
    metaEl: HTMLSpanElement;
  }> = [];

  const applyPresetFilter = (category: PresetCategory) => {
    activePresetCategory = category;
    for (const [id, btn] of filterBtns) {
      btn.setAttribute("aria-pressed", String(id === category));
    }
    for (const item of presetEntries) {
      item.btn.hidden = category !== "all" && item.category !== category;
    }
  };

  for (const def of filterDefs) {
    const btn = el("button", "lws-filter-btn", def.label);
    btn.type = "button";
    btn.title = def.title;
    btn.setAttribute("aria-pressed", String(def.id === activePresetCategory));
    btn.addEventListener("click", () => applyPresetFilter(def.id));
    filterBtns.set(def.id, btn);
    filterStrip.appendChild(btn);
  }
  presetsHead.appendChild(diurnalStrip);

  for (const preset of WEATHER_SCENE_PRESETS) {
    const btn = el("button", "lws-preset");
    btn.type = "button";
    btn.title = preset.description;
    btn.style.setProperty("--preset-tint", presetTintOf(preset));

    const icon = el("span", "lws-preset-icon");
    const phase = resolveHudTimePhase(preset.state.palette, hourFromStoryTime(preset.state.time));
    icon.innerHTML = conditionIcon(preset.state.condition, phase);

    const textCol = el("span", "lws-preset-text");
    const label = el("span", "lws-preset-label", preset.label);
    const metaEl = el("span", "lws-preset-meta", `${preset.state.temperature} · ${formatLabelWords(preset.state.palette)}`);
    textCol.append(label, metaEl);
    btn.append(icon, textCol);

    btn.addEventListener("click", () => {
      const next = buildPresetWeatherState(
        preset.id,
        currentState,
        selectedDiurnalOverride,
        currentWorldConfig.latitude,
      );
      if (!next) return;
      explicitError = null;
      syncNotice();
      manualDraftDirty = false;
      sendToBackend({ type: "set_manual_state", state: next });
    });

    presetEntries.push({ preset, category: presetCategoryOf(preset), btn, metaEl });
    presetGrid.appendChild(btn);
  }

  presetsBlock.append(presetsHead, filterStrip, presetGrid);
  scenePanel.appendChild(presetsBlock);

  // Scene Editor (edits current story scene when unlocked, or locked manual scene)
  const manualSection = makeDisclosure("Scene editor", false);

  const manualConditionSelect = track(
    createSelectControl(components, {
      value: "clear",
      ariaLabel: "Condition",
      searchThreshold: 99,
      options: CONDITIONS.map((c) => ({
        value: c,
        label: formatLabelWords(c),
        leading: { type: "icon-svg", svg: conditionIcon(c, "day") },
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualPaletteSelect = track(
    createSelectControl(components, {
      value: "day",
      ariaLabel: "Palette",
      searchThreshold: 99,
      options: PALETTES.map((p) => ({
        value: p,
        label: formatLabelWords(p),
        leading: { type: "swatch", color: PALETTE_SWATCHES[p] },
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualSeasonSelect = track(
    createSelectControl(components, {
      value: "",
      ariaLabel: "Season",
      searchThreshold: 99,
      options: [
        { value: "", label: "Auto (from date)" },
        ...WEATHER_SEASONS.map((s) => ({ value: s, label: formatLabelWords(s) })),
      ],
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualExposureSelect = track(
    createSelectControl(components, {
      value: "outdoor",
      ariaLabel: "Exposure",
      searchThreshold: 99,
      options: WEATHER_EXPOSURES.map((e) => ({ value: e, label: formatLabelWords(e) })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  let manualStackedPhenomena: WeatherPhenomenon[] = [];
  const manualPhenomenaChips = el("div", "lws-chip-list");
  const renderManualPhenomenaChips = () => {
    manualPhenomenaChips.innerHTML = "";
    if (manualStackedPhenomena.length === 0) {
      manualPhenomenaChips.appendChild(el("span", "lws-hint", "Stack up to 3 phenomena together"));
      return;
    }
    for (const phen of manualStackedPhenomena) {
      const chip = el("span", "lws-chip");
      chip.appendChild(el("span", undefined, formatLabelWords(phen)));
      const rm = el("button", undefined, "×");
      rm.type = "button";
      rm.title = `Remove ${formatLabelWords(phen)}`;
      rm.addEventListener("click", () => {
        manualStackedPhenomena = manualStackedPhenomena.filter((p) => p !== phen);
        manualPhenomenonSelect.setValue(manualStackedPhenomena[0] ?? "none");
        manualDraftDirty = true;
        renderManualPhenomenaChips();
      });
      chip.appendChild(rm);
      manualPhenomenaChips.appendChild(chip);
    }
  };

  const manualPhenomenonSelect = track(
    createSelectControl(components, {
      value: "none",
      ariaLabel: "Add phenomenon",
      searchThreshold: 8,
      options: WEATHER_PHENOMENA.map((p) => ({
        value: p,
        label: p === "none" ? "None (clear stack)" : formatLabelWords(p),
      })),
      onChange: (value) => {
        const picked = value as WeatherPhenomenon;
        if (picked === "none") {
          manualStackedPhenomena = [];
        } else if (!manualStackedPhenomena.includes(picked)) {
          manualStackedPhenomena = [...manualStackedPhenomena, picked].slice(-MAX_STACKED_PHENOMENA);
        }
        manualDraftDirty = true;
        renderManualPhenomenaChips();
      },
    }),
  );

  const manualBiomeSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "Scene biome",
      searchThreshold: 12,
      options: SOUNDSCAPE_BIOME_OVERRIDES.map((b) => ({
        value: b,
        label: b === "auto" ? "Auto (from location)" : formatLabelWords(b),
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const manualWindDirectionSelect = track(
    createSelectControl(components, {
      value: "none",
      ariaLabel: "Wind direction",
      searchThreshold: 12,
      options: WEATHER_WIND_DIRECTIONS.map((d) => ({
        value: d,
        label: d === "none" ? "Auto" : formatLabelWords(d),
      })),
      onChange: () => { manualDraftDirty = true; },
    }),
  );

  const makeTextInput = (placeholder: string, type = "text") => {
    const input = el("input", "lws-input");
    input.type = type;
    input.placeholder = placeholder;
    input.addEventListener("input", () => { manualDraftDirty = true; });
    return input;
  };

  const locationInput = makeTextInput("e.g. Harbor District");
  const dateInput = makeTextInput("YYYY-MM-DD", "date");
  const timeInput = makeTextInput("e.g. 8:14 PM");
  const temperatureInput = makeTextInput("e.g. 64F or 18C");
  const windInput = makeTextInput("e.g. Steady harbor wind");
  const summaryInput = makeTextInput("e.g. Warm rain on cobblestone");

  const forecastInput = el("textarea", "lws-textarea");
  forecastInput.rows = 3;
  forecastInput.placeholder = "2026-09-19: cloudy, 60F, Lingering harbor mist";
  forecastInput.addEventListener("input", () => { manualDraftDirty = true; });

  const manualIntensitySlider = track(
    createSliderControl(components, {
      label: "Scene intensity",
      min: 0,
      max: 100,
      step: 5,
      value: 30,
      integer: true,
      format: { suffix: "%" },
      onCommit: () => { manualDraftDirty = true; },
    }),
  );

  const collectManualState = (): Partial<WeatherState> | null => {
    const dateValue = dateInput.value.trim();
    const timeValue = timeInput.value.trim();
    if ((dateValue || timeValue) && !parseStoryDateTime(dateValue, timeValue)) {
      explicitError = "Enter a valid YYYY-MM-DD story date and time (for example 8:14 PM or 20:14).";
      syncNotice();
      return null;
    }

    const decodedForecast = decodeForecastText(forecastInput.value);
    if (decodedForecast.invalidLines.length > 0) {
      explicitError = `Could not parse forecast line: "${decodedForecast.invalidLines[0]}". Use YYYY-MM-DD: condition, temperature, summary.`;
      syncNotice();
      return null;
    }
    if (decodedForecast.duplicateDates.length > 0) {
      explicitError = `Duplicate forecast date: ${decodedForecast.duplicateDates.join(", ")}. Use each date once.`;
      syncNotice();
      return null;
    }
    if (decodedForecast.exceedsDayLimit) {
      explicitError = `Enter at most ${MAX_FORECAST_DAYS} forecast days.`;
      syncNotice();
      return null;
    }

    const rawTemp = temperatureInput.value.trim();
    const normalizedTemp = rawTemp ? normalizeTemperatureToken(rawTemp) : null;
    if (rawTemp && !normalizedTemp) {
      explicitError = "Enter temperature like 64F, 18C, or 64.";
      syncNotice();
      return null;
    }

    const seasonValue = manualSeasonSelect.getValue() as WeatherSeason | "";
    const activePhenomena = [...manualStackedPhenomena];
    return {
      condition: manualConditionSelect.getValue() as WeatherCondition,
      palette: manualPaletteSelect.getValue() as WeatherPalette,
      seasonOverride: seasonValue || null,
      exposure: manualExposureSelect.getValue() as WeatherExposure,
      phenomenon: activePhenomena[0] ?? "none",
      phenomena: activePhenomena,
      biome: manualBiomeSelect.getValue() as SoundscapeBiomeOverride,
      location: locationInput.value.trim() || undefined,
      date: dateValue || undefined,
      time: timeValue || undefined,
      temperature: normalizedTemp ?? undefined,
      wind: windInput.value.trim() || undefined,
      windDirection: manualWindDirectionSelect.getValue() as WeatherWindDirection,
      summary: summaryInput.value.trim() || undefined,
      forecast: decodedForecast.entries,
      intensity: manualIntensitySlider.getValue() / 100,
    };
  };

  const manualOverrideSwitch = track(
    createSwitchControl(components, {
      checked: false,
      size: "md",
      ariaLabel: "Manual override",
      onChange: (checked) => {
        explicitError = null;
        syncNotice();
        if (checked) {
          const payload = collectManualState();
          if (!payload) {
            manualOverrideSwitch.setValue(false);
            return;
          }
          manualDraftDirty = false;
          sendToBackend({ type: "set_manual_state", state: { ...payload, source: "manual" } });
        } else {
          manualDraftDirty = false;
          sendToBackend({ type: "clear_manual_override" });
        }
      },
    }),
  );

  const manualGrid = el("div", "lws-grid-2");
  manualGrid.append(
    makeField("Condition", manualConditionSelect.element),
    makeField("Palette", manualPaletteSelect.element),
    makeField("Season", manualSeasonSelect.element),
    makeField("Exposure", manualExposureSelect.element),
    makeField("Phenomena (up to 3)", manualPhenomenonSelect.element),
    makeField("Venue / Biome", manualBiomeSelect.element),
    makeField("Location", locationInput),
    makeField("Story date", dateInput),
    makeField("Story time", timeInput),
    makeField("Temperature", temperatureInput),
    makeField("Wind", windInput),
    makeField("Wind direction", manualWindDirectionSelect.element),
    makeField("Summary", summaryInput),
  );
  renderManualPhenomenaChips();

  const manualActions = el("div", "lws-btn-row");
  const applyManualBtn = el("button", "lws-btn lws-btn-primary", "Update story scene");
  applyManualBtn.type = "button";
  applyManualBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    const payload = collectManualState();
    if (!payload) return;
    manualDraftDirty = false;
    if (currentState?.source === "manual") {
      sendToBackend({ type: "set_manual_state", state: { ...payload, source: "manual" } });
    } else {
      sendToBackend({ type: "update_story_state", state: { ...payload, source: "story" } });
    }
  });
  const resumeSyncBtn = el("button", "lws-btn", "Resume story sync");
  resumeSyncBtn.type = "button";
  resumeSyncBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    manualDraftDirty = false;
    sendToBackend({ type: "clear_manual_override" });
  });
  manualActions.append(applyManualBtn, resumeSyncBtn);

  manualSection.body.append(
    makeSwitchRow(
      "Manual override",
      manualOverrideSwitch,
      "Freeze weather across turns. Leave off to edit the current story scene directly.",
    ),
    manualGrid,
    makeField("Active phenomenon stack", manualPhenomenaChips),
    manualIntensitySlider.element,
    makeField("Forecast outlook", forecastInput),
    el("p", "lws-hint", forecastTextHint()),
    manualActions,
  );
  scenePanel.appendChild(manualSection.details);

  // =========================================================================
  // TAB 2: FX & AUDIO (Open Visual Controls + Soundscape Deck + Custom Loop)
  // =========================================================================

  const savePrefs = (patch: Partial<WeatherPrefs>) => {
    sendToBackend({ type: "save_prefs", prefs: patch });
  };

  const visualSection = el("section", "lws-divider-section");
  const visualHead = el("div", "lws-section-head");
  const visualTitleGroup = el("div", "lws-deck-title-group");
  visualTitleGroup.appendChild(el("h4", "lws-section-title", "Visual atmosphere"));
  const efficiencyBadge = makeInlineBadge("Efficiency Mode");
  efficiencyBadge.el.hidden = true;
  efficiencyBadge.el.title = "Lumiverse Efficiency Mode is active; heavy motion and lightning are reduced automatically.";
  visualTitleGroup.appendChild(efficiencyBadge.el);

  const effectsMasterSwitch = track(
    createSwitchControl(components, {
      checked: true,
      size: "md",
      ariaLabel: "Animated effects",
      onChange: (checked) => savePrefs({ effectsEnabled: checked }),
    }),
  );
  visualHead.append(visualTitleGroup, effectsMasterSwitch.element);

  const lightningSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Lightning flashes",
      onChange: (checked) => savePrefs({ lightningFlashEnabled: checked }),
    }),
  );
  const indoorWarmthSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Indoor hearth glow",
      onChange: (checked) => savePrefs({ indoorWarmthEnabled: checked }),
    }),
  );
  const parallaxSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Subtle depth parallax",
      onChange: (checked) => savePrefs({ parallaxEnabled: checked }),
    }),
  );
  const interactiveFxSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Interactive cursor swirl",
      onChange: (checked) => savePrefs({ interactiveFxEnabled: checked }),
    }),
  );
  const transitionsSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Blend scene changes",
      onChange: (checked) => savePrefs({ transitionsEnabled: checked }),
    }),
  );
  const pauseSwitch = track(
    createSwitchControl(components, {
      checked: false,
      ariaLabel: "Pause motion",
      onChange: (checked) => savePrefs({ pauseEffects: checked }),
    }),
  );
  const forecastSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Show forecast on HUD",
      onChange: (checked) => savePrefs({ showForecast: checked }),
    }),
  );

  const layerModeSelect = track(
    createSelectControl(components, {
      value: "both",
      ariaLabel: "Effect placement",
      searchThreshold: 99,
      options: [
        { value: "both", label: "Behind + Foreground" },
        { value: "back", label: "Behind chat" },
        { value: "front", label: "Foreground" },
      ],
      onChange: (value) => savePrefs({ layerMode: value as WeatherPrefs["layerMode"] }),
    }),
  );

  const performancePresetSelect = track(
    createSelectControl(components, {
      value: "balanced",
      ariaLabel: "Graphics quality",
      searchThreshold: 99,
      options: [
        { value: "high", label: "High (full detail)" },
        { value: "balanced", label: "Balanced (recommended)" },
        { value: "performance", label: "Performance (iGPU friendly)" },
        { value: "eco", label: "Eco (minimal GPU)" },
      ],
      onChange: (value) =>
        savePrefs({ performancePreset: value as WeatherPrefs["performancePreset"] }),
    }),
  );

  const fpsCapSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "Frame rate limit",
      searchThreshold: 99,
      options: [
        { value: "auto", label: "Auto (matches quality)" },
        { value: "60", label: "60 FPS" },
        { value: "30", label: "30 FPS" },
        { value: "20", label: "20 FPS" },
        { value: "15", label: "15 FPS" },
      ],
      onChange: (value) =>
        savePrefs({
          fpsCap: value === "auto" ? "auto" : (Number(value) as WeatherPrefs["fpsCap"]),
        }),
    }),
  );

  const unitSelect = track(
    createSelectControl(components, {
      value: "fahrenheit",
      ariaLabel: "Temperature unit",
      searchThreshold: 99,
      options: [
        { value: "fahrenheit", label: "Fahrenheit (°F)" },
        { value: "celsius", label: "Celsius (°C)" },
      ],
      onChange: (value) => savePrefs({ temperatureUnit: value as WeatherPrefs["temperatureUnit"] }),
    }),
  );

  const reducedMotionSelect = track(
    createSelectControl(components, {
      value: "system",
      ariaLabel: "Reduced motion",
      searchThreshold: 99,
      options: [
        { value: "system", label: "Follow system" },
        { value: "always", label: "Always reduce" },
        { value: "never", label: "Full motion" },
      ],
      onChange: (value) => savePrefs({ reducedMotion: value as WeatherPrefs["reducedMotion"] }),
    }),
  );

  const clockModeSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "HUD clock",
      searchThreshold: 99,
      options: [
        { value: "auto", label: "Auto (story + live lock)" },
        { value: "live", label: "Always live clock" },
        { value: "story", label: "Always story time" },
      ],
      onChange: (value) => savePrefs({ clockMode: value as WeatherPrefs["clockMode"] }),
    }),
  );

  const intensitySlider = track(
    createSliderControl(components, {
      label: "Animation intensity",
      min: 25,
      max: 150,
      step: 5,
      value: 100,
      integer: true,
      format: { suffix: "%" },
      onDragValue: (live) => {
        if (live === null) return;
        pendingIntensity = live / 100;
        if (intensitySaveTimer !== null) window.clearTimeout(intensitySaveTimer);
        intensitySaveTimer = window.setTimeout(() => {
          intensitySaveTimer = null;
          if (pendingIntensity !== null) {
            savePrefs({ intensity: pendingIntensity });
            pendingIntensity = null;
          }
        }, 120);
      },
      onCommit: (next) => {
        if (intensitySaveTimer !== null) {
          window.clearTimeout(intensitySaveTimer);
          intensitySaveTimer = null;
        }
        pendingIntensity = null;
        savePrefs({ intensity: next / 100 });
      },
    }),
  );

  const fxSelectGrid = el("div", "lws-grid-2");
  fxSelectGrid.append(
    makeField("Graphics quality", performancePresetSelect.element),
    makeField("Frame rate limit", fpsCapSelect.element),
    makeField("Effect placement", layerModeSelect.element),
    makeField("Temperature unit", unitSelect.element),
    makeField("Reduced motion", reducedMotionSelect.element),
    makeField("HUD clock", clockModeSelect.element),
  );

  const fxSwitchList = el("div", "lws-switch-list");
  fxSwitchList.append(
    makeSwitchRow("Lightning flashes", lightningSwitch),
    makeSwitchRow("Indoor hearth glow", indoorWarmthSwitch),
    makeSwitchRow("Subtle depth parallax", parallaxSwitch),
    makeSwitchRow("Interactive cursor swirl", interactiveFxSwitch),
    makeSwitchRow("Blend scene changes", transitionsSwitch),
    makeSwitchRow("Pause motion", pauseSwitch),
    makeSwitchRow("Show forecast on HUD", forecastSwitch),
  );

  const fxActionRow = el("div", "lws-btn-row");
  const launchFireworkBtn = el("button", "lws-btn lws-btn-sm", "Launch firework");
  launchFireworkBtn.type = "button";
  launchFireworkBtn.title = "Launch a live firework starburst in the current sky";
  launchFireworkBtn.addEventListener("click", () => {
    triggerAtmosphereFirework();
  });

  const resetPositionBtn = el("button", "lws-btn lws-btn-sm lws-btn-ghost", "Reset HUD position");
  resetPositionBtn.type = "button";
  resetPositionBtn.addEventListener("click", () => {
    sendToBackend({ type: "reset_widget_position" });
  });
  fxActionRow.append(launchFireworkBtn, resetPositionBtn);

  visualSection.append(visualHead, intensitySlider.element, fxSelectGrid, fxSwitchList, fxActionRow);
  atmospherePanel.appendChild(visualSection);

  // Soundscape Deck
  const soundDeck = el("section", "lws-deck");
  const soundDeckHead = el("div", "lws-deck-head");
  const soundDeckTitleGroup = el("div", "lws-deck-title-group");
  const eqEl = el("span", "lws-eq");
  eqEl.append(el("span"), el("span"), el("span"));
  const soundDeckText = el("div");
  const soundDeckTitle = el("h4", "lws-deck-title", "Soundscape mixer");
  const soundDeckSub = el("div", "lws-deck-sub", "Muted");
  soundDeckText.append(soundDeckTitle, soundDeckSub);
  soundDeckTitleGroup.append(eqEl, soundDeckText);

  const soundEnabledSwitch = track(
    createSwitchControl(components, {
      checked: false,
      size: "md",
      ariaLabel: "Ambient soundscape",
      onChange: (checked) => savePrefs({ soundEnabled: checked }),
    }),
  );
  soundDeckHead.append(soundDeckTitleGroup, soundEnabledSwitch.element);

  const activeLayerChips = el("div", "lws-layer-chips");

  const soundMixPresetSelect = track(
    createSelectControl(components, {
      value: "balanced",
      ariaLabel: "Acoustic mix preset",
      searchThreshold: 99,
      options: [
        { value: "balanced", label: "Balanced" },
        { value: "asmr", label: "ASMR (intimate)" },
        { value: "cinematic", label: "Cinematic (wide)" },
        { value: "study", label: "Study (gentle)" },
      ],
      onChange: (value) => savePrefs({ soundMixPreset: value as SoundscapeMixPreset }),
    }),
  );

  const soundBiomeSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "Biome ambience",
      searchThreshold: 10,
      options: [
        { value: "auto", label: "Auto (match scene/location)" },
        { value: "none", label: "None (weather only)" },
        { value: "festival", label: "Festival & matsuri" },
        { value: "entertainment", label: "Entertainment district (any era)" },
        { value: "market", label: "Marketplace & night market" },
        { value: "tavern", label: "Tavern & sunlit cafe" },
        { value: "cathedral", label: "Cathedral & ancient ruins" },
        { value: "swamp", label: "Swamp & misty marsh" },
        { value: "industrial", label: "Industrial / cyberpunk" },
        { value: "starship", label: "Starship & orbital hull" },
        { value: "coastal", label: "Coastal ocean" },
        { value: "forest", label: "Forest & woodland" },
        { value: "water", label: "Brook & river" },
        { value: "urban", label: "City street" },
        { value: "cozy-interior", label: "Cozy study / hearth" },
        { value: "alpine", label: "Alpine ridge" },
        { value: "desert", label: "Arid desert" },
        { value: "nautical", label: "Open sea / ship deck" },
      ],
      onChange: (value) => savePrefs({ soundBiomeOverride: value as SoundscapeBiomeOverride }),
    }),
  );

  const soundHearthSelect = track(
    createSelectControl(components, {
      value: "auto",
      ariaLabel: "Cozy hearth",
      searchThreshold: 99,
      options: [
        { value: "auto", label: "Auto (cozy interiors)" },
        { value: "on", label: "Always on" },
        { value: "off", label: "Off" },
      ],
      onChange: (value) => savePrefs({ soundHearthMode: value as SoundscapeHearthMode }),
    }),
  );

  const soundSelectGrid = el("div", "lws-grid-2");
  soundSelectGrid.append(
    makeField("Mix preset", soundMixPresetSelect.element),
    makeField("Biome ambience", soundBiomeSelect.element),
    makeField("Cozy hearth", soundHearthSelect.element),
  );

  const makeVolumeSlider = (channel: SoundVolumeChannel, label: string, initialPercent: number) =>
    track(
      createSliderControl(components, {
        label,
        min: 0,
        max: 100,
        step: 1,
        value: initialPercent,
        integer: true,
        format: { suffix: "%" },
        onDragValue: (live) => {
          if (live === null) return;
          const existing = volumeSaveTimers.get(channel);
          if (existing !== undefined) window.clearTimeout(existing);
          volumeSaveTimers.set(
            channel,
            window.setTimeout(() => {
              volumeSaveTimers.delete(channel);
              savePrefs({ [channel]: live / 100 });
            }, 90),
          );
        },
        onCommit: (next) => {
          const existing = volumeSaveTimers.get(channel);
          if (existing !== undefined) {
            window.clearTimeout(existing);
            volumeSaveTimers.delete(channel);
          }
          savePrefs({ [channel]: next / 100 });
        },
      }),
    );

  const masterVolSlider = makeVolumeSlider("soundVolume", "Master", 55);
  const rainVolSlider = makeVolumeSlider("rainVolume", "Rain", 100);
  const windVolSlider = makeVolumeSlider("windVolume", "Wind", 100);
  const thunderVolSlider = makeVolumeSlider("thunderVolume", "Thunder", 100);
  const ambienceVolSlider = makeVolumeSlider("ambienceVolume", "Ambience & phenomena", 100);

  const volumeStack = el("div", "lws-slider-stack");
  volumeStack.append(
    masterVolSlider.element,
    rainVolSlider.element,
    windVolSlider.element,
    thunderVolSlider.element,
    ambienceVolSlider.element,
  );

  const soundOptionsDisclosure = makeDisclosure("Acoustic & layer options", false);
  const soundWarmthSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Soft ASMR warmth",
      onChange: (checked) => savePrefs({ soundWarmthEnabled: checked }),
    }),
  );
  const soundDuckSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Duck during TTS / voice",
      onChange: (checked) => savePrefs({ soundDuckOnTts: checked }),
    }),
  );
  const soundBackgroundSwitch = track(
    createSwitchControl(components, {
      checked: false,
      ariaLabel: "Keep playing in background tabs",
      onChange: (checked) => savePrefs({ soundPlayInBackground: checked }),
    }),
  );
  const waterSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Ocean & brook water",
      onChange: (checked) => savePrefs({ waterEnabled: checked }),
    }),
  );
  const wildlifeSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Wildlife & nature calls",
      onChange: (checked) => savePrefs({ wildlifeEnabled: checked }),
    }),
  );
  const airBedSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Air bed / room tone",
      onChange: (checked) => savePrefs({ airBedEnabled: checked }),
    }),
  );
  const phenomenaAudioSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Phenomena & wind chimes",
      onChange: (checked) => savePrefs({ phenomenaAudioEnabled: checked }),
    }),
  );
  const microEventsSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Living world micro-events",
      onChange: (checked) => savePrefs({ microEventsEnabled: checked }),
    }),
  );
  const worldChimesSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Clock-synced bell chimes",
      onChange: (checked) => savePrefs({ worldChimesEnabled: checked }),
    }),
  );

  const soundTogglesList = el("div", "lws-switch-list");
  soundTogglesList.append(
    makeSwitchRow("Soft ASMR warmth", soundWarmthSwitch),
    makeSwitchRow("Duck during TTS / voice", soundDuckSwitch),
    makeSwitchRow("Keep playing in background tabs", soundBackgroundSwitch),
    makeSwitchRow("Ocean & brook water", waterSwitch),
    makeSwitchRow("Wildlife & nature calls", wildlifeSwitch),
    makeSwitchRow("Air bed / room tone", airBedSwitch),
    makeSwitchRow("Phenomena & wind chimes", phenomenaAudioSwitch),
    makeSwitchRow("Living world micro-events", microEventsSwitch),
    makeSwitchRow("Clock-synced bell chimes", worldChimesSwitch),
  );
  soundOptionsDisclosure.body.appendChild(soundTogglesList);

  soundDeck.append(soundDeckHead, activeLayerChips, soundSelectGrid, volumeStack, soundOptionsDisclosure.details);
  atmospherePanel.appendChild(soundDeck);

  // Per-Chat 3-Slot Custom Ambient Soundboard
  const customTrackDisclosure = makeDisclosure("Per-chat custom soundboard (3 slots)", false);
  let activeCustomSlot: CustomAmbientTrackSlot = 0;
  let currentCustomTracks: (CustomAmbientTrackConfig | null)[] = [null, null, null];
  let currentChatAvailable = false;

  const customSlotStrip = el("div", "lws-filter-strip");
  const customSlotBtns: HTMLButtonElement[] = [];
  const customTrackFileInput = el("input");
  customTrackFileInput.type = "file";
  customTrackFileInput.accept = "audio/*";
  customTrackFileInput.hidden = true;

  const dropzone = el("div", "lws-dropzone");
  const dropzoneCopy = el("div", "lws-dropzone-copy");
  const customTrackTitle = el("div", "lws-dropzone-title", "No custom track in Slot 1");
  const customTrackHint = el("span", "lws-hint", "MP3, OGG, or WAV up to 6 MB");
  dropzoneCopy.append(customTrackTitle, customTrackHint);

  const dropzoneActions = el("div", "lws-stage-tools");
  const customTrackUploadBtn = el("button", "lws-btn lws-btn-sm", "Upload…");
  customTrackUploadBtn.type = "button";
  customTrackUploadBtn.addEventListener("click", () => customTrackFileInput.click());

  const customTrackClearBtn = el("button", "lws-btn lws-btn-sm lws-btn-danger", "Remove");
  customTrackClearBtn.type = "button";
  customTrackClearBtn.hidden = true;
  customTrackClearBtn.addEventListener("click", () => {
    const slotToClear = activeCustomSlot;
    void confirmAction({
      title: `Remove Slot ${slotToClear + 1} track?`,
      message: `This removes the uploaded ambient audio track from Slot ${slotToClear + 1} in the current chat.`,
      confirmLabel: "Remove track",
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      sendToBackend({ type: "clear_custom_track", slot: slotToClear });
    });
  });
  dropzoneActions.append(customTrackUploadBtn, customTrackClearBtn);
  dropzone.append(dropzoneCopy, dropzoneActions);

  const customTrackControls = el("div", "lws-stack");
  customTrackControls.hidden = true;

  const customTrackEnabledSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Play custom track",
      onChange: (checked) => sendToBackend({ type: "update_custom_track", slot: activeCustomSlot, enabled: checked }),
    }),
  );

  const customTrackRoutingSelect = track(
    createSelectControl(components, {
      value: "room",
      ariaLabel: "Acoustic routing",
      searchThreshold: 99,
      options: [
        { value: "room", label: "Room / interior (unmuffled)" },
        { value: "exterior", label: "Exterior (follows shelter acoustics)" },
      ],
      onChange: (value) =>
        sendToBackend({
          type: "update_custom_track",
          slot: activeCustomSlot,
          routing: value as CustomAmbientTrackRouting,
        }),
    }),
  );

  const customTrackVolumeSlider = track(
    createSliderControl(components, {
      label: "Track volume",
      min: 0,
      max: 100,
      step: 1,
      value: 65,
      integer: true,
      format: { suffix: "%" },
      onDragValue: (live) => {
        if (live === null) return;
        const slot = activeCustomSlot;
        if (customTrackVolumeTimer !== null) window.clearTimeout(customTrackVolumeTimer);
        customTrackVolumeTimer = window.setTimeout(() => {
          customTrackVolumeTimer = null;
          sendToBackend({ type: "update_custom_track", slot, volume: live / 100 });
        }, 90);
      },
      onCommit: (next) => {
        const slot = activeCustomSlot;
        if (customTrackVolumeTimer !== null) {
          window.clearTimeout(customTrackVolumeTimer);
          customTrackVolumeTimer = null;
        }
        sendToBackend({ type: "update_custom_track", slot, volume: next / 100 });
      },
    }),
  );

  const syncCustomSlotUi = () => {
    const activeCount = currentCustomTracks.filter((t) => t?.enabled).length;
    const loadedCount = currentCustomTracks.filter(Boolean).length;
    customTrackDisclosure.setMeta(
      activeCount > 0 ? `${activeCount} active` : loadedCount > 0 ? `${loadedCount} paused` : "Empty",
      activeCount > 0 ? "primary" : undefined,
    );
    for (const s of [0, 1, 2] as const) {
      const btn = customSlotBtns[s];
      if (!btn) continue;
      const t = currentCustomTracks[s];
      btn.textContent = t ? `Slot ${s + 1} · ${t.enabled ? "On" : "Off"}` : `Slot ${s + 1}`;
      btn.setAttribute("aria-pressed", String(s === activeCustomSlot));
    }
    const activeTrack = currentCustomTracks[activeCustomSlot] ?? null;
    customTrackUploadBtn.disabled = !currentChatAvailable;
    if (activeTrack) {
      const kb = Math.max(1, Math.round(activeTrack.sizeBytes / 1024));
      customTrackTitle.textContent = activeTrack.name;
      customTrackHint.textContent = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
      customTrackClearBtn.hidden = false;
      customTrackClearBtn.disabled = !currentChatAvailable;
      customTrackControls.hidden = false;
      customTrackEnabledSwitch.setValue(activeTrack.enabled);
      customTrackEnabledSwitch.setDisabled(!currentChatAvailable);
      customTrackRoutingSelect.setValue(activeTrack.routing);
      customTrackRoutingSelect.setDisabled(!currentChatAvailable);
      if (customTrackVolumeTimer === null) {
        customTrackVolumeSlider.setValue(Math.round(activeTrack.volume * 100));
      }
      customTrackVolumeSlider.setDisabled(!currentChatAvailable);
    } else {
      customTrackTitle.textContent = `No custom track in Slot ${activeCustomSlot + 1}`;
      customTrackHint.textContent = "MP3, OGG, or WAV up to 6 MB";
      customTrackClearBtn.hidden = true;
      customTrackControls.hidden = true;
    }
  };

  for (const s of [0, 1, 2] as const) {
    const btn = el("button", "lws-filter-btn", `Slot ${s + 1}`);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(s === 0));
    btn.addEventListener("click", () => {
      activeCustomSlot = s;
      syncCustomSlotUi();
    });
    customSlotBtns.push(btn);
    customSlotStrip.appendChild(btn);
  }

  customTrackFileInput.addEventListener("change", () => {
    const file = customTrackFileInput.files?.[0];
    customTrackFileInput.value = "";
    if (!file) return;
    if (file.size === 0) {
      explicitError = "Selected audio file is empty.";
      syncNotice();
      return;
    }
    if (file.size > MAX_CUSTOM_TRACK_BYTES) {
      explicitError = "Custom ambient track must be 6 MB or smaller.";
      syncNotice();
      return;
    }
    explicitError = null;
    syncNotice();
    const targetSlot = activeCustomSlot;
    void file
      .arrayBuffer()
      .then((buffer) => {
        const base64 = arrayBufferToBase64(buffer);
        sendToBackend({
          type: "upload_custom_track",
          slot: targetSlot,
          name: file.name,
          base64,
          routing: customTrackRoutingSelect.getValue() as CustomAmbientTrackRouting,
        });
      })
      .catch(() => {
        explicitError = "Could not read the selected audio file.";
        syncNotice();
      });
  });

  customTrackControls.append(
    makeSwitchRow("Play custom track", customTrackEnabledSwitch),
    makeField("Acoustic routing", customTrackRoutingSelect.element),
    customTrackVolumeSlider.element,
  );
  customTrackDisclosure.body.append(customSlotStrip, customTrackFileInput, dropzone, customTrackControls);
  atmospherePanel.appendChild(customTrackDisclosure.details);

  // =========================================================================
  // TAB 3: TRACKING (Visual Mode Picker + Sidecar Config + Macros)
  // =========================================================================

  const trackingModeSection = el("section", "lws-divider-section");
  trackingModeSection.appendChild(el("h4", "lws-section-title", "Tracking mode"));

  const modeGrid = el("div", "lws-mode-grid");
  const sidecarModeCard = el("button", "lws-mode-card");
  sidecarModeCard.type = "button";
  sidecarModeCard.append(
    el("span", "lws-mode-card-title", "Background sidecar"),
    el("span", "lws-mode-card-sub", "Cache-friendly · zero tags in prose"),
  );
  sidecarModeCard.addEventListener("click", () => savePrefs({ trackingMode: "sidecar" as WeatherTrackingMode }));

  const legacyModeCard = el("button", "lws-mode-card");
  legacyModeCard.type = "button";
  legacyModeCard.append(
    el("span", "lws-mode-card-title", "Legacy XML tags"),
    el("span", "lws-mode-card-sub", "Main model emits <weather-state>"),
  );
  legacyModeCard.addEventListener("click", () => savePrefs({ trackingMode: "tags" as WeatherTrackingMode }));

  modeGrid.append(sidecarModeCard, legacyModeCard);

  const sensoryCuesSwitch = track(
    createSwitchControl(components, {
      checked: true,
      ariaLabel: "Include sensory and shift cues in prompt",
      onChange: (checked) => savePrefs({ includeSensoryCues: checked }),
    }),
  );

  trackingModeSection.append(
    modeGrid,
    makeSwitchRow(
      "Include sensory & shift cues",
      sensoryCuesSwitch,
      "Adds compact weather transition deltas when the scene shifts.",
    ),
  );
  trackingPanel.appendChild(trackingModeSection);

  // Sidecar AI Section
  const sidecarSection = el("section", "lws-divider-section");
  const sidecarHead = el("div", "lws-section-head");
  sidecarHead.appendChild(el("h4", "lws-section-title", "Sidecar AI"));
  const sidecarStatusBadge = makeInlineBadge("Ready");
  sidecarHead.appendChild(sidecarStatusBadge.el);

  const sidecarConnectionSelect = track(
    createSelectControl(components, {
      value: "",
      ariaLabel: "Sidecar connection profile",
      placeholder: "Active / default connection",
      searchThreshold: 6,
      options: buildOrganizedConnectionOptions([], null, { selectedId: null }),
      onChange: (value) => savePrefs({ sidecarConnectionId: value || null }),
    }),
  );

  const clearModelBtn = el("button", "lws-link-btn", "Use profile default");
  clearModelBtn.type = "button";
  clearModelBtn.hidden = true;

  const sidecarModelControl = track(
    createModelComboboxControl(components, {
      value: "",
      connectionId: null,
      placeholder: "Use profile default model",
      browseHint: "Leave empty to use the selected connection profile's default model.",
      onChange: (trimmed) => {
        clearModelBtn.hidden = !trimmed;
        pendingModelValue = trimmed;
        if (modelSaveTimer !== null) window.clearTimeout(modelSaveTimer);
        modelSaveTimer = window.setTimeout(() => {
          modelSaveTimer = null;
          if (pendingModelValue !== null) {
            savePrefs({ sidecarModel: pendingModelValue || null });
            pendingModelValue = null;
          }
        }, 250);
      },
    }),
  );

  clearModelBtn.addEventListener("click", () => {
    if (modelSaveTimer !== null) {
      window.clearTimeout(modelSaveTimer);
      modelSaveTimer = null;
    }
    pendingModelValue = null;
    sidecarModelControl.setValue("");
    clearModelBtn.hidden = true;
    savePrefs({ sidecarModel: null });
  });

  const sidecarTriggerSelect = track(
    createSelectControl(components, {
      value: "every-turn",
      ariaLabel: "Extraction cadence",
      searchThreshold: 99,
      options: [
        { value: "every-turn", label: "Every assistant turn" },
        { value: "smart", label: "Smart (on scene/time shifts)" },
        { value: "every-n-turns", label: "Every N assistant turns" },
        { value: "manual-only", label: "Manual only" },
      ],
      onChange: (value) => savePrefs({ sidecarTriggerMode: value as SidecarTriggerMode }),
    }),
  );

  const sidecarIntervalStepper = track(
    createStepperControl(components, {
      value: 2,
      min: 1,
      max: 20,
      step: 1,
      integer: true,
      ariaLabel: "Extract every N turns",
      onChange: (value) => savePrefs({ sidecarIntervalTurns: Math.max(1, Math.min(20, Math.round(value))) }),
    }),
  );
  const sidecarIntervalField = makeField("Extract every N turns", sidecarIntervalStepper.element);
  sidecarIntervalField.hidden = true;

  const sidecarActionRow = el("div", "lws-btn-row");
  const extractNowBtn = el("button", "lws-btn lws-btn-primary", "Analyze scene now");
  extractNowBtn.type = "button";
  extractNowBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    sendToBackend({ type: "extract_now" });
  });
  const refreshProfilesBtn = el("button", "lws-btn", "Refresh profiles");
  refreshProfilesBtn.type = "button";
  refreshProfilesBtn.addEventListener("click", () => {
    sendToBackend({ type: "refresh_connections" });
  });
  sidecarActionRow.append(extractNowBtn, refreshProfilesBtn);

  const migrationRow = el("div", "lws-row");
  const migrationCopy = el("div", "lws-row-copy");
  migrationCopy.append(
    el("div", "lws-row-title", "Migrate legacy XML tags"),
    el("div", "lws-hint", "Move inline tags in this chat into hidden metadata."),
  );
  const migrateTagsBtn = el("button", "lws-btn lws-btn-sm", "Migrate");
  migrateTagsBtn.type = "button";
  migrateTagsBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    sendToBackend({ type: "migrate_chat_tags" });
  });
  migrationRow.append(migrationCopy, migrateTagsBtn);
  const migrationStatusText = el("p", "lws-hint");
  migrationStatusText.hidden = true;

  sidecarSection.append(
    sidecarHead,
    makeField("Connection profile", sidecarConnectionSelect.element),
    makeField("Model override", sidecarModelControl.element, clearModelBtn),
    makeField("Extraction cadence", sidecarTriggerSelect.element),
    sidecarIntervalField,
    sidecarActionRow,
    migrationRow,
    migrationStatusText,
  );
  trackingPanel.appendChild(sidecarSection);

  // Legacy Tag Prompt Snippet
  const legacySection = el("section", "lws-divider-section");
  legacySection.hidden = true;
  legacySection.appendChild(el("h4", "lws-section-title", "Legacy prompt snippet"));
  const legacyCopyBtn = el("button", "lws-btn lws-btn-sm", "Copy");
  legacyCopyBtn.type = "button";
  legacyCopyBtn.addEventListener("click", () => {
    void copyTextToClipboard("{{weather_tracker}}").then((ok) => {
      if (!ok) return;
      legacyCopyBtn.textContent = "Copied";
      window.setTimeout(() => { legacyCopyBtn.textContent = "Copy"; }, 1400);
    });
  });
  const legacyCodeRow = el("div", "lws-code-row");
  legacyCodeRow.append(el("code", "lws-code-pill", "{{weather_tracker}}"), legacyCopyBtn);
  legacySection.append(
    el("p", "lws-hint", "Place this in your active system prompt so the main model emits <weather-state> tags."),
    legacyCodeRow,
  );
  trackingPanel.appendChild(legacySection);

  // Reference Macros Disclosure
  const macrosSection = makeDisclosure("Reference macros", false);
  const visualCopyBtn = el("button", "lws-btn lws-btn-sm", "Copy");
  visualCopyBtn.type = "button";
  visualCopyBtn.addEventListener("click", () => {
    void copyTextToClipboard("{{weather_visual_tags}}").then((ok) => {
      if (!ok) return;
      visualCopyBtn.textContent = "Copied";
      window.setTimeout(() => { visualCopyBtn.textContent = "Copy"; }, 1400);
    });
  });
  const visualRow = el("div", "lws-code-row");
  visualRow.append(el("code", "lws-code-pill", "{{weather_visual_tags}}"), visualCopyBtn);

  const macroChipsWrap = el("div", "lws-macro-chips");
  for (const macro of GRANULAR_MACROS) {
    const chip = el("button", "lws-macro-chip", macro);
    chip.type = "button";
    chip.title = `Copy ${macro}`;
    chip.addEventListener("click", () => {
      void copyTextToClipboard(macro).then((ok) => {
        if (!ok) return;
        chip.textContent = "Copied!";
        chip.dataset.copied = "true";
        window.setTimeout(() => {
          chip.textContent = macro;
          delete chip.dataset.copied;
        }, 1200);
      });
    });
    macroChipsWrap.appendChild(chip);
  }
  macrosSection.body.append(
    el("p", "lws-hint", "Click any token to copy it for prompts or image generation."),
    visualRow,
    macroChipsWrap,
  );
  trackingPanel.appendChild(macrosSection.details);

  // =========================================================================
  // TAB 4: WORLD (Celestial Preview + Calendar/Climate + Locations + Timeline)
  // =========================================================================

  // Live Celestial & Calendar Preview Strip
  const celestialStrip = el("div", "lws-celestial-strip");
  const celestialDateVal = el("span", "lws-celestial-v", "—");
  const celestialSeasonVal = el("span", "lws-celestial-v", "—");
  const celestialMoonVal = el("span", "lws-celestial-v", "—");
  const makeCelestialCell = (k: string, valEl: HTMLElement) => {
    const cell = el("div", "lws-celestial-cell");
    cell.append(el("span", "lws-celestial-k", k), valEl);
    return cell;
  };
  celestialStrip.append(
    makeCelestialCell("Calendar", celestialDateVal),
    makeCelestialCell("Season", celestialSeasonVal),
    makeCelestialCell("Lunar", celestialMoonVal),
  );
  worldPanel.appendChild(celestialStrip);

  // Astronomy & Climate Section
  const worldSection = el("section", "lws-divider-section");
  const worldHead = el("div", "lws-section-head");
  worldHead.appendChild(el("h4", "lws-section-title", "Calendar & climate"));
  const worldSaveBadge = makeInlineBadge("Saved");
  worldHead.appendChild(worldSaveBadge.el);

  const markWorldDirty = () => {
    worldDraftDirty = true;
    worldSaveBadge.set("Unsaved", "warning");
  };

  const latitudeStepper = track(
    createStepperControl(components, {
      value: DEFAULT_WORLD_CONFIG.latitude,
      min: -89,
      max: 89,
      step: 1,
      integer: false,
      ariaLabel: "Latitude degrees",
      onChange: () => {
        markWorldDirty();
        syncLatitudePresetFromValue();
      },
    }),
  );

  const latitudePresetSelect = track(
    createSelectControl(components, {
      value: "40",
      ariaLabel: "Region preset",
      searchThreshold: 12,
      options: [
        ...LATITUDE_PRESETS.map((p) => ({ value: String(p.latitude), label: p.label })),
        { value: "custom", label: "Custom latitude" },
      ],
      onChange: (value) => {
        if (value !== "custom") {
          latitudeStepper.setValue(Number(value));
          markWorldDirty();
        }
      },
    }),
  );

  const syncLatitudePresetFromValue = () => {
    const val = latitudeStepper.getValue();
    const matched = LATITUDE_PRESETS.find((p) => Math.abs(p.latitude - val) < 0.05);
    latitudePresetSelect.setValue(matched ? String(matched.latitude) : "custom");
  };

  const calendarModeSelect = track(
    createSelectControl(components, {
      value: "gregorian",
      ariaLabel: "Calendar display",
      searchThreshold: 99,
      options: [
        { value: "gregorian", label: "Gregorian (standard)" },
        { value: "day-counter", label: "Day counter (Day 1, Day 2…)" },
        { value: "fantasy", label: "Fantasy (custom 12-month)" },
        { value: "stardate", label: "Stardate (sci-fi)" },
      ],
      onChange: () => markWorldDirty(),
    }),
  );

  const eraLabelInput = el("input", "lws-input");
  eraLabelInput.type = "text";
  eraLabelInput.placeholder = "e.g. Third Age, Stardate, Year 1";
  eraLabelInput.addEventListener("input", markWorldDirty);

  const lunarCycleInput = el("input", "lws-input");
  lunarCycleInput.type = "number";
  lunarCycleInput.min = "4";
  lunarCycleInput.max = "365";
  lunarCycleInput.step = "0.1";
  lunarCycleInput.value = String(Math.round(DEFAULT_WORLD_CONFIG.lunarCycleDays * 10) / 10);
  lunarCycleInput.addEventListener("input", markWorldDirty);

  const secondMoonInput = el("input", "lws-input");
  secondMoonInput.type = "number";
  secondMoonInput.min = "4";
  secondMoonInput.max = "365";
  secondMoonInput.step = "0.1";
  secondMoonInput.value = String(DEFAULT_WORLD_CONFIG.secondMoonCycleDays);
  secondMoonInput.addEventListener("input", markWorldDirty);
  const secondMoonField = makeField("Second moon cycle (days)", secondMoonInput);
  secondMoonField.hidden = true;

  const secondMoonSwitch = track(
    createSwitchControl(components, {
      checked: false,
      ariaLabel: "Enable twin fantasy moon",
      onChange: (checked) => {
        secondMoonField.hidden = !checked;
        markWorldDirty();
      },
    }),
  );

  const climateRuleInput = el("textarea", "lws-textarea");
  climateRuleInput.rows = 2;
  climateRuleInput.placeholder = "e.g. Perpetual winter; snow never melts; temperatures stay below 28F";
  climateRuleInput.addEventListener("input", markWorldDirty);

  const saveWorldBtn = el("button", "lws-btn lws-btn-primary", "Save world settings");
  saveWorldBtn.type = "button";
  saveWorldBtn.addEventListener("click", () => {
    explicitError = null;
    syncNotice();
    worldDraftDirty = false;
    worldSaveBadge.set("Saved", "success");
    const latitude = Number(latitudeStepper.getValue());
    const lunarCycle = Number(lunarCycleInput.value);
    const secondCycle = Number(secondMoonInput.value);
    sendToBackend({
      type: "save_world_config",
      config: {
        latitude: Number.isFinite(latitude) ? latitude : DEFAULT_WORLD_CONFIG.latitude,
        calendarMode: calendarModeSelect.getValue() as WeatherCalendarMode,
        calendarEraLabel: eraLabelInput.value.trim(),
        lunarCycleDays: Number.isFinite(lunarCycle) && lunarCycle >= 4 ? lunarCycle : DEFAULT_WORLD_CONFIG.lunarCycleDays,
        secondMoonEnabled: secondMoonSwitch.getValue(),
        secondMoonCycleDays: Number.isFinite(secondCycle) && secondCycle >= 4 ? secondCycle : DEFAULT_WORLD_CONFIG.secondMoonCycleDays,
        climateRule: climateRuleInput.value.trim(),
      },
    });
  });

  const worldGrid = el("div", "lws-grid-2");
  worldGrid.append(
    makeField("Region preset", latitudePresetSelect.element),
    makeField("Latitude (°)", latitudeStepper.element),
    makeField("Calendar display", calendarModeSelect.element),
    makeField("Era / prefix label", eraLabelInput),
    makeField("Lunar cycle (days)", lunarCycleInput),
    secondMoonField,
  );

  worldSection.append(
    worldHead,
    worldGrid,
    makeSwitchRow("Enable twin fantasy moon", secondMoonSwitch),
    makeField("World climate rule", climateRuleInput),
    saveWorldBtn,
  );
  worldPanel.appendChild(worldSection);

  // Remembered Locations
  const locationsSection = el("section", "lws-divider-section");
  const locationsHead = el("div", "lws-section-head");
  locationsHead.appendChild(el("h4", "lws-section-title", "Remembered locations"));
  const clearLocationsBtn = el("button", "lws-link-btn", "Clear all");
  clearLocationsBtn.type = "button";
  clearLocationsBtn.addEventListener("click", () => {
    void confirmAction({
      title: "Clear location climate memory?",
      message: "LumiWeather will forget all remembered location climates for this chat.",
      confirmLabel: "Clear all",
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      sendToBackend({ type: "clear_location_memory" });
    });
  });
  locationsHead.appendChild(clearLocationsBtn);
  const locationMemoryList = el("div", "lws-chip-list");
  locationsSection.append(locationsHead, locationMemoryList);
  worldPanel.appendChild(locationsSection);

  // Vertical Weather Chronicle Timeline
  const almanacSection = el("section", "lws-divider-section");
  const almanacHead = el("div", "lws-section-head");
  const almanacTitleWrap = el("div", "lws-deck-title-group");
  almanacTitleWrap.appendChild(el("h4", "lws-section-title", "Weather chronicle"));
  const almanacStatsBadge = makeInlineBadge("0 scenes");
  almanacTitleWrap.appendChild(almanacStatsBadge.el);
  const almanacRefreshBtn = el("button", "lws-btn lws-btn-sm lws-btn-ghost", "Refresh");
  almanacRefreshBtn.type = "button";
  almanacRefreshBtn.addEventListener("click", () => {
    sendToBackend({ type: "request_almanac" });
  });
  almanacHead.append(almanacTitleWrap, almanacRefreshBtn);

  const almanacList = el("div", "lws-timeline");
  almanacSection.append(almanacHead, almanacList);
  worldPanel.appendChild(almanacSection);

  // =========================================================================
  // Sync Helpers
  // =========================================================================

  const applyStateToManualEditor = (state: WeatherState | null) => {
    if (!state) {
      manualConditionSelect.setValue("clear");
      manualPaletteSelect.setValue("day");
      manualSeasonSelect.setValue("");
      manualExposureSelect.setValue("outdoor");
      manualStackedPhenomena = [];
      manualPhenomenonSelect.setValue("none");
      manualBiomeSelect.setValue("auto");
      renderManualPhenomenaChips();
      manualWindDirectionSelect.setValue("none");
      locationInput.value = "";
      dateInput.value = "";
      timeInput.value = "";
      temperatureInput.value = "";
      windInput.value = "";
      summaryInput.value = "";
      forecastInput.value = "";
      manualIntensitySlider.setValue(30);
      return;
    }

    manualConditionSelect.setValue(state.condition);
    manualPaletteSelect.setValue(state.palette);
    manualSeasonSelect.setValue(state.seasonOverride ?? "");
    manualExposureSelect.setValue(state.exposure ?? "outdoor");
    manualStackedPhenomena = getActivePhenomena(state);
    manualPhenomenonSelect.setValue(manualStackedPhenomena[0] ?? "none");
    manualBiomeSelect.setValue(state.biome ?? "auto");
    renderManualPhenomenaChips();
    manualWindDirectionSelect.setValue(state.windDirection ?? "none");
    if (document.activeElement !== locationInput) locationInput.value = state.location;
    if (document.activeElement !== dateInput) dateInput.value = state.date;
    if (document.activeElement !== timeInput) timeInput.value = state.time;
    if (document.activeElement !== temperatureInput) temperatureInput.value = state.temperature;
    if (document.activeElement !== windInput) windInput.value = state.wind;
    if (document.activeElement !== summaryInput) summaryInput.value = state.summary;
    if (document.activeElement !== forecastInput) forecastInput.value = encodeForecastText(state.forecast);
    manualIntensitySlider.setValue(Math.round(state.intensity * 100));
  };

  const renderLiveStage = (
    prefs: WeatherPrefs,
    state: WeatherState | null,
    chatAvailable: boolean,
    worldConfig: WeatherWorldConfig,
    almanac: WeatherAlmanac | undefined,
  ) => {
    const isSidecar = (prefs.trackingMode ?? "sidecar") === "sidecar";
    const displayTemp = state ? formatTemperatureForUnit(state.temperature, prefs.temperatureUnit) : "--";
    const phase = state ? resolveHudTimePhase(state.palette, hourFromStoryTime(state.time)) : "day";

    stage.dataset.palette = state?.palette ?? "day";
    stage.dataset.condition = state?.condition ?? "clear";
    stage.dataset.phenomenon = state?.phenomenon ?? "none";
    stage.dataset.exposure = state?.exposure ?? "outdoor";
    stage.dataset.biome = state?.biome ?? "auto";
    stage.dataset.timePhase = state
      ? resolveDiurnalState(state.palette, state.date, state.time, worldConfig.latitude).phase
      : "day";

    stageIconWrap.innerHTML = conditionIcon(state?.condition ?? "clear", phase);
    stageTempEl.textContent = displayTemp;

    if (!state) {
      stageLocationEl.textContent = chatAvailable ? "No scene tracked yet" : "No active chat";
      stageSubEl.textContent = isSidecar ? "Background sidecar ready" : "Waiting for weather-state tag";
      stageSummaryEl.textContent = !chatAvailable
        ? "Open a chat to view or customize its weather scene."
        : isSidecar
          ? "The sidecar analyzes weather automatically after replies, or tap Sync above."
          : "Add {{weather_tracker}} to your prompt so the model emits weather tags.";
      solarWrap.hidden = true;
      telemetryEl.innerHTML = "";
      forecastRail.hidden = true;
      stageStatus.dataset.tone = "neutral";
      stageStatusLabel.textContent = chatAvailable ? "Waiting" : "No chat";
      celestialDateVal.textContent = "—";
      celestialSeasonVal.textContent = "—";
      celestialMoonVal.textContent = "—";
    } else {
      const displayDate = formatWorldDate(state.date, worldConfig, almanac?.firstDate);
      const lunar = resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays);
      const solar = resolveSolarArc(state.date, state.time, worldConfig.latitude);

      stageLocationEl.textContent = state.location || "Current scene";
      const subParts = [
        formatLabelWords(state.condition),
        state.exposure && state.exposure !== "outdoor" ? formatLabelWords(state.exposure) : null,
        state.phenomenon && state.phenomenon !== "none" ? formatLabelWords(state.phenomenon) : null,
      ].filter(Boolean);
      stageSubEl.textContent = subParts.join(" · ");
      stageSummaryEl.textContent = state.summary || "Ambient weather synced with the story.";

      // Live Solar Horizon Arc
      solarWrap.hidden = false;
      sunriseVal.textContent = formatSolarHour(solar.sunriseHour, solar.polar);
      sunsetVal.textContent = formatSolarHour(solar.sunsetHour, solar.polar);
      solarSvgSlot.innerHTML = buildSolarArcSvg(solar, state.time);

      // Clean borderless telemetry line
      telemetryEl.innerHTML = "";
      const addTelemetry = (text: string) => {
        telemetryEl.appendChild(el("span", "lws-telemetry-item", text));
      };
      addTelemetry(`${displayDate} · ${state.time}`);
      if (state.wind) {
        addTelemetry(state.windDirection && state.windDirection !== "none" ? `${state.wind} (${state.windDirection})` : state.wind);
      }
      if (lunar) addTelemetry(lunar.label);

      // Flush integrated 3-day Forecast Rail
      if (state.forecast.length > 0) {
        forecastRail.innerHTML = "";
        for (const entry of state.forecast.slice(0, MAX_FORECAST_DAYS)) {
          const col = el("button", "lws-forecast-col");
          col.type = "button";
          col.title = `Jump scene to ${entry.date}: ${entry.summary}`;
          const icon = el("span", "lws-forecast-icon");
          icon.innerHTML = conditionIcon(entry.condition, "day");
          const dateEl = el("span", "lws-forecast-date", entry.date.slice(5));
          const tempEl = el("span", "lws-forecast-temp", formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit));
          col.append(icon, dateEl, tempEl);
          col.disabled = !chatAvailable;
          col.addEventListener("click", () => {
            explicitError = null;
            syncNotice();
            manualDraftDirty = false;
            sendToBackend({ type: "apply_forecast_day", entry });
          });
          forecastRail.appendChild(col);
        }
        forecastRail.hidden = false;
      } else {
        forecastRail.hidden = true;
      }

      const rel = formatRelativeTime(state.updatedAt);
      if (state.source === "manual") {
        stageStatus.dataset.tone = "warning";
        stageStatusLabel.textContent = `Manual lock · ${rel}`;
      } else {
        stageStatus.dataset.tone = "success";
        stageStatusLabel.textContent = `Story sync · ${rel}`;
      }

      // Live Celestial Preview Strip on World Tab
      celestialDateVal.textContent = displayDate;
      celestialSeasonVal.textContent = formatLabelWords(state.seasonOverride ?? solar.season);
      celestialMoonVal.textContent = lunar ? lunar.label : "—";
    }

    stageAnalyzeBtn.hidden = !isSidecar;
    stageAnalyzeBtn.disabled = !chatAvailable;
    const isManual = state?.source === "manual";
    manualBanner.hidden = !isManual || !chatAvailable;
    quickResumeBtn.disabled = !chatAvailable;
    stageLockBtn.hidden = isManual;
    stageLockBtn.dataset.active = "false";
    stageLockIcon.innerHTML = LOCK_ICON_SVG;
    stageLockLabel.textContent = "Lock";
    stageLockBtn.title = "Lock current weather scene";
    stageLockBtn.disabled = !chatAvailable || !state;
    for (const btn of timeBarButtons) btn.disabled = !chatAvailable;

    if (fallbackHeaderStatus) {
      fallbackHeaderStatus.textContent = state
        ? `${formatLabelWords(state.condition)} ${displayTemp}`
        : chatAvailable
          ? "Waiting"
          : "No chat";
    }
  };

  return {
    root,
    sync(prefs, state, statusOverride, chatId = null, syncOpts) {
      const chatChanged = chatId !== currentChatId;
      currentChatId = chatId;
      currentState = state;
      currentStatusOverride = statusOverride;

      if (chatChanged) {
        manualDraftDirty = false;
        worldDraftDirty = false;
        explicitError = null;
      }

      const chatAvailable = Boolean(chatId);
      currentChatAvailable = chatAvailable;
      const isSidecar = (prefs.trackingMode ?? "sidecar") === "sidecar";
      const worldConfig = syncOpts?.worldConfig ?? currentWorldConfig;
      currentWorldConfig = worldConfig;
      const locationMemory = syncOpts?.locationMemory ?? [];
      const almanac = syncOpts?.almanac;
      const customTrack = syncOpts?.customTrack ?? null;
      currentCustomTracks = syncOpts?.customTracks ?? [customTrack, null, null];
      const soundProfile = syncOpts?.soundProfile ?? null;

      syncDiurnalButtons(
        state
          ? resolveDiurnalState(state.palette, state.date, state.time, worldConfig.latitude).phase
          : selectedDiurnalOverride,
      );
      for (const [, dBtn] of diurnalBtns) dBtn.disabled = !chatAvailable;

      syncNotice();

      // Update tab indicator dots
      const sceneDot = tabDots.get("scene");
      if (sceneDot) {
        sceneDot.hidden = state?.source !== "manual";
        sceneDot.dataset.tone = "warning";
      }
      const atmoDot = tabDots.get("atmosphere");
      if (atmoDot) {
        atmoDot.hidden = !prefs.soundEnabled;
        atmoDot.dataset.tone = "success";
      }
      const trackingDot = tabDots.get("tracking");
      if (trackingDot) {
        const st = syncOpts?.extractionStatus;
        trackingDot.hidden = st !== "running" && st !== "error";
        trackingDot.dataset.tone = st === "error" ? "error" : "primary";
      }

      // --- Tab 1: Scene ---
      renderLiveStage(prefs, state, chatAvailable, worldConfig, almanac);

      const matchedPresetId = matchWeatherScenePreset(state);
      for (const item of presetEntries) {
        item.btn.dataset.active = String(matchedPresetId === item.preset.id);
        item.btn.disabled = !chatAvailable;
        const unitTemp = formatTemperatureForUnit(item.preset.state.temperature, prefs.temperatureUnit);
        const tag =
          item.preset.state.phenomenon && item.preset.state.phenomenon !== "none"
            ? formatLabelWords(item.preset.state.phenomenon)
            : item.preset.state.exposure && item.preset.state.exposure !== "outdoor"
              ? formatLabelWords(item.preset.state.exposure)
              : formatLabelWords(item.preset.state.palette);
        item.metaEl.textContent = `${unitTemp} · ${tag}`;
      }

      const isManual = state?.source === "manual";
      manualSection.setMeta(isManual ? "Manual lock" : "Story sync", isManual ? "warning" : undefined);
      manualOverrideSwitch.setValue(isManual);
      manualOverrideSwitch.setDisabled(!chatAvailable);
      applyManualBtn.textContent = isManual ? "Apply manual scene" : "Update story scene";
      applyManualBtn.disabled = !chatAvailable;
      resumeSyncBtn.disabled = !chatAvailable || !isManual;
      manualConditionSelect.setDisabled(!chatAvailable);
      manualPaletteSelect.setDisabled(!chatAvailable);
      manualSeasonSelect.setDisabled(!chatAvailable);
      manualExposureSelect.setDisabled(!chatAvailable);
      manualPhenomenonSelect.setDisabled(!chatAvailable);
      manualBiomeSelect.setDisabled(!chatAvailable);
      manualWindDirectionSelect.setDisabled(!chatAvailable);
      manualIntensitySlider.setDisabled(!chatAvailable);
      locationInput.disabled = !chatAvailable;
      dateInput.disabled = !chatAvailable;
      timeInput.disabled = !chatAvailable;
      temperatureInput.disabled = !chatAvailable;
      windInput.disabled = !chatAvailable;
      summaryInput.disabled = !chatAvailable;
      forecastInput.disabled = !chatAvailable;

      if (!manualDraftDirty) {
        applyStateToManualEditor(state);
      }

      // --- Tab 2: FX & Audio ---
      effectsMasterSwitch.setValue(prefs.effectsEnabled);
      efficiencyBadge.el.hidden = !syncOpts?.efficiencyMode;
      if (syncOpts?.efficiencyMode) efficiencyBadge.set("Efficiency Mode", "warning");
      lightningSwitch.setValue(prefs.lightningFlashEnabled);
      indoorWarmthSwitch.setValue(prefs.indoorWarmthEnabled !== false);
      parallaxSwitch.setValue(prefs.parallaxEnabled !== false);
      interactiveFxSwitch.setValue(prefs.interactiveFxEnabled !== false);
      transitionsSwitch.setValue(prefs.transitionsEnabled);
      pauseSwitch.setValue(prefs.pauseEffects);
      forecastSwitch.setValue(prefs.showForecast);
      layerModeSelect.setValue(prefs.layerMode);
      performancePresetSelect.setValue(prefs.performancePreset ?? "balanced");
      fpsCapSelect.setValue(String(prefs.fpsCap ?? "auto"));
      unitSelect.setValue(prefs.temperatureUnit);
      reducedMotionSelect.setValue(prefs.reducedMotion);
      clockModeSelect.setValue(prefs.clockMode);
      if (pendingIntensity === null) {
        intensitySlider.setValue(Math.round(prefs.intensity * 100));
      }

      const soundOn = Boolean(prefs.soundEnabled);
      soundEnabledSwitch.setValue(soundOn);
      eqEl.dataset.active = String(soundOn && Boolean(state) && Boolean(prefs.effectsEnabled));
      soundMixPresetSelect.setValue(prefs.soundMixPreset ?? "balanced");
      soundBiomeSelect.setValue(prefs.soundBiomeOverride ?? "auto");
      soundHearthSelect.setValue(prefs.soundHearthMode ?? "auto");
      soundWarmthSwitch.setValue(prefs.soundWarmthEnabled !== false);
      soundDuckSwitch.setValue(prefs.soundDuckOnTts !== false);
      soundBackgroundSwitch.setValue(Boolean(prefs.soundPlayInBackground));
      waterSwitch.setValue(prefs.waterEnabled !== false);
      wildlifeSwitch.setValue(prefs.wildlifeEnabled !== false);
      airBedSwitch.setValue(prefs.airBedEnabled !== false);
      phenomenaAudioSwitch.setValue(prefs.phenomenaAudioEnabled !== false);
      microEventsSwitch.setValue(prefs.microEventsEnabled !== false);
      worldChimesSwitch.setValue(prefs.worldChimesEnabled !== false);

      if (!volumeSaveTimers.has("soundVolume")) masterVolSlider.setValue(Math.round((prefs.soundVolume ?? 0.55) * 100));
      if (!volumeSaveTimers.has("rainVolume")) rainVolSlider.setValue(Math.round((prefs.rainVolume ?? 1) * 100));
      if (!volumeSaveTimers.has("windVolume")) windVolSlider.setValue(Math.round((prefs.windVolume ?? 1) * 100));
      if (!volumeSaveTimers.has("thunderVolume")) thunderVolSlider.setValue(Math.round((prefs.thunderVolume ?? 1) * 100));
      if (!volumeSaveTimers.has("ambienceVolume")) ambienceVolSlider.setValue(Math.round((prefs.ambienceVolume ?? 1) * 100));

      const activeSoundSummary = describeActiveSoundscapeLayers(soundProfile, currentCustomTracks);
      activeLayerChips.innerHTML = "";
      if (!soundOn) {
        soundDeckSub.textContent = "Muted · enable to mix weather & biome audio";
        activeLayerChips.hidden = true;
      } else {
        const expLabel = formatLabelWords(state?.exposure ?? "outdoor");
        const mixLabel = formatLabelWords(prefs.soundMixPreset ?? "balanced");
        soundDeckSub.textContent = activeSoundSummary.acoustics || `${expLabel} · ${mixLabel}`;
        activeLayerChips.hidden = false;
        if (activeSoundSummary.layers.length === 0) {
          activeLayerChips.appendChild(el("span", "lws-hint", "Quiet scene — waiting for ambient layers."));
        } else {
          for (const layer of activeSoundSummary.layers) {
            const chip = el("span", "lws-layer-chip", layer.label);
            chip.dataset.kind = layer.kind;
            activeLayerChips.appendChild(chip);
          }
        }
      }

      syncCustomSlotUi();

      // --- Tab 3: Tracking ---
      sidecarModeCard.setAttribute("aria-pressed", String(isSidecar));
      legacyModeCard.setAttribute("aria-pressed", String(!isSidecar));
      sensoryCuesSwitch.setValue(prefs.includeSensoryCues !== false);
      sidecarSection.hidden = !isSidecar;
      legacySection.hidden = isSidecar;

      if (syncOpts?.connections) currentConnections = syncOpts.connections;
      if (syncOpts && "connectionOrganization" in syncOpts) {
        currentConnectionOrg = syncOpts.connectionOrganization ?? null;
      }

      const selectedConnId = prefs.sidecarConnectionId ?? "";
      sidecarConnectionSelect.setOptions(
        buildOrganizedConnectionOptions(currentConnections, currentConnectionOrg, {
          selectedId: selectedConnId || null,
        }),
      );
      sidecarConnectionSelect.setValue(selectedConnId);

      const desiredModel = prefs.sidecarModel ?? "";
      if (pendingModelValue === null) {
        sidecarModelControl.setValue(desiredModel);
        clearModelBtn.hidden = !desiredModel;
      }
      sidecarModelControl.setConnectionId(selectedConnId || null);

      const triggerMode = prefs.sidecarTriggerMode ?? "every-turn";
      sidecarTriggerSelect.setValue(triggerMode);
      sidecarIntervalField.hidden = triggerMode !== "every-n-turns";
      sidecarIntervalStepper.setValue(prefs.sidecarIntervalTurns ?? 2);

      const extractionStatus = syncOpts?.extractionStatus ?? "idle";
      if (extractionStatus === "running") {
        sidecarStatusBadge.set("Analyzing…", "primary");
      } else if (extractionStatus === "error") {
        sidecarStatusBadge.set("Error", "error");
      } else {
        sidecarStatusBadge.set("Ready", "success");
      }
      extractNowBtn.disabled = !chatAvailable || extractionStatus === "running";
      extractNowBtn.textContent = extractionStatus === "running" ? "Analyzing…" : "Analyze scene now";
      stageAnalyzeBtn.disabled = !chatAvailable || extractionStatus === "running";
      stageAnalyzeLabel.textContent = extractionStatus === "running" ? "Syncing…" : "Sync";

      const migrationStatus = syncOpts?.migrationStatus ?? "idle";
      migrateTagsBtn.disabled = !chatAvailable || migrationStatus === "running";
      migrateTagsBtn.textContent = migrationStatus === "running" ? "Migrating…" : "Migrate";
      if (syncOpts?.migrationDetail) {
        migrationStatusText.textContent = syncOpts.migrationDetail;
        migrationStatusText.hidden = false;
      } else if (syncOpts?.extractionDetail && extractionStatus === "error") {
        migrationStatusText.textContent = syncOpts.extractionDetail;
        migrationStatusText.hidden = false;
      } else {
        migrationStatusText.hidden = true;
      }

      // --- Tab 4: World ---
      if (!worldDraftDirty) {
        worldSaveBadge.set("Saved");
        latitudeStepper.setValue(worldConfig.latitude);
        syncLatitudePresetFromValue();
        calendarModeSelect.setValue(worldConfig.calendarMode);
        if (document.activeElement !== eraLabelInput) eraLabelInput.value = worldConfig.calendarEraLabel;
        if (document.activeElement !== lunarCycleInput) {
          lunarCycleInput.value = String(Math.round(worldConfig.lunarCycleDays * 10) / 10);
        }
        secondMoonSwitch.setValue(worldConfig.secondMoonEnabled);
        secondMoonField.hidden = !worldConfig.secondMoonEnabled;
        if (document.activeElement !== secondMoonInput) {
          secondMoonInput.value = String(Math.round(worldConfig.secondMoonCycleDays * 10) / 10);
        }
        if (document.activeElement !== climateRuleInput) climateRuleInput.value = worldConfig.climateRule;
      }

      latitudePresetSelect.setDisabled(!chatAvailable);
      latitudeStepper.setDisabled(!chatAvailable);
      calendarModeSelect.setDisabled(!chatAvailable);
      eraLabelInput.disabled = !chatAvailable;
      lunarCycleInput.disabled = !chatAvailable;
      secondMoonSwitch.setDisabled(!chatAvailable);
      secondMoonInput.disabled = !chatAvailable;
      climateRuleInput.disabled = !chatAvailable;
      saveWorldBtn.disabled = !chatAvailable;

      // Remembered locations
      clearLocationsBtn.hidden = locationMemory.length === 0;
      clearLocationsBtn.disabled = !chatAvailable;
      locationMemoryList.innerHTML = "";
      if (locationMemory.length === 0) {
        locationMemoryList.appendChild(el("span", "lws-hint", "No locations remembered yet for this chat."));
      } else {
        for (const entry of locationMemory) {
          const chip = el("span", "lws-chip");
          const temp = formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit);
          chip.appendChild(el("span", undefined, `${entry.location} · ${formatLabelWords(entry.condition)} ${temp}`));
          const removeBtn = el("button", undefined, "×");
          removeBtn.type = "button";
          removeBtn.title = `Forget ${entry.location}`;
          removeBtn.setAttribute("aria-label", `Forget ${entry.location}`);
          removeBtn.disabled = !chatAvailable;
          removeBtn.addEventListener("click", () => {
            sendToBackend({ type: "clear_location_memory", location: entry.location });
          });
          chip.appendChild(removeBtn);
          locationMemoryList.appendChild(chip);
        }
      }

      // Vertical Almanac Timeline
      almanacRefreshBtn.disabled = !chatAvailable;
      const entries = almanac?.entries ?? [];
      const daysElapsed = almanac?.daysElapsed ?? 0;
      almanacStatsBadge.set(
        entries.length === 0 ? "0 scenes" : `${daysElapsed}d · ${entries.length}`,
        entries.length > 0 ? "primary" : undefined,
      );
      almanacList.innerHTML = "";
      if (entries.length === 0) {
        almanacList.appendChild(el("span", "lws-hint", "Milestones appear automatically as your story's weather shifts."));
      } else {
        for (const entry of [...entries].reverse()) {
          const row = el("div", "lws-almanac-row");
          const node = el("span", "lws-almanac-node");
          node.innerHTML = conditionIcon(entry.condition, "day");
          const main = el("div", "lws-almanac-main");
          const top = el("div", "lws-almanac-top", `${entry.displayDate} · ${entry.time} · ${entry.location}`);
          const temp = formatTemperatureForUnit(entry.temperature, prefs.temperatureUnit);
          const sub = el(
            "div",
            "lws-almanac-sub",
            `${formatLabelWords(entry.condition)} ${temp}${entry.deltaSummary ? ` · ${entry.deltaSummary}` : ` · ${entry.summary}`}`,
          );
          main.append(top, sub);

          const lockBtn = el("button", "lws-btn lws-btn-sm lws-btn-ghost", "Lock");
          lockBtn.type = "button";
          lockBtn.title = "Lock this chat to this historical scene";
          lockBtn.disabled = !chatAvailable;
          lockBtn.addEventListener("click", () => {
            explicitError = null;
            syncNotice();
            manualDraftDirty = false;
            sendToBackend({ type: "set_manual_state", state: { ...entry.state, source: "manual" } });
          });

          row.append(node, main, lockBtn);
          almanacList.appendChild(row);
        }
      }
    },
    reportError(message) {
      explicitError = message;
      syncNotice();
    },
    clearError() {
      explicitError = null;
      syncNotice();
    },
    destroy() {
      if (intensitySaveTimer !== null) window.clearTimeout(intensitySaveTimer);
      if (pendingIntensity !== null) {
        savePrefs({ intensity: pendingIntensity });
        pendingIntensity = null;
      }
      if (modelSaveTimer !== null) {
        window.clearTimeout(modelSaveTimer);
        modelSaveTimer = null;
      }
      if (pendingModelValue !== null) {
        savePrefs({ sidecarModel: pendingModelValue || null });
        pendingModelValue = null;
      }
      if (customTrackVolumeTimer !== null) {
        window.clearTimeout(customTrackVolumeTimer);
        customTrackVolumeTimer = null;
      }
      for (const timer of volumeSaveTimers.values()) window.clearTimeout(timer);
      volumeSaveTimers.clear();
      for (const control of destroyables) {
        try {
          control.destroy();
        } catch {
          // Best-effort cleanup
        }
      }
      destroyables.length = 0;
      root.remove();
    },
  };
}
