import type {
  SpindleConnectionOrganizationSnapshot,
  SpindleFrontendContext,
  SpindleInputBarActionHandle,
  SpindleUIKeyboardState,
} from "lumiverse-spindle-types";
import {
  destroyAtmosphereEngine,
  setAtmosphereBolideListener,
  setAtmosphereFireworkListener,
  setAtmosphereParallax,
  setAtmospherePointer,
  triggerAtmosphereLightning,
  updateAtmosphereEngine,
} from "./atmosphere-engine";
import {
  buildPresetWeatherState,
  matchWeatherScenePreset,
  WEATHER_PRESET_CATEGORIES,
  WEATHER_SCENE_PRESETS,
} from "./presets";
import { resolveRainProfile } from "./fx-utils";
import { clampMobileHudPosition, isMobileHudLayout, resolveHudPresentation } from "./mobile-layout";
import { resolveSceneTokens } from "./scene-tokens";
import { resolveSceneHosts } from "./scene-hosts";
import { WeatherSoundscape, type SoundscapeProfile } from "./soundscape";
import { conditionIcon, conditionIconLabel } from "./weather-icons";
import {
  formatSolarHour,
  isTimePhasePalette,
  resolveHudTimePhase as sharedResolveHudTimePhase,
  resolveLunarPhase,
  resolveSolarArc,
  timeForDiurnalPhase,
  type SolarPhase,
} from "./time-utils";
import {
  DEFAULT_PREFS,
  WEATHER_EXPOSURES,
  WEATHER_PHENOMENA,
  WEATHER_TAG_NAME,
  clamp,
  formatTemperatureForUnit,
  makeDefaultWeatherState,
  parseHourFromTimeString,
  parseStoryDateTime,
} from "./shared";
import type {
  BackendToFrontend,
  ConnectionProfileSummary,
  CustomAmbientTrackConfig,
  ForecastEntry,
  FrontendToBackend,
  LocationClimateMemoryEntry,
  SoundVolumeChannel,
  TemperatureUnit,
  WeatherAlmanac,
  WeatherClockMode,
  WeatherExposure,
  WeatherPhenomenon,
  SceneTokens,
  WeatherPrefs,
  WeatherState,
  WeatherTimeStep,
  WeatherWorldConfig,
} from "./types";
import { DEFAULT_WORLD_CONFIG, formatWorldDate } from "./world-config";
import { shouldApplyChatState } from "./state-utils";
import { createSettingsUI } from "./ui/settings";
import { LUMIWEATHER_GUIDE } from "./ui/guide";
import { WEATHER_HUD_CSS } from "./ui/styles";
import { shouldProcessWeatherTag } from "./tag-utils";

const GEAR_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.43 12.98a7.79 7.79 0 000-1.96l2.03-1.58a.5.5 0 00.12-.64l-1.92-3.32a.5.5 0 00-.6-.22l-2.39.96a7.88 7.88 0 00-1.69-.98l-.36-2.54a.5.5 0 00-.49-.42h-3.84a.5.5 0 00-.49.42l-.36 2.54c-.6.24-1.16.56-1.69.98l-2.39-.96a.5.5 0 00-.6.22L2.43 8.8a.5.5 0 00.12.64l2.03 1.58a7.79 7.79 0 000 1.96L2.55 14.56a.5.5 0 00-.12.64l1.92 3.32a.5.5 0 00.6.22l2.39-.96c.53.42 1.09.74 1.69.98l.36 2.54a.5.5 0 00.49.42h3.84a.5.5 0 00.49-.42l.36-2.54c.6-.24 1.16-.56 1.69-.98l2.39.96a.5.5 0 00.6-.22l1.92-3.32a.5.5 0 00-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1112 8a3.5 3.5 0 010 7.5z"/></svg>`;
const CHEVRON_DOWN_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>`;
const CHEVRON_UP_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="m7.41 15.41 4.59-4.58 4.59 4.58L18 14l-6-6-6 6z"/></svg>`;
const CLOSE_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="m7.05 5.64 4.95 4.95 4.95-4.95 1.41 1.41L13.41 12l4.95 4.95-1.41 1.41L12 13.41l-4.95 4.95-1.41-1.41L10.59 12 5.64 7.05z"/></svg>`;
const WEATHER_DRAWER_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m17.66 6.34 1.41-1.41"/><path d="M16 12a4 4 0 0 0-7.46-2"/><path d="M17.5 19H7a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 12a3.5 3.5 0 0 1 .5 7Z"/></svg>`;
const LIGHTNING_BOLT_POSITIONS = [23, 51, 75] as const;

const DEFAULT_WIDGET_POSITION = { x: 24, y: 96 };

type FloatWidgetHandle = ReturnType<SpindleFrontendContext["ui"]["createFloatWidget"]>;

/** Token values after the front/back layer adjustments are folded in. */
type ResolvedSceneTokens = SceneTokens;

type FxRoot = {
  root: HTMLDivElement;
  host: HTMLElement | null;
  kind: "back" | "front";
  /** Tokens currently applied, used as the `from` side of the next blend. */
  sceneTokens: ResolvedSceneTokens | null;
  /** Identity of the applied scene, so an identical scene never re-blends. */
  sceneKey: string | null;
  /** Cancels the cleanup timer for an in-flight blend. */
  blendTimer: number | null;
};

/**
 * How long a scene blend lasts. Kept in sync with the longest `transition`
 * duration on `.weather-fx-root` in `ui/styles.ts`.
 */
const SCENE_TRANSITION_MS = 1300;

type HudCallbacks = {
  onToggleDrawer(): void;
  onOpenSettings(): void;
  onLockCurrentScene(): void;
  onResumeStory(): void;
  onApplyPreset(presetId: string): void;
  onSetDiurnalPhase(phase: SolarPhase): void;
  onStepTime(step: WeatherTimeStep): void;
  onApplyForecastDay(entry: ForecastEntry): void;
  onChangeLayerMode(mode: WeatherPrefs["layerMode"]): void;
  onChangeIntensity(intensity: number): void;
  onChangeExposure(exposure: WeatherExposure): void;
  onChangePhenomenon(phenomenon: WeatherPhenomenon): void;
  onChangeSoundVolume(channel: SoundVolumeChannel, volume: number): void;
  onTogglePause(): void;
  onToggleSound(): void;
};

function formatOptionLabel(raw: string): string {
  return raw
    .split("-")
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ""))
    .join(" ");
}

type HudVolumeControl = {
  slider: HTMLInputElement;
  valueLabel: HTMLSpanElement;
};

type HudElements = {
  widget: FloatWidgetHandle;
  root: HTMLDivElement;
  location: HTMLDivElement;
  date: HTMLDivElement;
  time: HTMLDivElement;
  wind: HTMLDivElement;
  icon: HTMLDivElement;
  temp: HTMLDivElement;
  summaryViewport: HTMLDivElement;
  summary: HTMLDivElement;
  summaryText: HTMLSpanElement;
  cleanupSummaryObserver: () => void;
  source?: HTMLSpanElement;
  phenomenonBadge: HTMLSpanElement;
  drawerToggle?: HTMLButtonElement;
  drawerToggleLabel?: HTMLSpanElement;
  drawerToggleIcon?: HTMLSpanElement;
  desktopForecast?: HTMLDivElement;
  desktopForecastTrack?: HTMLDivElement;
  launcherButton?: HTMLButtonElement;
  launcherIcon?: HTMLSpanElement;
  storyButton?: HTMLButtonElement;
  manualButton?: HTMLButtonElement;
  presetButtons: Map<string, HTMLButtonElement>;
  timeStepButtons: HTMLButtonElement[];
  layerSelect?: HTMLSelectElement;
  exposureSelect?: HTMLSelectElement;
  phenomenonSelect?: HTMLSelectElement;
  intensitySlider?: HTMLInputElement;
  intensityValue?: HTMLSpanElement;
  volumeControls: Partial<Record<SoundVolumeChannel, HudVolumeControl>>;
  pauseButton?: HTMLButtonElement;
  soundButton?: HTMLButtonElement;
  resumeButton?: HTMLButtonElement;
  forecastSection?: HTMLDivElement;
  forecastLabel?: HTMLSpanElement;
  forecastList?: HTMLDivElement;
  onApplyForecastDay: (entry: ForecastEntry) => void;
};

type HudTimePhase = "dawn" | "day" | "dusk" | "night";

function resolveHudTimePhase(state: WeatherState, liveDate: Date | null): HudTimePhase {
  const hour = liveDate?.getHours() ?? parseHourFromTimeString(state.time);
  return sharedResolveHudTimePhase(state.palette, hour);
}

function sendToBackend(ctx: SpindleFrontendContext, payload: FrontendToBackend): void {
  ctx.sendToBackend(payload);
}

function protectInteractive(element: HTMLElement): void {
  const stop = (event: Event) => event.stopPropagation();
  element.addEventListener("pointerdown", stop);
  element.addEventListener("mousedown", stop);
  element.addEventListener("touchstart", stop);
}

function createFxMarkup(kind: "back" | "front"): FxRoot {
  const root = document.createElement("div");
  root.className = "weather-fx-root";
  root.dataset.kind = kind;

  return { root, host: null, kind, sceneTokens: null, sceneKey: null, blendTimer: null };
}

function readChatIdFromSettingsUpdate(payload: unknown): string | null | undefined {
  if (!payload || typeof payload !== "object") return undefined;

  const key = "key" in payload ? (payload as { key?: unknown }).key : undefined;
  if (key !== "activeChatId") return undefined;

  const value = "value" in payload ? (payload as { value?: unknown }).value : undefined;
  if (typeof value !== "string" || !value.trim()) return null;
  return value;
}

function readChatIdFromChatSwitch(payload: unknown): string | null | undefined {
  if (!payload || typeof payload !== "object" || !("chatId" in payload)) return undefined;
  const value = (payload as { chatId?: unknown }).chatId;
  if (typeof value === "string" && value.trim()) return value;
  return value === null ? null : undefined;
}

function createHudWidget(
  ctx: SpindleFrontendContext,
  initialPosition: { x: number; y: number },
  expanded: boolean,
  mobile: boolean,
  keyboardState: SpindleUIKeyboardState,
  callbacks: HudCallbacks,
): HudElements {
  const effectiveExpanded = mobile ? expanded : false;
  const presentation = resolveHudPresentation(mobile, effectiveExpanded);
  const isDesktop = presentation.kind === "desktop";
  const widget = ctx.ui.createFloatWidget({
    width: presentation.width,
    height: presentation.height,
    initialPosition,
    snapToEdge: true,
    tooltip: presentation.kind === "mobile-launcher" ? "Open LumiWeather" : "LumiWeather HUD",
    chromeless: true,
    fullscreen: presentation.fullscreen,
  });

  const root = document.createElement("div");
  root.className = "weather-hud-widget";
  root.dataset.expanded = effectiveExpanded ? "true" : "false";
  root.dataset.mobile = mobile ? "true" : "false";
  root.dataset.presentation = presentation.kind;
  root.style.setProperty("--weather-keyboard-inset-bottom", `${keyboardState.insetBottom}px`);
  root.style.setProperty("--weather-visual-viewport-height", `${keyboardState.viewportHeight}px`);
  if (presentation.kind === "mobile-panel") {
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "LumiWeather controls");
  }
  if (effectiveExpanded) {
    root.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      callbacks.onToggleDrawer();
    });
  }

  let launcherButton: HTMLButtonElement | undefined;
  let launcherIcon: HTMLSpanElement | undefined;
  if (presentation.kind === "mobile-launcher") {
    launcherButton = document.createElement("button");
    launcherButton.type = "button";
    launcherButton.className = "weather-hud-launcher";
    launcherButton.setAttribute("aria-label", "Open LumiWeather");
    launcherButton.title = "Open LumiWeather";

    launcherIcon = document.createElement("span");
    launcherIcon.className = "weather-hud-launcher-icon";
    launcherIcon.setAttribute("aria-hidden", "true");
    launcherButton.appendChild(launcherIcon);

    let pointerId: number | null = null;
    let pointerStart = { x: 0, y: 0 };
    let moved = false;
    launcherButton.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      pointerId = event.pointerId;
      pointerStart = { x: event.clientX, y: event.clientY };
      moved = false;
    });
    launcherButton.addEventListener("pointermove", (event) => {
      if (event.pointerId !== pointerId) return;
      if (Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 8) moved = true;
    });
    launcherButton.addEventListener("pointercancel", () => {
      pointerId = null;
      moved = false;
    });
    launcherButton.addEventListener("click", (event) => {
      event.stopPropagation();
      pointerId = null;
      if (moved) {
        moved = false;
        return;
      }
      callbacks.onToggleDrawer();
    });
    root.appendChild(launcherButton);
  }

  const phenomenonBadge = document.createElement("span");
  phenomenonBadge.className = "weather-hud-phenomenon-badge";
  phenomenonBadge.hidden = true;

  let source: HTMLSpanElement | undefined;
  let drawerToggle: HTMLButtonElement | undefined;
  let drawerToggleLabel: HTMLSpanElement | undefined;
  let drawerToggleIcon: HTMLSpanElement | undefined;

  // Desktop HUD omits top-left title/source chrome and Controls/Settings buttons,
  // keeping a clean draggable card with an integrated BotW-style forecast bar.
  if (!isDesktop) {
    const header = document.createElement("div");
    header.className = "weather-hud-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "weather-hud-titlewrap";
    const eyebrow = document.createElement("div");
    eyebrow.className = "weather-hud-eyebrow";
    eyebrow.textContent = "LumiWeather";
    const badgeRow = document.createElement("div");
    badgeRow.className = "weather-hud-badges";
    source = document.createElement("span");
    source.className = "weather-hud-source";
    badgeRow.appendChild(source);
    badgeRow.appendChild(phenomenonBadge);
    titleWrap.appendChild(eyebrow);
    titleWrap.appendChild(badgeRow);

    const headerActions = document.createElement("div");
    headerActions.className = "weather-hud-actions";

    drawerToggle = document.createElement("button");
    drawerToggle.type = "button";
    drawerToggle.className = "weather-hud-control weather-hud-control-ghost";
    protectInteractive(drawerToggle);
    drawerToggleLabel = document.createElement("span");
    drawerToggleLabel.textContent = presentation.kind === "mobile-panel" ? "Close" : effectiveExpanded ? "Hide" : "Controls";
    drawerToggleIcon = document.createElement("span");
    drawerToggleIcon.className = "weather-hud-control-icon";
    drawerToggleIcon.innerHTML = presentation.kind === "mobile-panel" ? CLOSE_SVG : effectiveExpanded ? CHEVRON_UP_SVG : CHEVRON_DOWN_SVG;
    drawerToggle.appendChild(drawerToggleLabel);
    drawerToggle.appendChild(drawerToggleIcon);
    drawerToggle.setAttribute("aria-expanded", effectiveExpanded ? "true" : "false");
    drawerToggle.setAttribute(
      "aria-label",
      presentation.kind === "mobile-panel" ? "Close LumiWeather" : effectiveExpanded ? "Hide LumiWeather controls" : "Show LumiWeather controls",
    );
    drawerToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onToggleDrawer();
    });

    const settingsButton = document.createElement("button");
    settingsButton.className = "weather-hud-gear";
    settingsButton.type = "button";
    settingsButton.innerHTML = GEAR_SVG;
    settingsButton.title = "Open extension settings";
    settingsButton.setAttribute("aria-label", "Open extension settings");
    protectInteractive(settingsButton);
    settingsButton.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onOpenSettings();
    });

    headerActions.appendChild(drawerToggle);
    headerActions.appendChild(settingsButton);
    header.appendChild(titleWrap);
    header.appendChild(headerActions);
    root.appendChild(header);
  }

  const body = document.createElement("div");
  body.className = "weather-hud-body";

  const left = document.createElement("div");
  left.className = "weather-hud-primary";
  const location = document.createElement("div");
  location.className = "weather-hud-location";
  if (isDesktop) {
    const locationRow = document.createElement("div");
    locationRow.className = "weather-hud-location-row";
    locationRow.appendChild(location);
    locationRow.appendChild(phenomenonBadge);
    left.appendChild(locationRow);
  } else {
    left.appendChild(location);
  }
  const date = document.createElement("div");
  date.className = "weather-hud-date";
  const time = document.createElement("div");
  time.className = "weather-hud-time";
  const wind = document.createElement("div");
  wind.className = "weather-hud-wind";
  left.appendChild(date);
  left.appendChild(time);
  left.appendChild(wind);

  const right = document.createElement("div");
  right.className = "weather-hud-weather";
  const icon = document.createElement("div");
  icon.className = "weather-hud-icon";
  const temp = document.createElement("div");
  temp.className = "weather-hud-temp";
  const summaryViewport = document.createElement("div");
  summaryViewport.className = "weather-hud-summary-viewport";
  const summary = document.createElement("div");
  summary.className = "weather-hud-summary";
  const summaryText = document.createElement("span");
  summaryText.className = "weather-hud-summary-text";
  summary.appendChild(summaryText);
  summaryViewport.appendChild(summary);
  right.appendChild(icon);
  right.appendChild(temp);
  right.appendChild(summaryViewport);

  let summaryObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver === "function") {
    summaryObserver = new ResizeObserver(() => {
      measureSummaryOverflow(summaryViewport, summary, summaryText);
    });
    summaryObserver.observe(summaryViewport);
  }
  if (typeof document !== "undefined" && "fonts" in document && document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (summaryViewport.isConnected) {
        measureSummaryOverflow(summaryViewport, summary, summaryText);
      }
    });
  }
  const cleanupSummaryObserver = () => {
    summaryObserver?.disconnect();
    summaryObserver = null;
  };

  body.appendChild(left);
  body.appendChild(right);
  root.appendChild(body);

  let desktopForecast: HTMLDivElement | undefined;
  let desktopForecastTrack: HTMLDivElement | undefined;
  if (isDesktop) {
    desktopForecast = document.createElement("div");
    desktopForecast.className = "weather-hud-botw-forecast";
    desktopForecast.setAttribute("aria-label", "Weather forecast");
    desktopForecastTrack = document.createElement("div");
    desktopForecastTrack.className = "weather-hud-botw-track";
    desktopForecast.appendChild(desktopForecastTrack);
    root.appendChild(desktopForecast);
  }

  const presetButtons = new Map<string, HTMLButtonElement>();
  const timeStepButtons: HTMLButtonElement[] = [];
  const volumeControls: Partial<Record<SoundVolumeChannel, HudVolumeControl>> = {};
  let storyButton: HTMLButtonElement | undefined;
  let manualButton: HTMLButtonElement | undefined;
  let layerSelect: HTMLSelectElement | undefined;
  let exposureSelect: HTMLSelectElement | undefined;
  let phenomenonSelect: HTMLSelectElement | undefined;
  let intensitySlider: HTMLInputElement | undefined;
  let intensityValue: HTMLSpanElement | undefined;
  let pauseButton: HTMLButtonElement | undefined;
  let soundButton: HTMLButtonElement | undefined;
  let resumeButton: HTMLButtonElement | undefined;
  let forecastSection: HTMLDivElement | undefined;
  let forecastLabel: HTMLSpanElement | undefined;
  let forecastList: HTMLDivElement | undefined;

  if (effectiveExpanded) {
    const drawer = document.createElement("div");
    drawer.className = "weather-hud-drawer";

    const modeSection = document.createElement("div");
    modeSection.className = "weather-hud-drawer-section";
    const modeLabel = document.createElement("span");
    modeLabel.className = "weather-hud-section-label";
    modeLabel.textContent = "Mode";
    const modeRow = document.createElement("div");
    modeRow.className = "weather-hud-mode-row";

    storyButton = document.createElement("button");
    storyButton.type = "button";
    storyButton.className = "weather-hud-chip";
    storyButton.textContent = "Follow story";
    protectInteractive(storyButton);
    storyButton.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onResumeStory();
    });

    manualButton = document.createElement("button");
    manualButton.type = "button";
    manualButton.className = "weather-hud-chip";
    manualButton.textContent = "Lock scene";
    protectInteractive(manualButton);
    manualButton.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onLockCurrentScene();
    });

    modeRow.appendChild(storyButton);
    modeRow.appendChild(manualButton);
    modeSection.appendChild(modeLabel);
    modeSection.appendChild(modeRow);

    const presetsSection = document.createElement("div");
    presetsSection.className = "weather-hud-drawer-section";
    const presetsLabel = document.createElement("span");
    presetsLabel.className = "weather-hud-section-label";
    presetsLabel.textContent = "Scene & Time of Day";

    const diurnalRow = document.createElement("div");
    diurnalRow.className = "weather-hud-pill-row";
    for (const phase of ["dawn", "day", "dusk", "night"] as const) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "weather-hud-pill-btn";
      btn.textContent = phase.charAt(0).toUpperCase() + phase.slice(1);
      btn.title = `Switch scene time to ${phase}`;
      protectInteractive(btn);
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        callbacks.onSetDiurnalPhase(phase);
      });
      diurnalRow.appendChild(btn);
    }

    let hudPresetCategory: string = "festivals";
    const catRow = document.createElement("div");
    catRow.className = "weather-hud-pill-row";
    const catBtns = new Map<string, HTMLButtonElement>();
    const presetGrid = document.createElement("div");
    presetGrid.className = "weather-hud-preset-grid";
    const presetButtonMeta: Array<{ btn: HTMLButtonElement; category: string }> = [];

    const applyHudCat = (cat: string) => {
      hudPresetCategory = cat;
      for (const [id, b] of catBtns) {
        b.dataset.active = String(id === cat);
        b.setAttribute("aria-pressed", String(id === cat));
      }
      for (const entry of presetButtonMeta) {
        entry.btn.hidden = entry.category !== cat;
      }
    };

    const shortCatLabels: Record<string, string> = {
      festivals: "Festivals",
      weather: "Weather",
      interiors: "Cozy",
      fantasy: "Fantasy",
      scifi: "Sci-Fi",
    };
    for (const cat of WEATHER_PRESET_CATEGORIES) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "weather-hud-pill-btn";
      b.textContent = shortCatLabels[cat.id] ?? cat.label;
      b.title = cat.label;
      protectInteractive(b);
      b.addEventListener("click", (event) => {
        event.stopPropagation();
        applyHudCat(cat.id);
      });
      catBtns.set(cat.id, b);
      catRow.appendChild(b);
    }

    for (const preset of WEATHER_SCENE_PRESETS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "weather-hud-preset";
      button.textContent = preset.shortLabel;
      button.title = preset.description;
      protectInteractive(button);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        callbacks.onApplyPreset(preset.id);
      });
      presetButtons.set(preset.id, button);
      presetButtonMeta.push({ btn: button, category: preset.category });
      presetGrid.appendChild(button);
    }
    applyHudCat(hudPresetCategory);

    presetsSection.appendChild(presetsLabel);
    presetsSection.appendChild(diurnalRow);
    presetsSection.appendChild(catRow);
    presetsSection.appendChild(presetGrid);

    forecastSection = document.createElement("div");
    forecastSection.className = "weather-hud-drawer-section";
    forecastSection.hidden = true;
    forecastLabel = document.createElement("span");
    forecastLabel.className = "weather-hud-section-label";
    forecastLabel.textContent = "Outlook";
    forecastList = document.createElement("div");
    forecastList.className = "weather-hud-forecast";
    forecastSection.appendChild(forecastLabel);
    forecastSection.appendChild(forecastList);

    const controlsSection = document.createElement("div");
    controlsSection.className = "weather-hud-drawer-section";
    const controlsLabel = document.createElement("span");
    controlsLabel.className = "weather-hud-section-label";
    controlsLabel.textContent = "Scene mix";

    const controlGrid = document.createElement("div");
    controlGrid.className = "weather-hud-control-grid";

    const layerWrap = document.createElement("label");
    layerWrap.className = "weather-hud-field";
    const layerText = document.createElement("span");
    layerText.textContent = "Placement";
    layerSelect = document.createElement("select");
    layerSelect.className = "weather-hud-select";
    layerSelect.innerHTML = `
      <option value="back">Back</option>
      <option value="front">Front</option>
      <option value="both">Both</option>
    `;
    protectInteractive(layerSelect);
    layerSelect.addEventListener("change", (event) => {
      event.stopPropagation();
      callbacks.onChangeLayerMode(layerSelect!.value as WeatherPrefs["layerMode"]);
    });
    layerWrap.appendChild(layerText);
    layerWrap.appendChild(layerSelect);

    const intensityWrap = document.createElement("label");
    intensityWrap.className = "weather-hud-field";
    const intensityHeader = document.createElement("div");
    intensityHeader.className = "weather-hud-field-row";
    const intensityText = document.createElement("span");
    intensityText.textContent = "Density";
    intensityValue = document.createElement("span");
    intensityValue.className = "weather-hud-inline-value";
    intensityHeader.appendChild(intensityText);
    intensityHeader.appendChild(intensityValue);

    intensitySlider = document.createElement("input");
    intensitySlider.type = "range";
    intensitySlider.className = "weather-hud-range";
    intensitySlider.min = "0.25";
    intensitySlider.max = "1.50";
    intensitySlider.step = "0.05";
    protectInteractive(intensitySlider);
    intensitySlider.addEventListener("input", (event) => {
      event.stopPropagation();
      callbacks.onChangeIntensity(Number.parseFloat(intensitySlider!.value));
    });
    intensityWrap.appendChild(intensityHeader);
    intensityWrap.appendChild(intensitySlider);

    controlGrid.appendChild(layerWrap);
    controlGrid.appendChild(intensityWrap);

    const exposureWrap = document.createElement("label");
    exposureWrap.className = "weather-hud-field";
    const exposureText = document.createElement("span");
    exposureText.textContent = "Exposure";
    exposureSelect = document.createElement("select");
    exposureSelect.className = "weather-hud-select";
    exposureSelect.innerHTML = WEATHER_EXPOSURES.map(
      (entry) => `<option value="${entry}">${formatOptionLabel(entry)}</option>`,
    ).join("");
    protectInteractive(exposureSelect);
    exposureSelect.addEventListener("change", (event) => {
      event.stopPropagation();
      callbacks.onChangeExposure(exposureSelect!.value as WeatherExposure);
    });
    exposureWrap.appendChild(exposureText);
    exposureWrap.appendChild(exposureSelect);

    const phenomenonWrap = document.createElement("label");
    phenomenonWrap.className = "weather-hud-field";
    const phenomenonText = document.createElement("span");
    phenomenonText.textContent = "Phenomenon";
    phenomenonSelect = document.createElement("select");
    phenomenonSelect.className = "weather-hud-select";
    phenomenonSelect.innerHTML = WEATHER_PHENOMENA.map(
      (entry) => `<option value="${entry}">${formatOptionLabel(entry)}</option>`,
    ).join("");
    protectInteractive(phenomenonSelect);
    phenomenonSelect.addEventListener("change", (event) => {
      event.stopPropagation();
      callbacks.onChangePhenomenon(phenomenonSelect!.value as WeatherPhenomenon);
    });
    phenomenonWrap.appendChild(phenomenonText);
    phenomenonWrap.appendChild(phenomenonSelect);

    controlGrid.appendChild(exposureWrap);
    controlGrid.appendChild(phenomenonWrap);

    controlsSection.appendChild(controlsLabel);
    controlsSection.appendChild(controlGrid);

    const timeStepSection = document.createElement("div");
    timeStepSection.className = "weather-hud-drawer-section";
    const timeStepLabel = document.createElement("span");
    timeStepLabel.className = "weather-hud-section-label";
    timeStepLabel.textContent = "Advance story time";
    const timeStepRow = document.createElement("div");
    timeStepRow.className = "weather-hud-stepper-row";
    const steps: Array<{ step: WeatherTimeStep; label: string }> = [
      { step: "+15m", label: "+15m" },
      { step: "+1h", label: "+1h" },
      { step: "+6h", label: "+6h" },
      { step: "next-dawn", label: "Dawn" },
      { step: "next-day", label: "+1d" },
    ];
    for (const item of steps) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "weather-hud-stepper-btn";
      btn.textContent = item.label;
      btn.title = `Advance story clock (${item.label})`;
      protectInteractive(btn);
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        callbacks.onStepTime(item.step);
      });
      timeStepButtons.push(btn);
      timeStepRow.appendChild(btn);
    }
    timeStepSection.appendChild(timeStepLabel);
    timeStepSection.appendChild(timeStepRow);
    controlsSection.appendChild(timeStepSection);

    const soundSection = document.createElement("div");
    soundSection.className = "weather-hud-drawer-section";
    const soundLabel = document.createElement("span");
    soundLabel.className = "weather-hud-section-label";
    soundLabel.textContent = "Soundscape volume";

    const soundGrid = document.createElement("div");
    soundGrid.className = "weather-hud-volume-grid";

    const createHudVolumeSlider = (
      channel: SoundVolumeChannel,
      label: string,
      wide = false,
    ): HTMLLabelElement => {
      const wrap = document.createElement("label");
      wrap.className = wide ? "weather-hud-field weather-hud-field-wide" : "weather-hud-field";
      const headerRow = document.createElement("div");
      headerRow.className = "weather-hud-field-row";
      const text = document.createElement("span");
      text.textContent = label;
      const valueLabel = document.createElement("span");
      valueLabel.className = "weather-hud-inline-value";
      headerRow.appendChild(text);
      headerRow.appendChild(valueLabel);

      const slider = document.createElement("input");
      slider.type = "range";
      slider.className = "weather-hud-range";
      slider.min = "0.00";
      slider.max = "1.00";
      slider.step = "0.05";
      slider.setAttribute("aria-label", `${label} volume`);
      protectInteractive(slider);
      slider.addEventListener("input", (event) => {
        event.stopPropagation();
        callbacks.onChangeSoundVolume(channel, Number.parseFloat(slider.value));
      });

      wrap.appendChild(headerRow);
      wrap.appendChild(slider);
      volumeControls[channel] = { slider, valueLabel };
      return wrap;
    };

    soundGrid.appendChild(createHudVolumeSlider("soundVolume", "Master", true));
    soundGrid.appendChild(createHudVolumeSlider("rainVolume", "Rain"));
    soundGrid.appendChild(createHudVolumeSlider("windVolume", "Wind"));
    soundGrid.appendChild(createHudVolumeSlider("thunderVolume", "Thunder"));
    soundGrid.appendChild(createHudVolumeSlider("ambienceVolume", "Ambience"));

    soundSection.appendChild(soundLabel);
    soundSection.appendChild(soundGrid);

    const actionsSection = document.createElement("div");
    actionsSection.className = "weather-hud-drawer-section";
    const actionRow = document.createElement("div");
    actionRow.className = "weather-hud-action-row";

    pauseButton = document.createElement("button");
    pauseButton.type = "button";
    pauseButton.className = "weather-hud-control";
    protectInteractive(pauseButton);
    pauseButton.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onTogglePause();
    });

    soundButton = document.createElement("button");
    soundButton.type = "button";
    soundButton.className = "weather-hud-control";
    protectInteractive(soundButton);
    soundButton.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onToggleSound();
    });

    resumeButton = document.createElement("button");
    resumeButton.type = "button";
    resumeButton.className = "weather-hud-control weather-hud-control-ghost";
    resumeButton.textContent = "Resume story";
    protectInteractive(resumeButton);
    resumeButton.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onResumeStory();
    });

    actionRow.appendChild(pauseButton);
    actionRow.appendChild(soundButton);
    actionRow.appendChild(resumeButton);
    actionsSection.appendChild(actionRow);

    drawer.appendChild(modeSection);
    drawer.appendChild(presetsSection);
    drawer.appendChild(forecastSection);
    drawer.appendChild(controlsSection);
    drawer.appendChild(soundSection);
    drawer.appendChild(actionsSection);

    root.appendChild(drawer);
  }

  widget.root.appendChild(root);

  return {
    widget,
    root,
    location,
    date,
    time,
    wind,
    icon,
    temp,
    summaryViewport,
    summary,
    summaryText,
    cleanupSummaryObserver,
    source,
    phenomenonBadge,
    drawerToggle,
    drawerToggleLabel,
    drawerToggleIcon,
    desktopForecast,
    desktopForecastTrack,
    launcherButton,
    launcherIcon,
    storyButton,
    manualButton,
    presetButtons,
    timeStepButtons,
    layerSelect,
    exposureSelect,
    phenomenonSelect,
    intensitySlider,
    intensityValue,
    volumeControls,
    pauseButton,
    soundButton,
    resumeButton,
    forecastSection,
    forecastLabel,
    forecastList,
    onApplyForecastDay: callbacks.onApplyForecastDay,
  };
}

function formatCompactForecastTemp(value: string, unit: TemperatureUnit): string {
  const formatted = formatTemperatureForUnit(value, unit);
  return formatted.replace(/[FC]$/i, "\u00b0");
}

/**
 * Breath of the Wild-inspired horizontal weather forecast strip for the desktop HUD:
 * highlights the current weather slot (`NOW`) on the left with a glowing reticle and
 * diamond pointer, followed by directional chevrons stepping across upcoming days.
 */
function renderDesktopForecastTimeline(
  track: HTMLDivElement,
  displayState: WeatherState,
  hasState: boolean,
  phase: HudTimePhase,
  entries: ForecastEntry[],
  unit: TemperatureUnit,
  onSelectEntry?: (entry: ForecastEntry) => void,
): void {
  track.replaceChildren();

  const nowSlot = document.createElement("div");
  nowSlot.className = "weather-hud-botw-slot weather-hud-botw-slot-now";
  nowSlot.dataset.condition = displayState.condition;
  const nowTemp = hasState ? formatTemperatureForUnit(displayState.temperature, unit) : "";
  nowSlot.title = hasState
    ? ["Now", displayState.condition, nowTemp, displayState.summary].filter(Boolean).join(" · ")
    : "Waiting for weather state";

  const marker = document.createElement("span");
  marker.className = "weather-hud-botw-marker";
  marker.setAttribute("aria-hidden", "true");

  const nowIcon = document.createElement("span");
  nowIcon.className = "weather-hud-botw-icon";
  nowIcon.innerHTML = conditionIcon(displayState.condition, phase);
  nowIcon.setAttribute("aria-hidden", "true");

  const nowLabel = document.createElement("span");
  nowLabel.className = "weather-hud-botw-label";
  nowLabel.textContent = "Now";

  nowSlot.appendChild(marker);
  nowSlot.appendChild(nowIcon);
  nowSlot.appendChild(nowLabel);
  track.appendChild(nowSlot);

  const visibleEntries = entries.slice(0, 4);
  if (visibleEntries.length === 0) {
    const chevron = document.createElement("span");
    chevron.className = "weather-hud-botw-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = "\u203a";
    track.appendChild(chevron);

    const empty = document.createElement("div");
    empty.className = "weather-hud-botw-empty";
    empty.innerHTML = `<span class="weather-hud-botw-empty-rail" aria-hidden="true"></span><span class="weather-hud-botw-empty-text">No outlook yet</span>`;
    track.appendChild(empty);
    return;
  }

  visibleEntries.forEach((entry, index) => {
    const chevron = document.createElement("span");
    chevron.className = "weather-hud-botw-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = "\u203a";
    track.appendChild(chevron);

    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "weather-hud-botw-slot weather-hud-botw-slot-btn";
    slot.dataset.condition = entry.condition;
    slot.dataset.forecastDate = entry.date;
    slot.dataset.step = String(index + 1);

    const formattedTemp = entry.temperature ? formatTemperatureForUnit(entry.temperature, unit) : "";
    slot.title = [entry.date, entry.condition, formattedTemp, entry.summary, "Click to jump to this day"].filter(Boolean).join(" · ");
    protectInteractive(slot);
    if (onSelectEntry) {
      slot.addEventListener("click", (event) => {
        event.stopPropagation();
        onSelectEntry(entry);
      });
    }

    const slotIcon = document.createElement("span");
    slotIcon.className = "weather-hud-botw-icon";
    slotIcon.innerHTML = conditionIcon(entry.condition);
    slotIcon.setAttribute("aria-hidden", "true");

    const meta = document.createElement("span");
    meta.className = "weather-hud-botw-meta";

    const day = document.createElement("span");
    day.className = "weather-hud-botw-label";
    day.textContent = formatForecastDayLabel(entry.date);
    meta.appendChild(day);

    if (entry.temperature) {
      const temp = document.createElement("span");
      temp.className = "weather-hud-botw-temp";
      temp.textContent = formatCompactForecastTemp(entry.temperature, unit);
      meta.appendChild(temp);
    }

    slot.appendChild(slotIcon);
    slot.appendChild(meta);
    track.appendChild(slot);
  });
}

/**
 * Compact multi-day strip inside the HUD drawer. Rebuilt only when the
 * projection itself changes, since `syncHudState` runs on a one-second clock.
 */
function renderForecastStrip(
  list: HTMLDivElement,
  entries: ForecastEntry[],
  unit: TemperatureUnit,
  onSelectEntry?: (entry: ForecastEntry) => void,
): void {
  list.replaceChildren();
  for (const entry of entries) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "weather-hud-forecast-row weather-hud-forecast-row-btn";
    row.dataset.forecastDate = entry.date;
    protectInteractive(row);
    if (onSelectEntry) {
      row.addEventListener("click", (event) => {
        event.stopPropagation();
        onSelectEntry(entry);
      });
    }

    const day = document.createElement("span");
    day.className = "weather-hud-forecast-day";
    day.textContent = formatForecastDayLabel(entry.date);
    day.title = entry.date;

    const icon = document.createElement("span");
    icon.className = "weather-hud-forecast-icon";
    icon.innerHTML = conditionIcon(entry.condition);
    icon.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.className = "weather-hud-forecast-copy";
    text.textContent = entry.temperature
      ? `${entry.condition} · ${formatTemperatureForUnit(entry.temperature, unit)}`
      : entry.condition;
    if (entry.summary) {
      const summary = document.createElement("span");
      summary.className = "weather-hud-forecast-summary";
      summary.textContent = entry.summary;
      text.appendChild(summary);
    }
    text.title = [entry.date, entry.condition, entry.temperature, entry.summary].filter(Boolean).join(" · ");

    row.appendChild(day);
    row.appendChild(icon);
    row.appendChild(text);
    list.appendChild(row);
  }
}

/** `Fri` for the next day, falling back to the raw date when it cannot be parsed. */
function formatForecastDayLabel(dateValue: string): string {
  const timestamp = parseStoryDateTime(dateValue, "12:00");
  if (timestamp === null) return dateValue;
  return new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" }).format(timestamp);
}

/**
 * `auto` keeps the historical behavior: story time normally, live wall-clock time
 * only while a manual lock is active. `live` and `story` force one source.
 */
function resolveClockDate(state: WeatherState, clockMode: WeatherClockMode): Date | null {
  if (clockMode === "story") return null;
  if (clockMode === "live") return new Date();
  return state.source === "manual" ? new Date() : null;
}

/**
 * `Intl.DateTimeFormat` construction is comparatively expensive and this runs on
 * a one-second tick, so instances are cached per locale rather than rebuilt.
 */
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const timeFormatters = new Map<string, Intl.DateTimeFormat>();

function getDateFormatter(locale: string): Intl.DateTimeFormat {
  const existing = dateFormatters.get(locale);
  if (existing) return existing;
  const formatter = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  dateFormatters.set(locale, formatter);
  return formatter;
}

function getTimeFormatter(locale: string): Intl.DateTimeFormat {
  const existing = timeFormatters.get(locale);
  if (existing) return existing;
  const formatter = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  timeFormatters.set(locale, formatter);
  return formatter;
}

function measureSummaryOverflow(
  viewport: HTMLDivElement,
  summary: HTMLDivElement,
  textSpan: HTMLSpanElement,
): boolean {
  const viewportW = viewport.clientWidth;
  if (viewportW <= 0) {
    viewport.dataset.overflowMeasured = "false";
    return false;
  }
  // `textSpan` is an inline span (or flex child during ticker), so its bounding box
  // always reflects the unwrapped width of a single copy of the summary text without
  // having to reset `data-overflow` or restart the animation.
  const textW = Math.max(textSpan.getBoundingClientRect().width, textSpan.scrollWidth);
  const overflows = textW > viewportW + 1;
  viewport.dataset.overflow = overflows ? "true" : "false";
  viewport.dataset.overflowMeasured = "true";
  if (overflows) {
    const durationSeconds = clamp((textW + 28) / 26, 8, 22);
    summary.style.setProperty("--weather-hud-summary-duration", `${durationSeconds.toFixed(1)}s`);
  }
  return true;
}

function syncHudClock(
  hud: HudElements,
  displayState: WeatherState,
  hasState: boolean,
  liveDate: Date | null,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
  firstStoryDate?: string | null,
): void {
  const locale = document.documentElement.lang || navigator.language || "en-US";
  const storyDateText = hasState ? formatWorldDate(displayState.date, worldConfig, firstStoryDate) : "No tag yet";
  const nextDate = liveDate ? getDateFormatter(locale).format(liveDate) : storyDateText;
  const nextTime = liveDate ? getTimeFormatter(locale).format(liveDate) : hasState ? displayState.time : "\u2014";

  // The one-second tick only needs to touch these two nodes when a displayed
  // minute actually rolls over, so the cache is keyed on the rendered text.
  if (hud.root.dataset.clockDate !== nextDate) {
    hud.root.dataset.clockDate = nextDate;
    hud.date.textContent = nextDate;
    hud.date.title = hasState && storyDateText !== displayState.date ? `${storyDateText} (${displayState.date})` : nextDate;
  }
  if (hud.root.dataset.clockTime !== nextTime) {
    hud.root.dataset.clockTime = nextTime;
    hud.time.textContent = nextTime;
  }
  hud.root.dataset.clockSource = liveDate ? "live" : "story";
}

function syncHudState(
  hud: HudElements,
  prefs: WeatherPrefs,
  state: WeatherState | null,
  expanded: boolean,
  hasActiveChat: boolean,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
  almanac?: WeatherAlmanac,
): void {
  const displayState = state ?? makeDefaultWeatherState();
  const liveDate = resolveClockDate(displayState, prefs.clockMode);
  const phase = resolveHudTimePhase(displayState, liveDate);
  const sceneIntensity = clamp(displayState.intensity * prefs.intensity, 0.25, 1.5);
  hud.root.dataset.expanded = expanded ? "true" : "false";
  hud.root.dataset.empty = state ? "false" : "true";
  hud.root.dataset.source = state?.source ?? "empty";
  hud.root.dataset.condition = displayState.condition;
  hud.root.dataset.palette = displayState.palette;
  hud.root.dataset.timePhase = phase;
  hud.root.dataset.layer = prefs.layerMode;
  hud.root.dataset.paused = prefs.pauseEffects ? "true" : "false";
  hud.root.dataset.effects = prefs.effectsEnabled ? "true" : "false";
  hud.root.style.setProperty("--weather-hud-scene-intensity", sceneIntensity.toFixed(2));

  // Solar altitude is published for stylesheet use: -90 is solar midnight and
  // +90 is solar noon, so gradient stops can key off real light rather than the
  // coarse phase label alone. An unparseable story date leaves it at 0.
  const solar = resolveSolarArc(displayState.date, displayState.time, worldConfig.latitude);
  const lunar = resolveLunarPhase(displayState.date, displayState.time, worldConfig.lunarCycleDays);
  const exposure = displayState.exposure ?? "outdoor";
  const phenomenon = displayState.phenomenon ?? "none";
  hud.root.style.setProperty("--weather-sun-altitude", solar.sunAltitude.toFixed(1));
  hud.root.dataset.season = state ? displayState.season : "unknown";
  hud.root.dataset.exposure = exposure;
  hud.root.dataset.phenomenon = phenomenon;
  hud.root.dataset.biome = displayState.biome ?? "auto";
  hud.root.dataset.lunarPhase = lunar.phase;

  const hasPhenomenon = Boolean(state && phenomenon !== "none");
  hud.phenomenonBadge.hidden = !hasPhenomenon;
  if (hasPhenomenon) {
    hud.phenomenonBadge.textContent = formatOptionLabel(phenomenon);
    hud.phenomenonBadge.dataset.phenomenon = phenomenon;
  } else {
    hud.phenomenonBadge.textContent = "";
    delete hud.phenomenonBadge.dataset.phenomenon;
  }

  const iconKey = `${displayState.condition}:${phase}`;
  const iconMarkup = conditionIcon(displayState.condition, phase);
  if (hud.icon.dataset.iconKey !== iconKey) {
    hud.icon.dataset.iconKey = iconKey;
    hud.icon.innerHTML = iconMarkup;
  }
  const iconLabel = conditionIconLabel(displayState.condition, phase);
  hud.icon.setAttribute("role", "img");
  hud.icon.setAttribute("aria-label", iconLabel);
  hud.icon.title = iconLabel;
  hud.temp.textContent = state ? formatTemperatureForUnit(displayState.temperature, prefs.temperatureUnit) : "—";
  const isSidecar = (prefs.trackingMode ?? "sidecar") === "sidecar";
  const summaryText = state
    ? displayState.summary
    : isSidecar
      ? "Waiting for story scene"
      : "Waiting for the first weather tag";
  const summaryChanged = hud.summary.dataset.tickerText !== summaryText;
  if (summaryChanged) {
    hud.summaryText.textContent = summaryText;
    hud.summary.title = summaryText;
    hud.summary.dataset.tickerText = summaryText;
    hud.summaryViewport.dataset.overflowMeasured = "false";
  }
  if (summaryChanged || hud.summaryViewport.dataset.overflowMeasured !== "true") {
    const measured = measureSummaryOverflow(hud.summaryViewport, hud.summary, hud.summaryText);
    if (!measured && typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        if (!hud.summaryViewport.isConnected) return;
        measureSummaryOverflow(hud.summaryViewport, hud.summary, hud.summaryText);
      });
    }
  }
  const windBase = `Wind ${displayState.wind}${displayState.windDirection === "none" ? "" : ` from ${displayState.windDirection}`}`;
  const windExtras: string[] = [];
  if (exposure !== "outdoor") windExtras.push(exposure);
  if (phenomenon !== "none") windExtras.push(phenomenon);
  hud.wind.textContent = state
    ? [windBase, ...windExtras].join(" · ")
    : isSidecar
      ? "Sidecar syncs after next reply"
      : "Add {{weather_tracker}} to the prompt";
  hud.location.textContent = state ? displayState.location : "Waiting for LumiWeather";
  hud.location.title = hud.location.textContent;
  hud.wind.title = state
    ? `${hud.wind.textContent} · ${lunar.label} (${Math.round(lunar.illumination * 100)}% moon) · Sunrise ${formatSolarHour(solar.sunriseHour, solar.polar)} / Sunset ${formatSolarHour(solar.sunsetHour, solar.polar)}`
    : hud.wind.textContent;
  // A missing interceptor permission used to be visible only inside the settings
  // panel; surface it on the mobile HUD badge when present.
  const permissionLimited = hud.root.dataset.permission === "limited";
  if (hud.source) {
    hud.source.textContent = hud.root.dataset.error === "true"
      ? "Update failed"
      : permissionLimited
      ? "Permission needed"
      : state
        ? displayState.source === "manual" ? "Scene lock" : "Story sync"
        : "Waiting";
  }
  const mobilePanel = hud.root.dataset.presentation === "mobile-panel";
  if (hud.drawerToggle && hud.drawerToggleLabel && hud.drawerToggleIcon) {
    hud.drawerToggleLabel.textContent = mobilePanel ? "Close" : expanded ? "Hide" : "Controls";
    const toggleIconKey = mobilePanel ? "close" : expanded ? "up" : "down";
    if (hud.drawerToggleIcon.dataset.toggleIconKey !== toggleIconKey) {
      hud.drawerToggleIcon.dataset.toggleIconKey = toggleIconKey;
      hud.drawerToggleIcon.innerHTML = mobilePanel ? CLOSE_SVG : expanded ? CHEVRON_UP_SVG : CHEVRON_DOWN_SVG;
    }
    hud.drawerToggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    hud.drawerToggle.setAttribute(
      "aria-label",
      mobilePanel ? "Close LumiWeather" : expanded ? "Hide LumiWeather controls" : "Show LumiWeather controls",
    );
  }

  if (hud.launcherButton && hud.launcherIcon) {
    if (hud.launcherIcon.dataset.iconKey !== iconKey) {
      hud.launcherIcon.dataset.iconKey = iconKey;
      hud.launcherIcon.innerHTML = iconMarkup;
    }
    const launcherLabel = state
      ? `Open LumiWeather: ${displayState.location}, ${displayState.condition}, ${formatTemperatureForUnit(displayState.temperature, prefs.temperatureUnit)}`
      : "Open LumiWeather: waiting for a weather update";
    hud.launcherButton.setAttribute("aria-label", launcherLabel);
    hud.launcherButton.title = launcherLabel;
  }

  syncHudClock(hud, displayState, state !== null, liveDate, worldConfig, almanac?.firstDate);

  if (hud.storyButton && hud.manualButton) {
    hud.storyButton.classList.toggle("weather-hud-chip-active", state?.source === "story");
    hud.manualButton.classList.toggle("weather-hud-chip-active", state?.source === "manual");
    hud.storyButton.setAttribute("aria-pressed", String(state?.source === "story"));
    hud.manualButton.setAttribute("aria-pressed", String(state?.source === "manual"));
    hud.storyButton.disabled = !state || state.source === "story";
    hud.manualButton.disabled = !state;
  }

  const activePresetId = matchWeatherScenePreset(state);
  for (const [presetId, button] of hud.presetButtons) {
    button.classList.toggle("weather-hud-preset-active", presetId === activePresetId);
    button.setAttribute("aria-pressed", String(presetId === activePresetId));
    button.disabled = !hasActiveChat;
  }

  for (const stepBtn of hud.timeStepButtons) {
    stepBtn.disabled = !hasActiveChat;
  }

  if (hud.layerSelect) {
    hud.layerSelect.value = prefs.layerMode;
  }

  if (hud.exposureSelect) {
    hud.exposureSelect.value = exposure;
    hud.exposureSelect.disabled = !hasActiveChat;
  }

  if (hud.phenomenonSelect) {
    hud.phenomenonSelect.value = phenomenon;
    hud.phenomenonSelect.disabled = !hasActiveChat;
  }

  if (hud.intensitySlider && hud.intensityValue) {
    hud.intensitySlider.value = prefs.intensity.toFixed(2);
    hud.intensityValue.textContent = `${Math.round(prefs.intensity * 100)}%`;
  }

  const volumeChannelValues: Record<SoundVolumeChannel, number> = {
    soundVolume: prefs.soundVolume ?? 0.45,
    rainVolume: prefs.rainVolume ?? 1,
    windVolume: prefs.windVolume ?? 1,
    thunderVolume: prefs.thunderVolume ?? 1,
    ambienceVolume: prefs.ambienceVolume ?? 1,
  };
  for (const [channel, val] of Object.entries(volumeChannelValues) as Array<[SoundVolumeChannel, number]>) {
    const control = hud.volumeControls[channel];
    if (!control) continue;
    const clamped = clamp(val, 0, 1);
    control.slider.value = clamped.toFixed(2);
    control.valueLabel.textContent = `${Math.round(clamped * 100)}%`;
    control.slider.setAttribute("aria-valuetext", control.valueLabel.textContent);
  }

  if (hud.pauseButton) {
    hud.pauseButton.textContent = prefs.pauseEffects ? "Resume motion" : "Pause motion";
    hud.pauseButton.classList.toggle("weather-hud-control-active", prefs.pauseEffects);
    hud.pauseButton.setAttribute("aria-pressed", String(prefs.pauseEffects));
  }

  if (hud.soundButton) {
    const soundEnabled = Boolean(prefs.soundEnabled);
    hud.soundButton.textContent = soundEnabled ? "Soundscape on" : "Soundscape off";
    hud.soundButton.classList.toggle("weather-hud-control-active", soundEnabled);
    hud.soundButton.setAttribute("aria-pressed", String(soundEnabled));
  }

  if (hud.resumeButton) {
    hud.resumeButton.disabled = !state || state.source === "story";
  }

  // Desktop BotW-inspired forecast bar: always visible on the desktop HUD when
  // `showForecast` is enabled, rebuilt only when current/projected entries change.
  if (hud.desktopForecast && hud.desktopForecastTrack) {
    const showDesktopForecast = prefs.showForecast;
    hud.desktopForecast.hidden = !showDesktopForecast;
    hud.root.dataset.hasForecastBar = showDesktopForecast ? "true" : "false";
    if (showDesktopForecast) {
      const entries = state ? state.forecast : [];
      const desktopForecastKey = `${state !== null}|${displayState.condition}|${phase}|${displayState.temperature}|${displayState.summary}|${prefs.temperatureUnit}|${entries
        .slice(0, 4)
        .map((entry) => `${entry.date}:${entry.condition}:${entry.temperature}:${entry.summary}`)
        .join("|")}`;
      if (hud.desktopForecastTrack.dataset.forecastKey !== desktopForecastKey) {
        hud.desktopForecastTrack.dataset.forecastKey = desktopForecastKey;
        renderDesktopForecastTimeline(
          hud.desktopForecastTrack,
          displayState,
          state !== null,
          phase,
          entries,
          prefs.temperatureUnit,
          hud.onApplyForecastDay,
        );
      }
    }
  }

  // The outlook strip is expensive to rebuild, so it is keyed on the projection
  // itself and the unit preference rather than on the one-second clock.
  if (hud.forecastSection && hud.forecastList) {
    const entries = prefs.showForecast && state ? state.forecast : [];
    const show = entries.length > 0 && expanded;
    hud.forecastSection.hidden = !show;
    if (show) {
      const forecastKey = `${prefs.temperatureUnit}|${entries
        .map((entry) => `${entry.date}:${entry.condition}:${entry.temperature}:${entry.summary}`)
        .join("|")}`;
      if (hud.forecastList.dataset.forecastKey !== forecastKey) {
        hud.forecastList.dataset.forecastKey = forecastKey;
        renderForecastStrip(hud.forecastList, entries, prefs.temperatureUnit, hud.onApplyForecastDay);
      }
    } else if (hud.forecastList.dataset.forecastKey) {
      hud.forecastList.dataset.forecastKey = "";
      hud.forecastList.replaceChildren();
    }
  }
}

function setFxVisibility(root: FxRoot, visible: boolean): void {
  root.root.classList.toggle("weather-hidden", !visible);
  root.root.classList.toggle("weather-visible", visible);
}

function sceneKeyFor(state: WeatherState, effectiveIntensity: number, prefs: WeatherPrefs): string {
  return [
    state.condition,
    state.palette,
    state.exposure ?? "outdoor",
    state.phenomenon ?? "none",
    Math.round(effectiveIntensity * 1000),
    Math.round(state.intensity * 1000),
    prefs.layerMode,
  ].join(":");
}

/** Tracks transition completion timing while `AtmosphereEngine` interpolates uniforms on GPU. */
function applySceneBlend(root: FxRoot, _to: ResolvedSceneTokens, onComplete: () => void): void {
  if (root.blendTimer !== null) window.clearTimeout(root.blendTimer);
  root.blendTimer = window.setTimeout(() => {
    root.blendTimer = null;
    onComplete();
  }, SCENE_TRANSITION_MS);
}

function clearSceneBlend(root: FxRoot): void {
  if (root.blendTimer !== null) {
    window.clearTimeout(root.blendTimer);
    root.blendTimer = null;
  }
}

function applySceneState(
  root: FxRoot,
  state: WeatherState,
  prefs: WeatherPrefs,
  reducedMotion: boolean,
  visible: boolean,
  onBlendComplete: () => void,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
): void {
  const effectiveIntensity = clamp(state.intensity * prefs.intensity, 0, 1.5);
  const tokens = resolveSceneTokens(state, effectiveIntensity);
  const rainProfile = resolveRainProfile(effectiveIntensity, state.condition);
  const isFront = root.kind === "front";
  const isBoth = prefs.layerMode === "both";
  const rainLayerOpacity = tokens.rainOpacity * rainProfile.opacityScale * (isFront ? 0.82 : 0.72);
  const paused = prefs.pauseEffects || document.visibilityState === "hidden";

  root.root.dataset.condition = state.condition;
  root.root.dataset.palette = state.palette;
  root.root.dataset.exposure = state.exposure ?? "outdoor";
  root.root.dataset.phenomenon = state.phenomenon ?? "none";
  root.root.classList.toggle("weather-reduced-motion", reducedMotion);
  root.root.classList.toggle("weather-paused", paused);
  root.root.classList.toggle("weather-rain-active", state.condition === "rain" || state.condition === "storm");
  root.root.classList.toggle("weather-snow-active", state.condition === "snow");
  root.root.classList.toggle("weather-night-active", tokens.starOpacity > 0 || tokens.moonlightOpacity > 0);
  root.root.classList.toggle("weather-aurora-active", tokens.auroraOpacity > 0);
  root.root.classList.toggle("weather-windowpane-active", tokens.windowDropletOpacity > 0);
  root.root.classList.toggle("weather-phenomenon-active", tokens.phenomenonOpacity > 0);

  // In `both` mode the front layer skips sky/glow/beam/deep-fog so `back` owns the
  // atmosphere behind chat; in `front`-only mode `front` retains scaled atmosphere.
  const resolvedTokens: ResolvedSceneTokens = {
    ...tokens,
    glowOpacity: isFront ? (isBoth ? 0 : tokens.glowOpacity * 0.6) : tokens.glowOpacity,
    beamOpacity: isFront ? (isBoth ? 0 : tokens.beamOpacity * 0.55) : tokens.beamOpacity,
    fogOpacity: isFront ? (isBoth ? 0 : tokens.fogOpacity * 0.72) : tokens.fogOpacity,
    rainOpacity: rainLayerOpacity,
    snowOpacity: tokens.snowOpacity * (isFront ? 0.96 : 0.82),
    starOpacity: tokens.starOpacity * (isFront ? (isBoth ? 0.4 : 0.78) : 1),
    moonlightOpacity: tokens.moonlightOpacity * (isFront ? (isBoth ? 0.22 : 0.65) : 1),
    auroraOpacity: tokens.auroraOpacity * (isFront ? (isBoth ? 0.25 : 0.75) : 1),
    // In `both` mode, `front` owns glass/windowpane droplets so `back` does not draw duplicate droplets behind chat.
    windowDropletOpacity: tokens.windowDropletOpacity * (isFront ? 1 : (isBoth ? 0 : 0.9)),
    phenomenonOpacity: tokens.phenomenonOpacity * (isFront ? 0.95 : 0.85),
  };

  const nextKey = sceneKeyFor(state, effectiveIntensity, prefs);
  const canBlend =
    prefs.effectsEnabled &&
    (prefs.layerMode === "both" || prefs.layerMode === root.kind) &&
    prefs.transitionsEnabled &&
    !reducedMotion &&
    !paused &&
    root.sceneTokens !== null &&
    visible;

  if (canBlend && root.sceneKey !== nextKey) {
    applySceneBlend(root, resolvedTokens, onBlendComplete);
  } else if (!canBlend || root.blendTimer === null) {
    clearSceneBlend(root);
  }

  root.sceneTokens = resolvedTokens;
  root.sceneKey = nextKey;

  updateAtmosphereEngine(root.root, root.kind, {
    state,
    tokens: resolvedTokens,
    prefs,
    kind: root.kind,
    visible,
    reducedMotion,
    paused,
    worldConfig,
  });
}

export function setup(ctx: SpindleFrontendContext) {
  ctx.deferReady?.();
  const cleanups: Array<() => void> = [];
  const removeStyle = ctx.dom.addStyle(WEATHER_HUD_CSS);
  cleanups.push(removeStyle);

  let currentPrefs: WeatherPrefs = DEFAULT_PREFS;
  let currentState: WeatherState | null = null;
  let currentWorldConfig: WeatherWorldConfig = {
    ...DEFAULT_WORLD_CONFIG,
    fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths],
  };
  let currentLocationMemory: LocationClimateMemoryEntry[] = [];
  let currentAlmanac: WeatherAlmanac = {
    entries: [],
    daysElapsed: 0,
    firstDate: null,
    locationsVisited: [],
  };
  let currentCustomTrack: CustomAmbientTrackConfig | null = null;
  let currentCustomTracks: (CustomAmbientTrackConfig | null)[] = [null, null, null];
  const loadedCustomTrackSlots = new Set<string>();
  let lastChimeChatId: string | null = null;
  let lastChimeHour: number | null = null;
  let lastSoundProfile: SoundscapeProfile | null = null;
  // The route can contain a character UUID, so only Lumiverse's active-chat state
  // and CHAT_SWITCHED events are authoritative for chat-scoped weather storage.
  let activeChatId: string | null = null;
  let activeChatRequestId = 0;
  let hudExpanded = false;
  let permissionWarning: string | null = null;
  let grantedPermissions: string[] | null = null;
  let backendWarning: string | null = null;
  let connectionProfiles: ConnectionProfileSummary[] = [];
  let connectionOrganization: SpindleConnectionOrganizationSnapshot | null = null;
  let lastInputActionSubtitle: string | undefined;
  let extractionStatus: "idle" | "running" | "error" = "idle";
  let extractionDetail: string | undefined;
  let migrationStatus: "idle" | "running" | "done" | "error" = "idle";
  let migrationDetail: string | undefined;

  const isEfficiencyMode = () => document.documentElement?.dataset?.renderingMode === "efficiency";
  let efficiencyModeActive = isEfficiencyMode();

  const refreshPermissionWarning = () => {
    if (!grantedPermissions) {
      permissionWarning = null;
      return;
    }
    const missing: string[] = [];
    if (!grantedPermissions.includes("interceptor")) missing.push("Interceptor");
    if ((currentPrefs.trackingMode ?? "sidecar") === "sidecar" && !grantedPermissions.includes("generation")) {
      missing.push("Generation");
    }
    permissionWarning =
      missing.length > 0
        ? `Enable ${missing.join(" & ")} permission${missing.length > 1 ? "s" : ""} for automatic weather tracking and prompt injection.`
        : null;
  };
  let keyboardState = ctx.ui.events.getKeyboardState();
  const coarsePointerMedia = window.matchMedia("(pointer: coarse)");
  let mobileHudLayout = isMobileHudLayout(keyboardState.viewportWidth, coarsePointerMedia.matches);

  const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
  const getReducedMotion = () =>
    efficiencyModeActive ||
    currentPrefs.reducedMotion === "always" ||
    (currentPrefs.reducedMotion === "system" && motionMedia.matches);

  const sendManualState = (state: Partial<WeatherState>) => {
    sendToBackend(ctx, { type: "set_manual_state", chatId: activeChatId, state });
  };

  const resumeStorySync = () => {
    sendToBackend(ctx, { type: "clear_manual_override", chatId: activeChatId });
  };

  const applyPreset = (presetId: string) => {
    const nextState = buildPresetWeatherState(presetId, currentState);
    if (!nextState) return;
    sendManualState(nextState);
  };

  const lockCurrentScene = () => {
    const state = currentState ?? makeDefaultWeatherState();
    sendManualState({
      ...state,
      source: "manual",
    });
  };

  const drawerTab =
    typeof ctx.ui.registerDrawerTab === "function"
      ? ctx.ui.registerDrawerTab({
          id: "lumiweather-studio",
          title: "LumiWeather",
          shortName: "Weather",
          headerTitle: "LumiWeather",
          description: "Configure weather effects, procedural soundscape, AI scene tracking, and manual overrides.",
          keywords: ["weather", "soundscape", "forecast", "time", "atmosphere", "sidecar", "audio"],
          iconSvg: WEATHER_DRAWER_ICON_SVG,
          guide: LUMIWEATHER_GUIDE,
        })
      : null;

  let inputBarAction: SpindleInputBarActionHandle | null = null;
  if (drawerTab && typeof ctx.ui.registerInputBarAction === "function") {
    try {
      inputBarAction = ctx.ui.registerInputBarAction({
        id: "lumiweather-studio",
        label: "LumiWeather",
        subtitle: "Weather, time & soundscape",
        iconSvg: WEATHER_DRAWER_ICON_SVG,
      });
      cleanups.push(inputBarAction.onClick(() => drawerTab.activate()));
      cleanups.push(() => inputBarAction?.destroy());
    } catch {
      inputBarAction = null;
    }
  }

  const settingsUI = createSettingsUI(
    (payload) => {
      const message = payload as FrontendToBackend;
      if (
        message.type === "set_manual_state" ||
        message.type === "update_story_state" ||
        message.type === "clear_manual_override" ||
        message.type === "extract_now" ||
        message.type === "migrate_chat_tags" ||
        message.type === "save_world_config" ||
        message.type === "step_time" ||
        message.type === "apply_forecast_day" ||
        message.type === "request_almanac" ||
        message.type === "clear_location_memory" ||
        message.type === "upload_custom_track" ||
        message.type === "update_custom_track" ||
        message.type === "clear_custom_track" ||
        message.type === "load_custom_track"
      ) {
        sendToBackend(ctx, { ...message, chatId: activeChatId });
        return;
      }
      sendToBackend(ctx, message);
    },
    {
      components: ctx.components,
      inDrawer: Boolean(drawerTab),
      showConfirm:
        typeof ctx.ui.showConfirm === "function"
          ? (confirmOptions) => ctx.ui.showConfirm(confirmOptions).then((result) => Boolean(result?.confirmed))
          : undefined,
    },
  );

  if (drawerTab) {
    drawerTab.root.appendChild(settingsUI.root);
    const drawerActivateUnsub = drawerTab.onActivate(() => {
      sendToBackend(ctx, { type: "refresh_connections" });
    });
    cleanups.push(drawerActivateUnsub);
    cleanups.push(() => {
      settingsUI.destroy();
      drawerTab.destroy();
    });
  } else {
    const settingsMount = ctx.ui.mount("settings_extensions");
    settingsMount.appendChild(settingsUI.root);
    cleanups.push(() => settingsUI.destroy());
  }

  const soundscape = new WeatherSoundscape({
    requestSample: (key) => {
      sendToBackend(ctx, { type: "load_audio_sample", key });
    },
  });
  cleanups.push(() => soundscape.destroy());

  const backFx = createFxMarkup("back");
  const frontFx = createFxMarkup("front");
  let hostSyncFrame: number | null = null;

  const detachFxRoot = (fxRoot: FxRoot) => {
    fxRoot.root.remove();
    fxRoot.host = null;
  };

  const attachFxRoot = (fxRoot: FxRoot, nextHost: HTMLElement | null, before: HTMLElement | null): boolean => {
    if (!nextHost) {
      const hadHost = !!fxRoot.host || fxRoot.root.isConnected;
      detachFxRoot(fxRoot);
      return hadHost;
    }

    if (
      fxRoot.host === nextHost &&
      fxRoot.root.parentElement === nextHost &&
      (!before || fxRoot.root.nextElementSibling === before)
    ) {
      return false;
    }

    detachFxRoot(fxRoot);
    fxRoot.host = nextHost;
    if (before && before.parentElement === nextHost) {
      nextHost.insertBefore(fxRoot.root, before);
    } else {
      nextHost.appendChild(fxRoot.root);
    }
    return true;
  };

  const attachFxRoots = (): boolean => {
    hostSyncFrame = null;
    const nextHosts = resolveSceneHosts();
    const backChanged = attachFxRoot(backFx, nextHosts.backHost, nextHosts.backBefore);
    const frontChanged = attachFxRoot(frontFx, nextHosts.frontHost, nextHosts.frontBefore);
    return backChanged || frontChanged;
  };

  let hostObserver: MutationObserver | null = null;
  let hostRetryTimer: number | null = null;
  const stopHostObserver = () => {
    hostObserver?.disconnect();
    hostObserver = null;
    if (hostRetryTimer !== null) {
      window.clearTimeout(hostRetryTimer);
      hostRetryTimer = null;
    }
  };

  const ensureHostObserver = () => {
    if (!activeChatId || !currentPrefs.effectsEnabled) {
      stopHostObserver();
      return;
    }
    if (hostObserver || !document.body) return;
    // Chat/background hosts can be replaced without a route or viewport change.
    // Ignore mutations inside our own FX/HUD roots or when both hosts remain
    // connected with our roots attached, avoiding expensive DOM queries on every
    // streamed chat token.
    hostObserver = new MutationObserver((records) => {
      if (!activeChatId || !currentPrefs.effectsEnabled) {
        stopHostObserver();
        return;
      }
      if (
        backFx.host &&
        backFx.host.isConnected &&
        backFx.root.parentElement === backFx.host &&
        frontFx.host &&
        frontFx.host.isConnected &&
        frontFx.root.parentElement === frontFx.host
      ) {
        const backParent = backFx.host.parentElement;
        const frontParent = frontFx.host.parentElement;
        let relevant = false;
        for (let i = 0; i < records.length; i += 1) {
          const target = records[i].target as Node;
          if (target === document.body || target === backParent || target === frontParent) {
            relevant = true;
            break;
          }
        }
        if (!relevant) return;
        queueFxRootAttach();
        return;
      }
      // Hosts not mounted yet (e.g. view transitioning): debounce queries instead
      // of running `resolveSceneHosts()` on every animation frame.
      if (hostRetryTimer === null && hostSyncFrame === null) {
        hostRetryTimer = window.setTimeout(() => {
          hostRetryTimer = null;
          queueFxRootAttach();
        }, 200);
      }
    });
    hostObserver.observe(document.body, { childList: true, subtree: true });
  };

  const queueFxRootAttach = () => {
    if (hostRetryTimer !== null) {
      window.clearTimeout(hostRetryTimer);
      hostRetryTimer = null;
    }
    if (hostSyncFrame !== null) return;
    hostSyncFrame = window.requestAnimationFrame(() => {
      const changed = attachFxRoots();
      if (changed) updateScene();
      ensureHostObserver();
    });
  };
  cleanups.push(() => {
    if (hostSyncFrame !== null) {
      window.cancelAnimationFrame(hostSyncFrame);
      hostSyncFrame = null;
    }
    stopHostObserver();
    clearSceneBlend(backFx);
    clearSceneBlend(frontFx);
    destroyAtmosphereEngine(backFx.root);
    destroyAtmosphereEngine(frontFx.root);
    detachFxRoot(backFx);
    detachFxRoot(frontFx);
  });

  let hud: HudElements | null = null;
  let removeHudDragListener: (() => void) | null = null;
  let windowedHudPosition = currentPrefs.widgetPosition ?? DEFAULT_WIDGET_POSITION;

  const destroyHud = () => {
    if (removeHudDragListener) {
      removeHudDragListener();
      removeHudDragListener = null;
    }
    if (hud) {
      hud.cleanupSummaryObserver();
      hud.widget.destroy();
      hud = null;
    }
  };

  const buildHud = (position?: { x: number; y: number } | null) => {
    const mountedWindowedPosition = hud && !hud.widget.isFullscreen() ? hud.widget.getPosition() : null;
    let nextPosition =
      position ??
      mountedWindowedPosition ??
      windowedHudPosition ??
      currentPrefs.widgetPosition ??
      DEFAULT_WIDGET_POSITION;
    if (mobileHudLayout) {
      nextPosition = clampMobileHudPosition(nextPosition, {
        width: keyboardState.viewportWidth,
        height: keyboardState.viewportHeight,
      });
    }
    windowedHudPosition = nextPosition;

    destroyHud();
    hud = createHudWidget(ctx, nextPosition, hudExpanded, mobileHudLayout, keyboardState, {
      onToggleDrawer: () => {
        const restoreFocus = !!hud?.root.contains(document.activeElement);
        const currentPosition = hud && !hud.widget.isFullscreen() ? hud.widget.getPosition() : windowedHudPosition;
        windowedHudPosition = currentPosition;
        hudExpanded = !hudExpanded;
        buildHud(currentPosition);
        updateScene();
        if (restoreFocus && hud) (hud.launcherButton ?? hud.drawerToggle)?.focus({ preventScroll: true });
      },
      onOpenSettings: () => {
        if (drawerTab) {
          drawerTab.activate();
          return;
        }
        ctx.events.emit("open-settings", { view: "extensions" });
      },
      onLockCurrentScene: () => {
        lockCurrentScene();
      },
      onResumeStory: () => {
        resumeStorySync();
      },
      onApplyPreset: (presetId) => {
        applyPreset(presetId);
      },
      onSetDiurnalPhase: (phase) => {
        const base = currentState ?? makeDefaultWeatherState();
        const nextTime = timeForDiurnalPhase(phase, base.date, currentWorldConfig.latitude);
        const nextPalette = isTimePhasePalette(base.palette) ? phase : base.palette;
        sendManualState({ ...base, time: nextTime, palette: nextPalette, source: "manual" });
      },
      onStepTime: (step) => {
        if (!activeChatId) return;
        sendToBackend(ctx, { type: "step_time", chatId: activeChatId, step });
      },
      onApplyForecastDay: (entry) => {
        if (!activeChatId) return;
        sendToBackend(ctx, { type: "apply_forecast_day", chatId: activeChatId, entry });
      },
      onChangeLayerMode: (mode) => {
        sendToBackend(ctx, { type: "save_prefs", prefs: { layerMode: mode } });
      },
      onChangeExposure: (exposure) => {
        const state = currentState ?? makeDefaultWeatherState();
        sendManualState({ ...state, exposure, source: "manual" });
      },
      onChangePhenomenon: (phenomenon) => {
        const state = currentState ?? makeDefaultWeatherState();
        sendManualState({ ...state, phenomenon, source: "manual" });
      },
      onChangeIntensity: (intensity) => {
        currentPrefs = { ...currentPrefs, intensity };
        updateScene();
        sendToBackend(ctx, { type: "save_prefs", prefs: { intensity } });
      },
      onChangeSoundVolume: (channel, volume) => {
        const clamped = clamp(volume, 0, 1);
        currentPrefs = { ...currentPrefs, [channel]: clamped };
        if (hud) {
          syncHudState(hud, currentPrefs, currentState, hudExpanded, !!activeChatId, currentWorldConfig, currentAlmanac);
        }
        const soundVisible =
          currentPrefs.effectsEnabled &&
          (document.visibilityState !== "hidden" || Boolean(currentPrefs.soundPlayInBackground)) &&
          !!activeChatId &&
          !!currentState;
        lastSoundProfile = soundscape.sync(currentState, currentPrefs, soundVisible);
        sendToBackend(ctx, { type: "save_prefs", prefs: { [channel]: clamped } });
      },
      onTogglePause: () => {
        sendToBackend(ctx, { type: "save_prefs", prefs: { pauseEffects: !currentPrefs.pauseEffects } });
      },
      onToggleSound: () => {
        sendToBackend(ctx, { type: "save_prefs", prefs: { soundEnabled: !currentPrefs.soundEnabled } });
      },
    });
    hud.root.dataset.reducedMotion = String(getReducedMotion());
    removeHudDragListener = hud.widget.onDragEnd((nextPositionFromDrag) => {
      windowedHudPosition = nextPositionFromDrag;
      sendToBackend(ctx, { type: "save_prefs", prefs: { widgetPosition: nextPositionFromDrag } });
    });
    syncHudState(hud, currentPrefs, currentState, hudExpanded, !!activeChatId, currentWorldConfig, currentAlmanac);
  };

  buildHud(currentPrefs.widgetPosition);
  cleanups.push(() => destroyHud());

  const syncHudViewportVariables = () => {
    if (!hud) return;
    hud.root.style.setProperty("--weather-keyboard-inset-bottom", `${keyboardState.insetBottom}px`);
    hud.root.style.setProperty("--weather-visual-viewport-height", `${keyboardState.viewportHeight}px`);
  };

  const refreshMobileHudLayout = (nextKeyboardState: SpindleUIKeyboardState, coarsePointer: boolean) => {
    const previousKeyboardState = keyboardState;
    const previousMobileHudLayout = mobileHudLayout;
    keyboardState = nextKeyboardState;
    mobileHudLayout = isMobileHudLayout(keyboardState.viewportWidth, coarsePointer);

    const layoutChanged = mobileHudLayout !== previousMobileHudLayout;
    const widthChanged = keyboardState.viewportWidth !== previousKeyboardState.viewportWidth;
    const heightChanged = keyboardState.viewportHeight !== previousKeyboardState.viewportHeight;
    if (!layoutChanged && mobileHudLayout && !hudExpanded && (widthChanged || heightChanged)) {
      windowedHudPosition = clampMobileHudPosition(windowedHudPosition, {
        width: keyboardState.viewportWidth,
        height: keyboardState.viewportHeight,
      });
      if (hud && !hud.widget.isFullscreen()) {
        hud.widget.moveTo(windowedHudPosition.x, windowedHudPosition.y);
      }
    }

    const shouldRebuild = layoutChanged || (mobileHudLayout && hudExpanded && widthChanged);
    if (shouldRebuild) {
      buildHud(windowedHudPosition);
      return;
    }
    syncHudViewportVariables();
  };

  const keyboardUnsub = ctx.ui.events.onKeyboardChange((nextKeyboardState) => {
    refreshMobileHudLayout(nextKeyboardState, coarsePointerMedia.matches);
  });
  cleanups.push(keyboardUnsub);
  const onCoarsePointerChange = () => {
    refreshMobileHudLayout(ctx.ui.events.getKeyboardState(), coarsePointerMedia.matches);
  };
  coarsePointerMedia.addEventListener("change", onCoarsePointerChange);
  cleanups.push(() => coarsePointerMedia.removeEventListener("change", onCoarsePointerChange));

  let flashTimer: number | null = null;
  const resetFlashTimer = () => {
    if (flashTimer !== null) {
      window.clearTimeout(flashTimer);
      flashTimer = null;
    }
  };

  let disposed = false;
  const canRunLightning = () => !disposed &&
    currentState?.condition === "storm" && !getReducedMotion() &&
    !currentPrefs.pauseEffects && currentPrefs.effectsEnabled && currentPrefs.lightningFlashEnabled &&
    document.visibilityState !== "hidden" && !!activeChatId;

  const scheduleStormFlash = () => {
    resetFlashTimer();

    if (!canRunLightning()) return;
    if (backFx.blendTimer !== null || frontFx.blendTimer !== null) return;

    const trigger = () => {
      flashTimer = null;
      if (!canRunLightning() || backFx.blendTimer !== null || frontFx.blendTimer !== null) {
        scheduleStormFlash();
        return;
      }

      const boltIndex = Math.floor(Math.random() * LIGHTNING_BOLT_POSITIONS.length);
      const boltX = LIGHTNING_BOLT_POSITIONS[boltIndex] ?? 50;

      triggerAtmosphereLightning(backFx.root, boltX);
      triggerAtmosphereLightning(frontFx.root, boltX);
      soundscape.triggerThunder(boltX);

      flashTimer = window.setTimeout(trigger, 3200 + Math.random() * 5200);
    };

    flashTimer = window.setTimeout(trigger, 1400 + Math.random() * 2800);
  };

  const updateScene = () => {
    const reducedMotion = getReducedMotion();
    const layerMode = currentPrefs.layerMode;
    const tabVisible = document.visibilityState !== "hidden";
    const showEffects = currentPrefs.effectsEnabled && tabVisible && !!activeChatId && !!currentState;
    const soundVisible =
      currentPrefs.effectsEnabled &&
      (tabVisible || Boolean(currentPrefs.soundPlayInBackground)) &&
      !!activeChatId &&
      !!currentState;
    const sceneState = currentState ?? makeDefaultWeatherState();
    const showBack = showEffects && !!backFx.host && (layerMode === "back" || layerMode === "both");
    const showFront = showEffects && !!frontFx.host && (layerMode === "front" || layerMode === "both");

    if (activeChatId && currentPrefs.soundEnabled && soundVisible) {
      for (const slot of [0, 1, 2] as const) {
        const track = currentCustomTracks[slot];
        const key = `${activeChatId}:${slot}`;
        if (track?.enabled && !loadedCustomTrackSlots.has(key)) {
          loadedCustomTrackSlots.add(key);
          sendToBackend(ctx, { type: "load_custom_track", chatId: activeChatId, slot });
        }
      }
    }

    lastSoundProfile = soundscape.sync(currentState, currentPrefs, soundVisible);

    // Clock-synced world chimes when story hour changes within the same chat
    if (activeChatId && currentState && currentPrefs.soundEnabled && soundVisible) {
      const hour = parseHourFromTimeString(currentState.time);
      if (hour !== null) {
        if (lastChimeChatId === activeChatId && lastChimeHour !== null && lastChimeHour !== hour) {
          soundscape.triggerWorldChime(hour);
        }
        lastChimeChatId = activeChatId;
        lastChimeHour = hour;
      }
    } else if (!activeChatId) {
      lastChimeChatId = null;
      lastChimeHour = null;
    }

    if (hud) {
      hud.root.dataset.permission = permissionWarning ? "limited" : "ok";
      hud.root.dataset.error = String(!!backendWarning);
      if (hud.source) hud.source.title = backendWarning ?? permissionWarning ?? "";
      hud.root.dataset.reducedMotion = String(reducedMotion);
      syncHudState(hud, currentPrefs, currentState, hudExpanded, !!activeChatId, currentWorldConfig, currentAlmanac);
    }
    refreshPermissionWarning();
    settingsUI.sync(
      currentPrefs,
      currentState,
      !activeChatId ? undefined : backendWarning ?? permissionWarning ?? undefined,
      activeChatId,
      {
        connections: connectionProfiles,
        connectionOrganization,
        extractionStatus,
        extractionDetail,
        migrationStatus,
        migrationDetail,
        worldConfig: currentWorldConfig,
        locationMemory: currentLocationMemory,
        almanac: currentAlmanac,
        customTrack: currentCustomTrack,
        customTracks: currentCustomTracks,
        soundProfile: lastSoundProfile,
        efficiencyMode: efficiencyModeActive,
      },
    );
    if (inputBarAction) {
      const nextSubtitle = currentState
        ? `${currentState.condition} · ${formatTemperatureForUnit(currentState.temperature, currentPrefs.temperatureUnit)}`
        : "Weather, time & soundscape";
      if (nextSubtitle !== lastInputActionSubtitle) {
        lastInputActionSubtitle = nextSubtitle;
        inputBarAction.setSubtitle(nextSubtitle);
      }
    }
    setFxVisibility(backFx, showBack);
    setFxVisibility(frontFx, showFront);
    applySceneState(backFx, sceneState, currentPrefs, reducedMotion, showBack, scheduleStormFlash, currentWorldConfig);
    applySceneState(frontFx, sceneState, currentPrefs, reducedMotion, showFront, scheduleStormFlash, currentWorldConfig);
    scheduleStormFlash();
    ensureHostObserver();
  };

  // The one-second tick only exists to advance a live clock. Only update the
  // clock text nodes unless the wall-clock time phase itself rolls over,
  // avoiding full HUD DOM/SVG rebuilds every second during manual scene locks.
  const clockTimer = window.setInterval(() => {
    if (!hud || document.visibilityState === "hidden") return;
    const clockMode = currentPrefs.clockMode;
    if (clockMode === "story") return;
    if (clockMode === "auto" && currentState?.source !== "manual") return;
    const displayState = currentState ?? makeDefaultWeatherState();
    const liveDate = resolveClockDate(displayState, clockMode);
    const nextPhase = resolveHudTimePhase(displayState, liveDate);
    if (hud.root.dataset.timePhase !== nextPhase) {
      syncHudState(hud, currentPrefs, currentState, hudExpanded, !!activeChatId, currentWorldConfig, currentAlmanac);
      return;
    }
    syncHudClock(hud, displayState, currentState !== null, liveDate, currentWorldConfig, currentAlmanac.firstDate);
  }, 1000);
  cleanups.push(() => window.clearInterval(clockTimer));

  // Subtle damped pointer & chat-scroll depth parallax (automatically disabled on reduced motion or when toggled off)
  let pointerNormX = 0;
  let pointerNormY = 0;
  let scrollNormY = 0;
  let lastPointerPushMs = 0;
  let pendingScrollTarget: HTMLElement | null = null;
  let scrollParallaxRafId: number | null = null;
  const pushParallax = () => {
    if (currentPrefs.parallaxEnabled === false || getReducedMotion() || currentPrefs.pauseEffects) {
      setAtmosphereParallax(0, 0);
      return;
    }
    setAtmosphereParallax(pointerNormX, clamp(pointerNormY * 0.65 + scrollNormY * 0.35, -1, 1));
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    if (getReducedMotion() || currentPrefs.pauseEffects) return;
    const now = performance.now();
    if (now - lastPointerPushMs < 32) return;
    lastPointerPushMs = now;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    if (currentPrefs.interactiveFxEnabled !== false) {
      setAtmospherePointer(event.clientX / w, event.clientY / h, true);
    }
    if (currentPrefs.parallaxEnabled === false) return;
    pointerNormX = clamp((event.clientX / w - 0.5) * 2, -1, 1);
    pointerNormY = clamp((event.clientY / h - 0.5) * 2, -1, 1);
    pushParallax();
  };
  const onPointerLeave = () => {
    setAtmospherePointer(0.5, 0.5, false);
  };
  const onScrollParallax = (event: Event) => {
    if (currentPrefs.parallaxEnabled === false || getReducedMotion() || currentPrefs.pauseEffects) return;
    const target = event.target as HTMLElement | Document | null;
    if (!target || target === document) return;
    const el = target as HTMLElement;
    if (typeof el.scrollTop !== "number" || typeof el.scrollHeight !== "number") return;
    pendingScrollTarget = el;
    if (scrollParallaxRafId !== null) return;
    scrollParallaxRafId = window.requestAnimationFrame(() => {
      scrollParallaxRafId = null;
      const scrollEl = pendingScrollTarget;
      pendingScrollTarget = null;
      if (!scrollEl || !scrollEl.isConnected) return;
      const maxScroll = Math.max(1, scrollEl.scrollHeight - scrollEl.clientHeight);
      if (maxScroll < 80) return;
      scrollNormY = clamp((scrollEl.scrollTop / maxScroll - 0.5) * 2, -1, 1);
      pushParallax();
    });
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerleave", onPointerLeave, { passive: true });
  document.addEventListener("scroll", onScrollParallax, { passive: true, capture: true });
  setAtmosphereFireworkListener((panX, dist, style) => {
    soundscape.triggerFireworkAudio(panX, dist, style);
  });
  setAtmosphereBolideListener((panX) => {
    soundscape.triggerBolideAudio(panX);
  });

  // Automatic TTS & media playback ducking: smoothly lowers soundscape while speech plays
  let activeSpeechCount = 0;
  const activeMediaElements = new Set<HTMLMediaElement>();
  const syncDuckState = () => {
    soundscape.setDucked(activeSpeechCount > 0 || activeMediaElements.size > 0);
  };
  const onMediaPlay = (event: Event) => {
    const target = event.target;
    if (target instanceof HTMLAudioElement) {
      activeMediaElements.add(target);
      syncDuckState();
    }
  };
  const onMediaStop = (event: Event) => {
    const target = event.target;
    if (target instanceof HTMLAudioElement && activeMediaElements.delete(target)) {
      syncDuckState();
    }
  };
  document.addEventListener("play", onMediaPlay, true);
  document.addEventListener("pause", onMediaStop, true);
  document.addEventListener("ended", onMediaStop, true);
  const ttsStartUnsub = ctx.events.on("TTS_STARTED", () => {
    activeSpeechCount += 1;
    syncDuckState();
  });
  const ttsEndUnsub = ctx.events.on("TTS_ENDED", () => {
    activeSpeechCount = Math.max(0, activeSpeechCount - 1);
    syncDuckState();
  });
  const ttsStopUnsub = ctx.events.on("TTS_STOPPED", () => {
    activeSpeechCount = 0;
    syncDuckState();
  });

  cleanups.push(() => {
    if (scrollParallaxRafId !== null) {
      window.cancelAnimationFrame(scrollParallaxRafId);
      scrollParallaxRafId = null;
    }
    pendingScrollTarget = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerleave", onPointerLeave);
    document.removeEventListener("scroll", onScrollParallax, true);
    setAtmosphereFireworkListener(null);
    setAtmosphereBolideListener(null);
    setAtmospherePointer(0.5, 0.5, false);
    document.removeEventListener("play", onMediaPlay, true);
    document.removeEventListener("pause", onMediaStop, true);
    document.removeEventListener("ended", onMediaStop, true);
    ttsStartUnsub();
    ttsEndUnsub();
    ttsStopUnsub();
    setAtmosphereParallax(0, 0);
  });

  const onMotionChange = () => updateScene();
  motionMedia.addEventListener("change", onMotionChange);
  cleanups.push(() => motionMedia.removeEventListener("change", onMotionChange));
  const onResize = () => queueFxRootAttach();
  window.addEventListener("resize", onResize);
  cleanups.push(() => window.removeEventListener("resize", onResize));
  const onVisibilityChange = () => updateScene();
  document.addEventListener("visibilitychange", onVisibilityChange);
  cleanups.push(() => document.removeEventListener("visibilitychange", onVisibilityChange));

  const tagUnsub = ctx.messages.registerTagInterceptor(
    { tagName: WEATHER_TAG_NAME, removeFromMessage: true },
    (payload) => {
      if (!shouldProcessWeatherTag(payload)) return;
      const chatId = payload.chatId ?? activeChatId;
      if (!chatId) return;
      // The backend deduplicates successfully saved tags. A frontend cache would
      // suppress restored swipes/edits and retries after a failed save.
      sendToBackend(ctx, {
        type: "weather_tag_intercepted",
        chatId,
        messageId: payload.messageId ?? null,
        attrs: payload.attrs,
        isStreaming: false,
      });
    },
  );
  cleanups.push(tagUnsub);

  const msgUnsub = ctx.onBackendMessage((raw) => {
    const message = raw as BackendToFrontend;

    switch (message.type) {
      case "prefs":
        backendWarning = null;
        currentPrefs = message.prefs;
        windowedHudPosition = currentPrefs.widgetPosition ?? DEFAULT_WIDGET_POSITION;
        if (mobileHudLayout) {
          windowedHudPosition = clampMobileHudPosition(windowedHudPosition, {
            width: keyboardState.viewportWidth,
            height: keyboardState.viewportHeight,
          });
        }
        if (hud && !hud.widget.isFullscreen()) {
          hud.widget.moveTo(windowedHudPosition.x, windowedHudPosition.y);
        }
        updateScene();
        break;

      case "connections":
        connectionProfiles = message.profiles;
        updateScene();
        break;

      case "audio_sample":
        soundscape.provideSample(message.key, message.base64);
        break;

      case "custom_track_config": {
        if (message.chatId !== activeChatId && message.chatId !== null) break;
        currentCustomTracks = message.tracks ?? [message.track, null, null];
        currentCustomTrack = currentCustomTracks[0] ?? null;
        for (const slot of [0, 1, 2] as const) {
          if (!currentCustomTracks[slot]) {
            if (activeChatId) loadedCustomTrackSlots.delete(`${activeChatId}:${slot}`);
            soundscape.provideCustomTrackAudio(null, slot);
          }
        }
        soundscape.setCustomTracksConfig(currentCustomTracks);
        updateScene();
        break;
      }

      case "custom_track_audio": {
        if (message.chatId !== activeChatId && message.chatId !== null) break;
        const slot = message.slot ?? 0;
        soundscape.provideCustomTrackAudio(message.base64, slot);
        updateScene();
        break;
      }

      case "extraction_status":
        if (message.chatId !== activeChatId) break;
        extractionStatus = message.status;
        extractionDetail = message.detail;
        updateScene();
        break;

      case "migration_result":
        if (message.chatId !== activeChatId) break;
        migrationStatus = message.status;
        if (message.status === "done") {
          const count = message.migratedMessages ?? 0;
          const tags = message.tagsRemoved ?? 0;
          migrationDetail =
            count === 0
              ? "No legacy <weather-state> tags found in this chat."
              : `Migrated ${count} message${count === 1 ? "" : "s"} (${tags} tag${tags === 1 ? "" : "s"} moved to metadata).`;
        } else {
          migrationDetail = message.detail;
        }
        updateScene();
        break;

      case "active_chat_state":
        if (!shouldApplyChatState(activeChatId, message.chatId, message.requestId, activeChatRequestId)) break;
        backendWarning = null;
        extractionStatus = "idle";
        extractionDetail = undefined;
        migrationStatus = "idle";
        migrationDetail = undefined;
        activeChatId = message.chatId;
        currentState = message.state;
        updateScene();
        break;

      case "weather_state":
        if (message.chatId !== activeChatId) break;
        backendWarning = null;
        currentState = message.state;
        updateScene();
        break;

      case "world_config":
        if (message.chatId !== activeChatId && message.chatId !== null) break;
        currentWorldConfig = message.config;
        currentLocationMemory = message.locationMemory;
        updateScene();
        break;

      case "almanac":
        if (message.chatId !== activeChatId && message.chatId !== null) break;
        currentAlmanac = message.almanac;
        updateScene();
        break;

      case "error":
        console.warn(`[weather_hud] ${message.message}`);
        backendWarning = message.message;
        settingsUI.reportError(message.message);
        updateScene();
        break;
    }
  });
  cleanups.push(msgUnsub);

  const requestActiveChatState = (chatId: string | null) => {
    if (chatId === activeChatId && activeChatRequestId > 0) return;
    activeChatId = chatId;
    currentState = null;
    currentCustomTrack = null;
    currentCustomTracks = [null, null, null];
    loadedCustomTrackSlots.clear();
    lastChimeChatId = null;
    lastChimeHour = null;
    soundscape.setCustomTracksConfig([null, null, null]);
    for (const slot of [0, 1, 2] as const) soundscape.provideCustomTrackAudio(null, slot);
    backendWarning = null;
    queueFxRootAttach();
    activeChatRequestId += 1;
    sendToBackend(ctx, { type: "chat_changed", chatId, requestId: activeChatRequestId });
    updateScene();
  };

  const chatSwitchedUnsub = ctx.events.on("CHAT_SWITCHED", (payload: unknown) => {
    const chatId = readChatIdFromChatSwitch(payload);
    if (typeof chatId !== "undefined") requestActiveChatState(chatId);
  });
  cleanups.push(chatSwitchedUnsub);

  const settingsChangedUnsub = ctx.events.on("SETTINGS_UPDATED", (payload: unknown) => {
    const nextChatId = readChatIdFromSettingsUpdate(payload);
    if (typeof nextChatId !== "undefined") requestActiveChatState(nextChatId);
  });
  cleanups.push(settingsChangedUnsub);

  const loggedOutUnsub = ctx.events.on("USER_LOGGED_OUT", () => {
    activeChatId = null;
    currentState = null;
    currentPrefs = DEFAULT_PREFS;
    connectionProfiles = [];
    connectionOrganization = null;
    currentWorldConfig = {
      ...DEFAULT_WORLD_CONFIG,
      fantasyMonths: [...DEFAULT_WORLD_CONFIG.fantasyMonths],
    };
    currentLocationMemory = [];
    currentAlmanac = { entries: [], daysElapsed: 0, firstDate: null, locationsVisited: [] };
    currentCustomTrack = null;
    currentCustomTracks = [null, null, null];
    loadedCustomTrackSlots.clear();
    lastChimeChatId = null;
    lastChimeHour = null;
    extractionStatus = "idle";
    extractionDetail = undefined;
    migrationStatus = "idle";
    migrationDetail = undefined;
    backendWarning = null;
    soundscape.setCustomTracksConfig([null, null, null]);
    for (const slot of [0, 1, 2] as const) soundscape.provideCustomTrackAudio(null, slot);
    settingsUI.clearError();
    updateScene();
  });
  cleanups.push(loggedOutUnsub);

  // Observe Lumiverse's Efficiency Mode toggle (`html[data-rendering-mode="efficiency"]`)
  if (typeof MutationObserver !== "undefined" && document.documentElement) {
    const renderingObserver = new MutationObserver(() => {
      const next = isEfficiencyMode();
      if (next !== efficiencyModeActive) {
        efficiencyModeActive = next;
        updateScene();
      }
    });
    renderingObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-rendering-mode"],
    });
    cleanups.push(() => renderingObserver.disconnect());
  }

  // Watch Lumiverse connection folder organization (`connection-organization-v1`)
  const connectionOrgApi = ctx.connections?.organization;
  if (
    (ctx.host?.capabilities?.["connection-organization-v1"] ?? 0) >= 1 &&
    typeof connectionOrgApi?.watch === "function"
  ) {
    try {
      const unwatchOrg = connectionOrgApi.watch(
        { kind: "llm" },
        (snapshot) => {
          if (connectionOrganization?.revision === snapshot.revision) return;
          connectionOrganization = snapshot;
          updateScene();
        },
        () => {},
      );
      cleanups.push(unwatchOrg);
    } catch {
      // Older or restricted hosts fall back to flat provider grouping.
    }
  }

  ctx.ready?.();
  sendToBackend(ctx, { type: "frontend_ready" });
  requestActiveChatState(ctx.getActiveChat().chatId);
  queueFxRootAttach();
  updateScene();
  void ctx.permissions.getGranted().then((granted) => {
    if (disposed) return;
    grantedPermissions = granted;
    refreshPermissionWarning();
    updateScene();
  }).catch(() => {
    // Permission status is informational; the extension remains usable for tag-driven HUD updates.
  });

  return () => {
    disposed = true;
    scheduleStormFlash();
    for (const cleanup of cleanups.reverse()) cleanup();
  };
}
