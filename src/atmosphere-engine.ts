import cloud1 from "./assets/cloud_1.png";
import cloud2 from "./assets/cloud_2.png";
import cloud3 from "./assets/cloud_3.png";
import cloud4 from "./assets/cloud_4.png";
import cloud5 from "./assets/cloud_5.png";
import cloud6 from "./assets/cloud_6.png";
import {
  bakeParticleAtlasPixels,
  generateSeamlessNoisePixels,
  NOISE_TEX_SIZE,
  SPRITE_ATLAS_SIZE,
} from "./atmosphere-atlases";
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
  BLIT_FRAGMENT_SHADER,
  BLIT_VERTEX_SHADER,
  CLOUD_FRAGMENT_SHADER,
  CLOUD_VERTEX_SHADER,
  GPU_RAIN_VERTEX_SHADER,
  GPU_SNOW_VERTEX_SHADER,
  GPU_STAR_VERTEX_SHADER,
  INSTANCED_SPRITE_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_KIND,
  PARTICLE_VERTEX_SHADER,
  RAIN_FRAGMENT_SHADER,
  SPRITE_CELL,
  SPRITE_FRAGMENT_SHADER,
} from "./atmosphere-shaders";
import {
  resolveRainProfile,
  resolveRainVector,
  resolveViewportFxProfile,
  type ViewportFxProfile,
} from "./fx-utils";
import { clamp, getActivePhenomena, hasPhenomenon } from "./shared";
import { resolveDiurnalState, resolveLunarPhase, resolveSolarArc } from "./time-utils";
import type {
  SceneTokens,
  WeatherCondition,
  WeatherExposure,
  WeatherFpsCap,
  WeatherLayerMode,
  WeatherPalette,
  WeatherPerformancePreset,
  WeatherPhenomenon,
  WeatherPrefs,
  WeatherState,
  WeatherWorldConfig,
} from "./types";
import { DEFAULT_WORLD_CONFIG } from "./world-config";

const CLOUD_SOURCES = [cloud1, cloud2, cloud3, cloud4, cloud5, cloud6] as const;
const ATLAS_SIZE = 1024;
const ATLAS_COLS = 2;
const ATLAS_ROWS = 3;
const CLOUD_FBO_Y_SPAN = 0.68;

export type RgbaTuple = readonly [number, number, number, number];
type MutableRgba = [number, number, number, number];

export interface AtmosphereUniforms {
  bgStart: RgbaTuple;
  bgMid: RgbaTuple;
  bgEnd: RgbaTuple;
  glow: RgbaTuple;
  beamColor: RgbaTuple;
  horizonColor: RgbaTuple;
  cloudCore: RgbaTuple;
  cloudEdge: RgbaTuple;
  fogColor: RgbaTuple;
  mistColor: RgbaTuple;
  cloudRimLight: RgbaTuple;
  cloudUnderGlow: RgbaTuple;
  cloudShadowTint: RgbaTuple;
  cloudUnderGlowStrength: number;
  cloudDetailStrength: number;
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
  auroraOpacity: number;
  windowDropletOpacity: number;
  phenomenonOpacity: number;
  flashOpacity: number;
  sunAltitude: number;
  sunPosX: number;
  sunPosY: number;
  moonPosX: number;
  moonPosY: number;
  moonIllumination: number;
  moonPhaseFraction: number;
  secondMoonEnabled: number;
  secondMoonIllumination: number;
  secondMoonPhaseFraction: number;
  windVelocityX: number;
  windAngleDeg: number;
  rainDensity: number;
  rainSpeedScale: number;
  isSandstorm: number;
  isIndoor: number;
  isUnderground: number;
  isUnderwater: number;
  isVehicle: number;
  isSpace: number;
  isCanopy: number;
  indoorWarmth: number;
  rainbowOpacity: number;
  eclipseStrength: number;
  bloodMoon: number;
  heatHaze: number;
  daylight: number;
  twilight: number;
  night: number;
  neonHaze: number;
  cosmicNebula: number;
  wildfireHaze: number;
  frostGlass: number;
  backdropBoost: number;
  backdropDarken: number;
  renderAtmosphereShader: boolean;
}

interface MutableAtmosphereUniforms extends AtmosphereUniforms {
  bgStart: MutableRgba;
  bgMid: MutableRgba;
  bgEnd: MutableRgba;
  glow: MutableRgba;
  beamColor: MutableRgba;
  horizonColor: MutableRgba;
  cloudCore: MutableRgba;
  cloudEdge: MutableRgba;
  fogColor: MutableRgba;
  mistColor: MutableRgba;
  cloudRimLight: MutableRgba;
  cloudUnderGlow: MutableRgba;
  cloudShadowTint: MutableRgba;
}

export interface AtmosphereUpdateOptions {
  state: WeatherState;
  tokens: SceneTokens;
  prefs: WeatherPrefs;
  kind: "back" | "front";
  visible: boolean;
  reducedMotion: boolean;
  paused: boolean;
  worldConfig?: WeatherWorldConfig;
}

/**
 * Parses `#rgb`, `#rrggbb`, `rgb(...)`, or `rgba(...)` strings from `SceneTokens`
 * into normalized `[0..1, 0..1, 0..1, 0..1]` tuples for WebGL shader uniforms.
 */
export function parseCssColorToRgba(input: string): RgbaTuple {
  const trimmed = input.trim();
  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = Number.parseInt(hex[0] + hex[0], 16) / 255;
      const g = Number.parseInt(hex[1] + hex[1], 16) / 255;
      const b = Number.parseInt(hex[2] + hex[2], 16) / 255;
      return [
        Number.isFinite(r) ? r : 0,
        Number.isFinite(g) ? g : 0,
        Number.isFinite(b) ? b : 0,
        1,
      ];
    }
    if (hex.length >= 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
      const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
      const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
      return [
        Number.isFinite(r) ? r : 0,
        Number.isFinite(g) ? g : 0,
        Number.isFinite(b) ? b : 0,
        1,
      ];
    }
  }

  const match = trimmed.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)/i);
  if (match) {
    const r = clamp(Number.parseFloat(match[1]) / 255, 0, 1);
    const g = clamp(Number.parseFloat(match[2]) / 255, 0, 1);
    const b = clamp(Number.parseFloat(match[3]) / 255, 0, 1);
    const a = match[4] !== undefined ? clamp(Number.parseFloat(match[4]), 0, 1) : 1;
    return [r, g, b, a];
  }

  return [0.5, 0.6, 0.75, 1];
}

function resolveWindSpeedScalar(wind: string): number {
  const normalized = wind.trim().toLowerCase();
  if (/hurricane|violent|gale|hard|strong|gust/.test(normalized)) return 1.85;
  if (/steady|breezy|windy|crosswind|brisk/.test(normalized)) return 1.15;
  if (/light|soft|cool drift|gentle/.test(normalized)) return 0.65;
  if (/still|calm|hushed|none/.test(normalized)) return 0.25;
  return 0.85;
}

function mixRgb(a: RgbaTuple, b: RgbaTuple, t: number, alpha = 1): RgbaTuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
    alpha,
  ];
}

function resolveCloudLightingPalette(
  palette: WeatherPalette,
  condition: WeatherCondition,
  bgStart: RgbaTuple,
  bgEnd: RgbaTuple,
  glow: RgbaTuple,
  cloudCore: RgbaTuple,
  cloudEdge: RgbaTuple,
): {
  core: RgbaTuple;
  edge: RgbaTuple;
  rimLight: RgbaTuple;
  underGlow: RgbaTuple;
  shadowTint: RgbaTuple;
  underGlowStrength: number;
  detailStrength: number;
} {
  const isStorm = condition === "storm";
  const isRain = condition === "rain";

  let core = cloudCore;
  let edge = cloudEdge;
  let rimLight: RgbaTuple = mixRgb(cloudEdge, glow, 0.45);
  let underGlow: RgbaTuple = bgEnd;
  let shadowTint: RgbaTuple = mixRgb(bgStart, [0.05, 0.1, 0.18, 1], 0.45);
  let underGlowStrength = 0.08;
  let detailStrength = isStorm ? 0.18 : isRain ? 0.22 : 0.28;

  if (isRain) {
    const isNightRain = palette === "night";
    core = isNightRain
      ? [0.24, 0.32, 0.43, cloudCore[3]]
      : [0.34, 0.42, 0.52, cloudCore[3]];
    edge = isNightRain
      ? [0.46, 0.56, 0.70, cloudEdge[3]]
      : [0.60, 0.69, 0.80, cloudEdge[3]];
    rimLight = isNightRain
      ? [0.58, 0.70, 0.86, 1]
      : [0.74, 0.82, 0.91, 1];
    underGlow = isNightRain
      ? [0.16, 0.24, 0.36, 1]
      : [0.34, 0.44, 0.56, 1];
    shadowTint = isNightRain
      ? [0.06, 0.10, 0.18, 1]
      : [0.15, 0.22, 0.32, 1];
    underGlowStrength = 0.08;
  } else if ((palette === "dawn" || palette === "golden-hour") && !isStorm) {
    core = mixRgb(cloudCore, [0.84, 0.78, 0.86, 1], 0.35, cloudCore[3]);
    edge = mixRgb(cloudEdge, [1.0, 0.88, 0.74, 1], 0.48, cloudEdge[3]);
    rimLight = [1.0, 0.87, 0.7, 1];
    underGlow = [0.98, 0.68, 0.48, 1];
    shadowTint = [0.22, 0.26, 0.44, 1];
    underGlowStrength = 0.46;
  } else if ((palette === "dusk" || palette === "twilight" || palette === "festival") && !isStorm) {
    core = mixRgb(cloudCore, [0.68, 0.6, 0.76, 1], 0.42, cloudCore[3]);
    edge = mixRgb(cloudEdge, [1.0, 0.76, 0.62, 1], 0.46, cloudEdge[3]);
    rimLight = palette === "festival" ? [1.0, 0.78, 0.44, 1] : [1.0, 0.78, 0.6, 1];
    underGlow = palette === "festival" ? [0.98, 0.56, 0.28, 1] : [0.96, 0.56, 0.42, 1];
    shadowTint = [0.18, 0.15, 0.34, 1];
    underGlowStrength = 0.52;
  } else if (palette === "neon" && !isStorm) {
    core = [0.22, 0.2, 0.38, cloudCore[3]];
    edge = [0.58, 0.36, 0.74, cloudEdge[3]];
    rimLight = [0.32, 0.88, 1.0, 1];
    underGlow = [0.96, 0.28, 0.74, 1];
    shadowTint = [0.06, 0.05, 0.16, 1];
    underGlowStrength = 0.54;
  } else if (palette === "ethereal" && !isStorm) {
    core = mixRgb(cloudCore, [0.66, 0.82, 0.92, 1], 0.42, cloudCore[3]);
    edge = [0.84, 0.96, 1.0, cloudEdge[3]];
    rimLight = [0.68, 0.96, 0.92, 1];
    underGlow = [0.74, 0.62, 0.98, 1];
    shadowTint = [0.16, 0.22, 0.38, 1];
    underGlowStrength = 0.42;
  } else if (palette === "night" || palette === "noir" || isStorm) {
    core = isStorm
      ? [0.22, 0.29, 0.38, cloudCore[3]]
      : mixRgb([0.2, 0.28, 0.42, 1], cloudCore, 0.28, cloudCore[3]);
    edge = isStorm
      ? [0.46, 0.56, 0.68, cloudEdge[3]]
      : [0.58, 0.7, 0.88, cloudEdge[3]];
    rimLight = isStorm ? [0.62, 0.76, 0.94, 1] : [0.74, 0.85, 1.0, 1];
    underGlow = [0.16, 0.24, 0.38, 1];
    shadowTint = [0.04, 0.08, 0.15, 1];
    underGlowStrength = 0.1;
  } else if (palette === "snow") {
    core = [0.91, 0.94, 0.98, cloudCore[3]];
    edge = [1.0, 1.0, 1.0, cloudEdge[3]];
    rimLight = [1.0, 0.99, 0.97, 1];
    shadowTint = [0.46, 0.56, 0.68, 1];
    detailStrength = 0.3;
  } else {
    rimLight = [1.0, 0.99, 0.95, 1];
    shadowTint = [0.36, 0.48, 0.64, 1];
  }

  return {
    core,
    edge,
    rimLight,
    underGlow,
    shadowTint,
    underGlowStrength,
    detailStrength,
  };
}

/**
 * Converts Lumiverse's active wallpaper / scene background opacity (`0..1`) into
 * an adaptive contrast & lighting boost (`0..1`).
 */
export function resolveBackdropContrastBoost(backdropOpacity: number): number {
  if (!Number.isFinite(backdropOpacity) || backdropOpacity <= 0.35) return 0;
  return clamp((backdropOpacity - 0.35) / 0.65, 0, 1);
}

/**
 * Samples the highest active wallpaper or scene background opacity (`0..1`) behind
 * the weather layer inside Lumiverse's `ChatView` (or global fixed `WallpaperLayer`).
 */
export function measureHostBackgroundOpacity(root: HTMLElement | null): number {
  if (!root || typeof window === "undefined" || typeof window.getComputedStyle !== "function") {
    return 0;
  }

  let maxOpacity = 0;
  const inspectLayer = (el: Element | null) => {
    if (!(el instanceof HTMLElement)) return;
    if (el.classList.contains("weather-fx-root")) return;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return;
    const opacity = Number.parseFloat(style.opacity || "0");
    if (!Number.isFinite(opacity) || opacity <= 0.01) return;
    const isVideo = el.tagName === "VIDEO";
    const hasBgImage = Boolean(style.backgroundImage && style.backgroundImage !== "none");
    if (!isVideo && !hasBgImage) return;
    if (opacity > maxOpacity) {
      maxOpacity = clamp(opacity, 0, 1);
    }
  };

  const inspectContainerChildren = (container: Element | null) => {
    if (!container) return;
    for (let i = 0; i < container.children.length; i += 1) {
      const child = container.children[i];
      if (child === root || child.classList.contains("weather-fx-root")) continue;
      if (child instanceof HTMLElement) {
        const z = window.getComputedStyle(child).zIndex;
        if (z === "0" || child.className.includes("sceneBackgroundLayer") || child.tagName === "VIDEO") {
          inspectLayer(child);
        }
      }
    }
  };

  const chatView = root.closest('[data-component="ChatView"]') ?? root.parentElement;
  if (chatView) {
    inspectLayer(chatView.querySelector('[class*="sceneBackgroundLayer"]'));
    inspectContainerChildren(chatView);
  }

  if (maxOpacity < 0.99 && typeof document !== "undefined") {
    const chatBackdrop = document.querySelector('[class*="chatBackdrop"]');
    if (chatBackdrop && chatBackdrop !== chatView) {
      inspectContainerChildren(chatBackdrop);
    }
    const globalSceneBg = document.querySelector('[class*="sceneBackgroundLayer"]');
    inspectLayer(globalSceneBg);
    if (
      globalSceneBg?.parentElement &&
      globalSceneBg.parentElement !== chatView &&
      globalSceneBg.parentElement !== chatBackdrop
    ) {
      inspectContainerChildren(globalSceneBg.parentElement);
    }
    const fixedLayers = document.querySelectorAll('[class*="fixed"]');
    for (let i = 0; i < fixedLayers.length; i += 1) {
      const candidate = fixedLayers[i];
      if (!(candidate instanceof HTMLElement)) continue;
      if (
        candidate.tagName !== "VIDEO" &&
        !candidate.style.backgroundImage &&
        !/wallpaper|backdrop|background/i.test(candidate.className)
      ) {
        continue;
      }
      const style = window.getComputedStyle(candidate);
      if (style.position === "fixed" && style.zIndex === "0") {
        inspectLayer(candidate);
      }
    }
  }

  return maxOpacity;
}

/**
 * Resolves the complete GPU shader & particle uniform target for a layer.
 */
export function resolveAtmosphereUniformTarget(
  state: WeatherState,
  tokens: SceneTokens,
  prefs: WeatherPrefs,
  kind: "back" | "front",
  backdropBoost = 0,
  worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG,
): AtmosphereUniforms {
  const safeBackdropBoost = clamp(Number.isFinite(backdropBoost) ? backdropBoost : 0, 0, 1);
  const effectiveIntensity = clamp(state.intensity * prefs.intensity, 0, 1.5);
  const rainProfile = resolveRainProfile(effectiveIntensity, state.condition);
  const effectiveWindDirection =
    state.windDirection === "none" && !/\b(still|calm|hushed|none)\b/i.test(state.wind)
      ? undefined
      : state.windDirection;
  const rainVector = resolveRainVector(state.wind, effectiveWindDirection);
  const solar = resolveSolarArc(state.date, state.time, worldConfig.latitude);
  const lunar = resolveLunarPhase(state.date, state.time, worldConfig.lunarCycleDays);
  const secondLunar = worldConfig.secondMoonEnabled
    ? resolveLunarPhase(state.date, state.time, worldConfig.secondMoonCycleDays, 4.2)
    : null;
  const exposure: WeatherExposure = state.exposure ?? "outdoor";
  const activePhenomena = getActivePhenomena(state);
  const has = (p: WeatherPhenomenon) => hasPhenomenon(state, p);
  const diurnal = resolveDiurnalState(state.palette, state.date, state.time, worldConfig.latitude);
  const isFront = kind === "front";
  const isBoth = prefs.layerMode === "both";
  const preset: WeatherPerformancePreset = prefs.performancePreset ?? "balanced";
  const perf = resolveAtmospherePerformanceProfile(preset);

  const windSpeed = resolveWindSpeedScalar(state.wind);
  const windDirSign = rainVector.driftDirection === 0 ? 0.35 : rainVector.driftDirection;
  const windVelocityX =
    windSpeed *
    windDirSign *
    (exposure === "indoor"
      ? 0.35
      : exposure === "underground" || exposure === "underwater" || exposure === "space"
        ? 0.15
        : exposure === "vehicle"
          ? 1.65
          : 1);

  const renderAtmosphereShader = !isFront || !isBoth;

  const bgStart = parseCssColorToRgba(tokens.bgStart);
  const bgMid = parseCssColorToRgba(tokens.bgMid);
  const bgEnd = parseCssColorToRgba(tokens.bgEnd);
  const glow = parseCssColorToRgba(tokens.glow);
  const beamColor = parseCssColorToRgba(tokens.beamColor);
  const horizonColor = parseCssColorToRgba(tokens.horizonColor);
  const rawCloudCore = parseCssColorToRgba(tokens.cloudCore);
  const rawCloudEdge = parseCssColorToRgba(tokens.cloudEdge);
  const fogColor = parseCssColorToRgba(tokens.fogColor);
  const mistColor = parseCssColorToRgba(tokens.mistColor);

  const cloudPalette = resolveCloudLightingPalette(
    state.palette,
    state.condition,
    bgStart,
    bgEnd,
    glow,
    rawCloudCore,
    rawCloudEdge,
  );

  const exposureLiftScale =
    exposure === "underground"
      ? 0.35
      : exposure === "indoor" || exposure === "vehicle"
        ? 0.78
        : exposure === "underwater"
          ? 0.85
          : 1;
  const bgLift = safeBackdropBoost * exposureLiftScale;
  let backdropDarken = 0;
  let skyOpacityLift = 0;
  let horizonOpacityLift = 0;
  let glowOpacityLift = 0;
  let beamOpacityLift = 0;
  let fogOpacityLift = 0;
  let mistOpacityLift = 0;

  if (safeBackdropBoost > 0.001) {
    if (exposure === "underground") {
      backdropDarken = 0.54 * safeBackdropBoost;
      skyOpacityLift = 0.08 * safeBackdropBoost;
    } else if (state.condition === "storm") {
      backdropDarken = (state.palette === "night" ? 0.64 : 0.52) * bgLift;
      skyOpacityLift = 0.18 * bgLift;
      mistOpacityLift = 0.04 * bgLift;
    } else if (state.palette === "night") {
      backdropDarken = (state.condition === "clear" ? 0.58 : 0.56) * bgLift;
      skyOpacityLift = (state.condition === "clear" ? 0.22 : 0.18) * bgLift;
      horizonOpacityLift = 0.05 * bgLift;
    } else if (state.condition === "rain") {
      backdropDarken = 0.40 * bgLift;
      skyOpacityLift = 0.16 * bgLift;
      mistOpacityLift = 0.04 * bgLift;
    } else if (state.palette === "dusk") {
      backdropDarken = 0.36 * bgLift;
      skyOpacityLift = 0.18 * bgLift;
      horizonOpacityLift = 0.16 * bgLift;
      glowOpacityLift = 0.10 * bgLift;
    } else if (state.palette === "dawn") {
      backdropDarken = 0.24 * bgLift;
      skyOpacityLift = 0.16 * bgLift;
      horizonOpacityLift = 0.16 * bgLift;
      glowOpacityLift = 0.10 * bgLift;
    } else if (state.condition === "fog") {
      backdropDarken = 0.22 * bgLift;
      skyOpacityLift = 0.12 * bgLift;
      fogOpacityLift = 0.12 * bgLift;
      mistOpacityLift = 0.10 * bgLift;
    } else if (state.condition === "cloudy") {
      backdropDarken = 0.20 * bgLift;
      skyOpacityLift = 0.12 * bgLift;
      mistOpacityLift = 0.04 * bgLift;
    } else if (state.condition === "snow") {
      backdropDarken = 0.18 * bgLift;
      skyOpacityLift = 0.10 * bgLift;
      mistOpacityLift = 0.04 * bgLift;
    } else {
      backdropDarken = 0.04 * bgLift;
      skyOpacityLift = 0.06 * bgLift;
      glowOpacityLift = 0.14 * bgLift;
      beamOpacityLift = 0.14 * bgLift;
    }
  }

  const boostedCloudOpacity =
    tokens.cloudOpacity >= 0.05
      ? clamp(tokens.cloudOpacity + 0.14 * bgLift, 0, 1.15)
      : tokens.cloudOpacity;
  const particleBoost = 1 + 0.22 * safeBackdropBoost;

  const isCozyIndoorScene =
    exposure === "indoor" &&
    prefs.indoorWarmthEnabled !== false &&
    (diurnal.night >= 0.45 ||
      diurnal.twilight >= 0.5 ||
      state.palette === "night" ||
      state.palette === "dusk" ||
      state.palette === "festival" ||
      state.condition === "rain" ||
      state.condition === "storm" ||
      state.condition === "snow");
  const isOpenSky = exposure !== "underground" && exposure !== "underwater";
  const rainbowStrength =
    isOpenSky && !isFront && has("rainbow")
      ? clamp(0.65 + effectiveIntensity * 0.35, 0.45, 1)
      : 0;
  const eclipseStrength = isOpenSky && !isFront && has("eclipse") ? 1 : 0;
  const bloodMoon = isOpenSky && has("blood-moon") ? 1 : 0;
  const heatHaze =
    isOpenSky && !isFront && has("heat-haze")
      ? clamp(0.45 + effectiveIntensity * 0.55, 0.35, 1)
      : 0;
  const neonHaze =
    !isFront && (has("neon-haze") || state.palette === "neon")
      ? clamp((has("neon-haze") ? 0.62 : 0.34) + effectiveIntensity * 0.36, 0.28, 1)
      : 0;
  const cosmicNebula =
    !isFront && (has("cosmic-nebula") || exposure === "space")
      ? clamp((has("cosmic-nebula") ? 0.72 : 0.56) + effectiveIntensity * 0.25, 0.4, 1)
      : 0;
  const wildfireHaze =
    !isFront && has("wildfire-haze")
      ? clamp(0.54 + effectiveIntensity * 0.42, 0.4, 1)
      : 0;
  const tempMatch = state.temperature.trim().match(/^(-?\d+(?:\.\d+)?)\s*\u00b0?\s*([FC])/i);
  const tempF = tempMatch
    ? tempMatch[2]!.toUpperCase() === "C"
      ? Number.parseFloat(tempMatch[1]!) * 1.8 + 32
      : Number.parseFloat(tempMatch[1]!)
    : 65;
  const isFreezingTemp = Number.isFinite(tempF) && tempF <= 34;
  const frostGlass =
    !isFront &&
    (exposure === "indoor" || exposure === "vehicle") &&
    (state.condition === "snow" || has("diamond-dust") || isFreezingTemp)
      ? clamp(0.48 + effectiveIntensity * 0.45, 0.36, 1)
      : 0;

  return {
    bgStart,
    bgMid,
    bgEnd,
    glow,
    beamColor,
    horizonColor,
    cloudCore: cloudPalette.core,
    cloudEdge: cloudPalette.edge,
    fogColor,
    mistColor,
    cloudRimLight: cloudPalette.rimLight,
    cloudUnderGlow: cloudPalette.underGlow,
    cloudShadowTint: cloudPalette.shadowTint,
    cloudUnderGlowStrength: cloudPalette.underGlowStrength,
    cloudDetailStrength: cloudPalette.detailStrength,
    skyOpacity: isFront && isBoth ? 0 : clamp(tokens.skyOpacity + skyOpacityLift, 0, 0.72),
    glowOpacity: isFront && isBoth ? 0 : clamp(tokens.glowOpacity + glowOpacityLift, 0, 0.85),
    beamOpacity: isFront && isBoth ? 0 : clamp(tokens.beamOpacity + beamOpacityLift, 0, 0.78),
    // In `both` mode, `back` owns the cloud deck so `front` never allocates or blits a duplicate cloud FBO.
    cloudOpacity: isFront && isBoth ? 0 : boostedCloudOpacity,
    horizonOpacity: isFront && isBoth ? 0 : clamp(tokens.horizonOpacity + horizonOpacityLift, 0, 0.75),
    mistOpacity: isFront && isBoth
      ? tokens.mistOpacity * 0.32
      : clamp(tokens.mistOpacity + mistOpacityLift, 0, 0.75),
    fogOpacity: isFront && isBoth
      ? tokens.fogOpacity * 0.28
      : clamp(tokens.fogOpacity + fogOpacityLift, 0, 0.92),
    rainOpacity: clamp(tokens.rainOpacity * (1 + 0.24 * safeBackdropBoost), 0, 1.4),
    snowOpacity: clamp(tokens.snowOpacity * particleBoost, 0, 1.25),
    // Keep foreground bokeh motes disabled in `both` mode unless on `high`, and honor `backParticleScaleInBoth` on `back`.
    moteOpacity: isFront && isBoth
      ? (preset === "high" ? tokens.moteOpacity * 0.48 * particleBoost : 0)
      : (isBoth && perf.backParticleScaleInBoth <= 0 ? 0 : tokens.moteOpacity * particleBoost),
    starOpacity: isFront && isBoth ? 0 : clamp(tokens.starOpacity * particleBoost, 0, 1.25),
    moonlightOpacity: isFront && isBoth ? 0 : clamp(tokens.moonlightOpacity * (1 + 0.18 * safeBackdropBoost), 0, 1.1),
    auroraOpacity: isFront && isBoth ? 0 : clamp(tokens.auroraOpacity * (1 + 0.24 * safeBackdropBoost), 0, 1.25),
    windowDropletOpacity: clamp(tokens.windowDropletOpacity * particleBoost, 0, 1.25),
    phenomenonOpacity: clamp(tokens.phenomenonOpacity * particleBoost, 0, 1.25),
    flashOpacity: tokens.flashOpacity,
    sunAltitude: solar.sunAltitude,
    sunPosX: solar.sunSkyPos.x,
    sunPosY: solar.sunSkyPos.y,
    moonPosX: solar.moonSkyPos.x,
    moonPosY: solar.moonSkyPos.y,
    moonIllumination: lunar.illumination,
    moonPhaseFraction: lunar.cycleFraction,
    secondMoonEnabled: secondLunar ? 1 : 0,
    secondMoonIllumination: secondLunar ? secondLunar.illumination : 0,
    secondMoonPhaseFraction: secondLunar ? secondLunar.cycleFraction : 0,
    windVelocityX,
    windAngleDeg: rainVector.angle,
    rainDensity: rainProfile.density,
    rainSpeedScale: rainProfile.speedScale,
    isSandstorm: has("sandstorm") ? 1 : 0,
    isIndoor: exposure === "indoor" ? 1 : 0,
    isUnderground: exposure === "underground" ? 1 : 0,
    isUnderwater: exposure === "underwater" ? 1 : 0,
    isVehicle: exposure === "vehicle" ? 1 : 0,
    isSpace: exposure === "space" ? 1 : 0,
    isCanopy: exposure === "canopy" ? 1 : 0,
    indoorWarmth: isFront && isBoth ? 0 : (isCozyIndoorScene ? (diurnal.night >= 0.35 || diurnal.twilight >= 0.5 ? 1 : 0.72) : 0),
    rainbowOpacity: isFront && isBoth ? 0 : rainbowStrength,
    eclipseStrength: isFront && isBoth ? 0 : eclipseStrength,
    bloodMoon,
    heatHaze: isFront && isBoth ? 0 : heatHaze,
    daylight: diurnal.daylight,
    twilight: diurnal.twilight,
    night: diurnal.night,
    neonHaze: isFront && isBoth ? 0 : neonHaze,
    cosmicNebula: isFront && isBoth ? 0 : cosmicNebula,
    wildfireHaze: isFront && isBoth ? 0 : wildfireHaze,
    frostGlass: isFront && isBoth ? 0 : frostGlass,
    backdropBoost: safeBackdropBoost,
    backdropDarken: isFront && isBoth ? 0 : clamp(backdropDarken, 0, 0.72),
    renderAtmosphereShader,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function copyRgba(dst: MutableRgba, src: RgbaTuple): void {
  dst[0] = src[0];
  dst[1] = src[1];
  dst[2] = src[2];
  dst[3] = src[3];
}

function lerpRgbaInto(dst: MutableRgba, a: RgbaTuple, b: RgbaTuple, t: number): void {
  dst[0] = a[0] + (b[0] - a[0]) * t;
  dst[1] = a[1] + (b[1] - a[1]) * t;
  dst[2] = a[2] + (b[2] - a[2]) * t;
  dst[3] = a[3] + (b[3] - a[3]) * t;
}

function createMutableUniformScratch(): MutableAtmosphereUniforms {
  return {
    bgStart: [0, 0, 0, 1],
    bgMid: [0, 0, 0, 1],
    bgEnd: [0, 0, 0, 1],
    glow: [0, 0, 0, 1],
    beamColor: [0, 0, 0, 1],
    horizonColor: [0, 0, 0, 1],
    cloudCore: [0, 0, 0, 1],
    cloudEdge: [0, 0, 0, 1],
    fogColor: [0, 0, 0, 1],
    mistColor: [0, 0, 0, 1],
    cloudRimLight: [0, 0, 0, 1],
    cloudUnderGlow: [0, 0, 0, 1],
    cloudShadowTint: [0, 0, 0, 1],
    cloudUnderGlowStrength: 0,
    cloudDetailStrength: 0,
    skyOpacity: 0,
    glowOpacity: 0,
    beamOpacity: 0,
    cloudOpacity: 0,
    horizonOpacity: 0,
    mistOpacity: 0,
    fogOpacity: 0,
    rainOpacity: 0,
    snowOpacity: 0,
    moteOpacity: 0,
    starOpacity: 0,
    moonlightOpacity: 0,
    auroraOpacity: 0,
    windowDropletOpacity: 0,
    phenomenonOpacity: 0,
    flashOpacity: 0,
    sunAltitude: 0,
    sunPosX: 0.5,
    sunPosY: 0.18,
    moonPosX: 0.78,
    moonPosY: 0.18,
    moonIllumination: 0,
    moonPhaseFraction: 0,
    secondMoonEnabled: 0,
    secondMoonIllumination: 0,
    secondMoonPhaseFraction: 0,
    windVelocityX: 0,
    windAngleDeg: 0,
    rainDensity: 0,
    rainSpeedScale: 1,
    isSandstorm: 0,
    isIndoor: 0,
    isUnderground: 0,
    isUnderwater: 0,
    isVehicle: 0,
    isSpace: 0,
    isCanopy: 0,
    indoorWarmth: 0,
    rainbowOpacity: 0,
    eclipseStrength: 0,
    bloodMoon: 0,
    heatHaze: 0,
    daylight: 1,
    twilight: 0,
    night: 0,
    neonHaze: 0,
    cosmicNebula: 0,
    wildfireHaze: 0,
    frostGlass: 0,
    backdropBoost: 0,
    backdropDarken: 0,
    renderAtmosphereShader: false,
  };
}

function cloneUniforms(src: AtmosphereUniforms): AtmosphereUniforms {
  const dst = createMutableUniformScratch();
  copyRgba(dst.bgStart, src.bgStart);
  copyRgba(dst.bgMid, src.bgMid);
  copyRgba(dst.bgEnd, src.bgEnd);
  copyRgba(dst.glow, src.glow);
  copyRgba(dst.beamColor, src.beamColor);
  copyRgba(dst.horizonColor, src.horizonColor);
  copyRgba(dst.cloudCore, src.cloudCore);
  copyRgba(dst.cloudEdge, src.cloudEdge);
  copyRgba(dst.fogColor, src.fogColor);
  copyRgba(dst.mistColor, src.mistColor);
  copyRgba(dst.cloudRimLight, src.cloudRimLight);
  copyRgba(dst.cloudUnderGlow, src.cloudUnderGlow);
  copyRgba(dst.cloudShadowTint, src.cloudShadowTint);
  dst.cloudUnderGlowStrength = src.cloudUnderGlowStrength;
  dst.cloudDetailStrength = src.cloudDetailStrength;
  dst.skyOpacity = src.skyOpacity;
  dst.glowOpacity = src.glowOpacity;
  dst.beamOpacity = src.beamOpacity;
  dst.cloudOpacity = src.cloudOpacity;
  dst.horizonOpacity = src.horizonOpacity;
  dst.mistOpacity = src.mistOpacity;
  dst.fogOpacity = src.fogOpacity;
  dst.rainOpacity = src.rainOpacity;
  dst.snowOpacity = src.snowOpacity;
  dst.moteOpacity = src.moteOpacity;
  dst.starOpacity = src.starOpacity;
  dst.moonlightOpacity = src.moonlightOpacity;
  dst.auroraOpacity = src.auroraOpacity;
  dst.windowDropletOpacity = src.windowDropletOpacity;
  dst.phenomenonOpacity = src.phenomenonOpacity;
  dst.flashOpacity = src.flashOpacity;
  dst.sunAltitude = src.sunAltitude;
  dst.sunPosX = src.sunPosX;
  dst.sunPosY = src.sunPosY;
  dst.moonPosX = src.moonPosX;
  dst.moonPosY = src.moonPosY;
  dst.moonIllumination = src.moonIllumination;
  dst.moonPhaseFraction = src.moonPhaseFraction;
  dst.secondMoonEnabled = src.secondMoonEnabled;
  dst.secondMoonIllumination = src.secondMoonIllumination;
  dst.secondMoonPhaseFraction = src.secondMoonPhaseFraction;
  dst.windVelocityX = src.windVelocityX;
  dst.windAngleDeg = src.windAngleDeg;
  dst.rainDensity = src.rainDensity;
  dst.rainSpeedScale = src.rainSpeedScale;
  dst.isSandstorm = src.isSandstorm;
  dst.isIndoor = src.isIndoor;
  dst.isUnderground = src.isUnderground;
  dst.isUnderwater = src.isUnderwater;
  dst.isVehicle = src.isVehicle;
  dst.isSpace = src.isSpace;
  dst.isCanopy = src.isCanopy;
  dst.indoorWarmth = src.indoorWarmth;
  dst.rainbowOpacity = src.rainbowOpacity;
  dst.eclipseStrength = src.eclipseStrength;
  dst.bloodMoon = src.bloodMoon;
  dst.heatHaze = src.heatHaze;
  dst.daylight = src.daylight;
  dst.twilight = src.twilight;
  dst.night = src.night;
  dst.neonHaze = src.neonHaze;
  dst.cosmicNebula = src.cosmicNebula;
  dst.wildfireHaze = src.wildfireHaze;
  dst.frostGlass = src.frostGlass;
  dst.backdropBoost = src.backdropBoost;
  dst.backdropDarken = src.backdropDarken;
  dst.renderAtmosphereShader = src.renderAtmosphereShader;
  return dst;
}

function interpolateUniformsInto(
  dst: MutableAtmosphereUniforms,
  from: AtmosphereUniforms,
  to: AtmosphereUniforms,
  t: number,
): AtmosphereUniforms {
  if (t >= 0.999) return to;
  if (t <= 0.001) return from;
  const ease = t * t * (3 - 2 * t);
  lerpRgbaInto(dst.bgStart, from.bgStart, to.bgStart, ease);
  lerpRgbaInto(dst.bgMid, from.bgMid, to.bgMid, ease);
  lerpRgbaInto(dst.bgEnd, from.bgEnd, to.bgEnd, ease);
  lerpRgbaInto(dst.glow, from.glow, to.glow, ease);
  lerpRgbaInto(dst.beamColor, from.beamColor, to.beamColor, ease);
  lerpRgbaInto(dst.horizonColor, from.horizonColor, to.horizonColor, ease);
  lerpRgbaInto(dst.cloudCore, from.cloudCore, to.cloudCore, ease);
  lerpRgbaInto(dst.cloudEdge, from.cloudEdge, to.cloudEdge, ease);
  lerpRgbaInto(dst.fogColor, from.fogColor, to.fogColor, ease);
  lerpRgbaInto(dst.mistColor, from.mistColor, to.mistColor, ease);
  lerpRgbaInto(dst.cloudRimLight, from.cloudRimLight, to.cloudRimLight, ease);
  lerpRgbaInto(dst.cloudUnderGlow, from.cloudUnderGlow, to.cloudUnderGlow, ease);
  lerpRgbaInto(dst.cloudShadowTint, from.cloudShadowTint, to.cloudShadowTint, ease);
  dst.cloudUnderGlowStrength = lerp(from.cloudUnderGlowStrength, to.cloudUnderGlowStrength, ease);
  dst.cloudDetailStrength = lerp(from.cloudDetailStrength, to.cloudDetailStrength, ease);
  dst.skyOpacity = lerp(from.skyOpacity, to.skyOpacity, ease);
  dst.glowOpacity = lerp(from.glowOpacity, to.glowOpacity, ease);
  dst.beamOpacity = lerp(from.beamOpacity, to.beamOpacity, ease);
  dst.cloudOpacity = lerp(from.cloudOpacity, to.cloudOpacity, ease);
  dst.horizonOpacity = lerp(from.horizonOpacity, to.horizonOpacity, ease);
  dst.mistOpacity = lerp(from.mistOpacity, to.mistOpacity, ease);
  dst.fogOpacity = lerp(from.fogOpacity, to.fogOpacity, ease);
  dst.rainOpacity = lerp(from.rainOpacity, to.rainOpacity, ease);
  dst.snowOpacity = lerp(from.snowOpacity, to.snowOpacity, ease);
  dst.moteOpacity = lerp(from.moteOpacity, to.moteOpacity, ease);
  dst.starOpacity = lerp(from.starOpacity, to.starOpacity, ease);
  dst.moonlightOpacity = lerp(from.moonlightOpacity, to.moonlightOpacity, ease);
  dst.auroraOpacity = lerp(from.auroraOpacity, to.auroraOpacity, ease);
  dst.windowDropletOpacity = lerp(from.windowDropletOpacity, to.windowDropletOpacity, ease);
  dst.phenomenonOpacity = lerp(from.phenomenonOpacity, to.phenomenonOpacity, ease);
  dst.flashOpacity = lerp(from.flashOpacity, to.flashOpacity, ease);
  dst.sunAltitude = lerp(from.sunAltitude, to.sunAltitude, ease);
  dst.sunPosX = lerp(from.sunPosX, to.sunPosX, ease);
  dst.sunPosY = lerp(from.sunPosY, to.sunPosY, ease);
  dst.moonPosX = lerp(from.moonPosX, to.moonPosX, ease);
  dst.moonPosY = lerp(from.moonPosY, to.moonPosY, ease);
  dst.moonIllumination = lerp(from.moonIllumination, to.moonIllumination, ease);
  dst.moonPhaseFraction = to.moonPhaseFraction;
  dst.secondMoonEnabled = lerp(from.secondMoonEnabled, to.secondMoonEnabled, ease);
  dst.secondMoonIllumination = lerp(from.secondMoonIllumination, to.secondMoonIllumination, ease);
  dst.secondMoonPhaseFraction = to.secondMoonPhaseFraction;
  dst.windVelocityX = lerp(from.windVelocityX, to.windVelocityX, ease);
  dst.windAngleDeg = lerp(from.windAngleDeg, to.windAngleDeg, ease);
  dst.rainDensity = lerp(from.rainDensity, to.rainDensity, ease);
  dst.rainSpeedScale = lerp(from.rainSpeedScale, to.rainSpeedScale, ease);
  dst.isSandstorm = lerp(from.isSandstorm, to.isSandstorm, ease);
  dst.isIndoor = lerp(from.isIndoor, to.isIndoor, ease);
  dst.isUnderground = lerp(from.isUnderground, to.isUnderground, ease);
  dst.isUnderwater = lerp(from.isUnderwater, to.isUnderwater, ease);
  dst.isVehicle = lerp(from.isVehicle, to.isVehicle, ease);
  dst.isSpace = lerp(from.isSpace, to.isSpace, ease);
  dst.isCanopy = lerp(from.isCanopy, to.isCanopy, ease);
  dst.indoorWarmth = lerp(from.indoorWarmth, to.indoorWarmth, ease);
  dst.rainbowOpacity = lerp(from.rainbowOpacity, to.rainbowOpacity, ease);
  dst.eclipseStrength = lerp(from.eclipseStrength, to.eclipseStrength, ease);
  dst.bloodMoon = lerp(from.bloodMoon, to.bloodMoon, ease);
  dst.heatHaze = lerp(from.heatHaze, to.heatHaze, ease);
  dst.daylight = lerp(from.daylight, to.daylight, ease);
  dst.twilight = lerp(from.twilight, to.twilight, ease);
  dst.night = lerp(from.night, to.night, ease);
  dst.neonHaze = lerp(from.neonHaze, to.neonHaze, ease);
  dst.cosmicNebula = lerp(from.cosmicNebula, to.cosmicNebula, ease);
  dst.wildfireHaze = lerp(from.wildfireHaze, to.wildfireHaze, ease);
  dst.frostGlass = lerp(from.frostGlass, to.frostGlass, ease);
  dst.backdropBoost = lerp(from.backdropBoost, to.backdropBoost, ease);
  dst.backdropDarken = lerp(from.backdropDarken, to.backdropDarken, ease);
  dst.renderAtmosphereShader = to.renderAtmosphereShader;
  return dst;
}

/**
 * Realistic multi-restrike lightning brightness envelope (680ms total).
 */
function evaluateLightningFlicker(ageSec: number): number {
  if (ageSec < 0 || ageSec > 0.68) return 0;
  if (ageSec < 0.04) return ageSec / 0.04;
  if (ageSec < 0.11) return 1.0 - ((ageSec - 0.04) / 0.07) * 0.78;
  if (ageSec < 0.17) return 0.22 + ((ageSec - 0.11) / 0.06) * 0.74;
  if (ageSec < 0.28) return 0.96 - ((ageSec - 0.17) / 0.11) * 0.58;
  if (ageSec < 0.35) return 0.38 + ((ageSec - 0.28) / 0.07) * 0.26;
  return 0.64 * Math.pow(1.0 - (ageSec - 0.35) / 0.33, 1.8);
}

function smoothstepJs(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pre-bakes the 5-tap cloud feathering, interior puff luminance relief, and
 * top/bottom contour rim channels once on the CPU during atlas creation so
 * `CLOUD_FRAGMENT_SHADER` executes a single `texture2D()` fetch per fragment.
 */
export function bakeCloudAtlasPixels(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  cols = ATLAS_COLS,
  rows = ATLAS_ROWS,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const cellW = Math.floor(width / cols);
  const cellH = Math.floor(height / rows);
  const stepX = Math.max(1, Math.round(width * 0.006));
  const stepY = Math.max(1, Math.round(height * 0.0085));

  for (let row = 0; row < rows; row += 1) {
    const y0 = row * cellH;
    const y1 = Math.min(height - 1, (row + 1) * cellH - 1);
    for (let col = 0; col < cols; col += 1) {
      const x0 = col * cellW;
      const x1 = Math.min(width - 1, (col + 1) * cellW - 1);

      for (let y = y0; y <= y1; y += 1) {
        const yUp = Math.max(y0, y - stepY);
        const yDown = Math.min(y1, y + stepY);
        const rowOff = y * width;
        const upOff = yUp * width;
        const downOff = yDown * width;

        for (let x = x0; x <= x1; x += 1) {
          const xLeft = Math.max(x0, x - stepX);
          const xRight = Math.min(x1, x + stepX);
          const idx = (rowOff + x) * 4;

          const cA = src[idx + 3] / 255;
          const aUp = src[(upOff + x) * 4 + 3] / 255;
          const aDown = src[(downOff + x) * 4 + 3] / 255;
          const aLeft = src[(rowOff + xLeft) * 4 + 3] / 255;
          const aRight = src[(rowOff + xRight) * 4 + 3] / 255;

          const softAlpha = cA * 0.44 + (aUp + aDown + aLeft + aRight) * 0.14;

          if (softAlpha <= 0 && aUp <= 0 && aDown <= 0) {
            out[idx] = 168;
            out[idx + 1] = 128;
            out[idx + 2] = 0;
            out[idx + 3] = 0;
            continue;
          }

          const rawLuma = (src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114) / 255;
          const interiorMask = smoothstepJs(0.32, 0.88, cA);
          const puffRelief = lerp(0.9, clamp(rawLuma * 1.06, 0.55, 1.08), interiorMask);

          out[idx] = Math.round(clamp((puffRelief - 0.55) / 0.53, 0, 1) * 255);
          out[idx + 1] = Math.round(clamp(0.5 + (softAlpha - aUp) * 0.5, 0, 1) * 255);
          out[idx + 2] = Math.round(clamp((softAlpha - aDown) * 2.1, 0, 1) * 255);
          out[idx + 3] = Math.round(clamp(softAlpha, 0, 1) * 255);
        }
      }
    }
  }

  return out;
}

export interface AtmospherePerformanceProfile {
  preset: WeatherPerformancePreset;
  maxBackPixels: number;
  maxFrontPixels: number;
  maxBackDpr: number;
  maxFrontDpr: number;
  atmoFboMaxPixels: number;
  cloudFboScale: number;
  atmoFboFps: number;
  cloudFboFps: number;
  frontFps: number;
  backFastFps: number;
  backSlowFps: number;
  particleScale: number;
  /** Additional particle multiplier for `back` when `layerMode === "both"` (reduces obscured work behind glass). */
  backParticleScaleInBoth: number;
  cloudScale: number;
  fogQuality: number;
  enableFrostCorners: boolean;
  enableImpactParticles: boolean;
}

const PERFORMANCE_PROFILES: Record<WeatherPerformancePreset, AtmospherePerformanceProfile> = {
  high: {
    preset: "high",
    maxBackPixels: 900_000,
    maxFrontPixels: 1_350_000,
    maxBackDpr: 1.0,
    maxFrontDpr: 1.2,
    atmoFboMaxPixels: 96_000,
    cloudFboScale: 0.5,
    atmoFboFps: 15,
    cloudFboFps: 20,
    frontFps: 60,
    backFastFps: 60,
    backSlowFps: 30,
    particleScale: 1.0,
    backParticleScaleInBoth: 1.0,
    cloudScale: 1.0,
    fogQuality: 1.0,
    enableFrostCorners: true,
    enableImpactParticles: true,
  },
  balanced: {
    preset: "balanced",
    maxBackPixels: 540_000,
    maxFrontPixels: 820_000,
    maxBackDpr: 0.9,
    maxFrontDpr: 1.0,
    atmoFboMaxPixels: 64_000,
    cloudFboScale: 0.42,
    atmoFboFps: 12,
    cloudFboFps: 15,
    frontFps: 30,
    backFastFps: 20,
    backSlowFps: 15,
    particleScale: 0.78,
    backParticleScaleInBoth: 0.55,
    cloudScale: 0.78,
    fogQuality: 0.5,
    enableFrostCorners: true,
    enableImpactParticles: true,
  },
  performance: {
    preset: "performance",
    maxBackPixels: 360_000,
    maxFrontPixels: 540_000,
    maxBackDpr: 0.75,
    maxFrontDpr: 0.85,
    atmoFboMaxPixels: 42_000,
    cloudFboScale: 0.35,
    atmoFboFps: 10,
    cloudFboFps: 12,
    frontFps: 30,
    backFastFps: 15,
    backSlowFps: 10,
    particleScale: 0.55,
    backParticleScaleInBoth: 0.25,
    cloudScale: 0.62,
    fogQuality: 0.0,
    enableFrostCorners: true,
    enableImpactParticles: true,
  },
  eco: {
    preset: "eco",
    maxBackPixels: 220_000,
    maxFrontPixels: 360_000,
    maxBackDpr: 0.6,
    maxFrontDpr: 0.7,
    atmoFboMaxPixels: 28_000,
    cloudFboScale: 0.3,
    atmoFboFps: 6,
    cloudFboFps: 8,
    frontFps: 20,
    backFastFps: 10,
    backSlowFps: 6,
    particleScale: 0.38,
    backParticleScaleInBoth: 0.0,
    cloudScale: 0.45,
    fogQuality: 0.0,
    enableFrostCorners: false,
    enableImpactParticles: false,
  },
};

export function resolveAtmospherePerformanceProfile(
  preset: WeatherPerformancePreset = "balanced",
): AtmospherePerformanceProfile {
  return PERFORMANCE_PROFILES[preset] ?? PERFORMANCE_PROFILES.balanced;
}

export interface AtmospherePacingOptions {
  windowFocused: boolean;
  lightningActive: boolean;
  transitioning: boolean;
  kind?: "back" | "front";
  layerMode?: WeatherLayerMode;
  performancePreset?: WeatherPerformancePreset;
  fpsCap?: WeatherFpsCap;
  parallaxActive?: boolean;
}

export function shouldRefreshOffscreenFbo(
  nowMs: number,
  lastRenderMs: number,
  targetFps: number,
  forceDirty: boolean,
): boolean {
  if (forceDirty || !Number.isFinite(lastRenderMs)) return true;
  const intervalMs = 1000 / Math.max(0.25, targetFps);
  return nowMs - lastRenderMs >= intervalMs - 1.5;
}

export function isAtmosphereTimeAnimated(u: AtmosphereUniforms): boolean {
  if (Math.max(u.fogOpacity, u.mistOpacity * 0.78) > 0.045) return true;
  if (u.auroraOpacity > 0.004) return true;
  if (u.beamOpacity > 0.06) return true;
  if (u.isUnderwater > 0.5) return true;
  if (u.isCanopy > 0.5) return true;
  if (u.heatHaze > 0.01) return true;
  if (u.neonHaze > 0.01) return true;
  if (u.cosmicNebula > 0.01) return true;
  if (u.wildfireHaze > 0.01) return true;
  if (u.indoorWarmth > 0.01) return true;
  if (u.isVehicle > 0.5) return true;
  if (u.eclipseStrength > 0.01) return true;
  return false;
}

function hasParticlePhenomena(state: WeatherState): boolean {
  return getActivePhenomena(state).some((p) => !SHADER_ONLY_PHENOMENA.has(p));
}

function hasFastLayerMotion(u: AtmosphereUniforms, state: WeatherState): boolean {
  const exposure: WeatherExposure = state.exposure ?? "outdoor";
  if (u.rainOpacity > 0.01 && u.rainDensity > 0.01 && u.isUnderground < 0.5 && u.isUnderwater < 0.5 && u.isSpace < 0.5) return true;
  if (u.snowOpacity > 0.01 && u.isUnderground < 0.5 && u.isUnderwater < 0.5 && u.isSpace < 0.5) return true;
  if (exposure === "underwater" || exposure === "canopy" || exposure === "space") return true;
  if (u.phenomenonOpacity > 0.01 && hasParticlePhenomena(state)) return true;
  if (u.windowDropletOpacity > 0.01 && (exposure === "indoor" || exposure === "vehicle")) return true;
  if (exposure === "vehicle" && u.night > 0.35) return true;
  if (
    exposure !== "underground" &&
    exposure !== "indoor" &&
    exposure !== "vehicle" &&
    (state.condition === "storm" || hasPhenomenon(state, "sandstorm") || Math.abs(u.windVelocityX) >= 0.95)
  ) {
    return true;
  }
  return false;
}

const SHADER_ONLY_PHENOMENA = new Set<WeatherPhenomenon>([
  "none",
  "aurora",
  "rainbow",
  "eclipse",
  "blood-moon",
  "heat-haze",
]);

/**
 * Returns true if the layer has any visible elements to draw in the current scene.
 * Empty layers pause their render work completely instead of clearing blank canvases.
 */
export function hasAtmosphereLayerContent(
  u: AtmosphereUniforms,
  state: WeatherState,
  lightningActive: boolean,
): boolean {
  if (u.renderAtmosphereShader) return true;
  if (lightningActive) return true;
  if (u.cloudOpacity > 0.005 && u.isUnderground < 0.5 && u.isUnderwater < 0.5 && u.isSpace < 0.5) return true;
  if (u.starOpacity > 0.005 || u.moonlightOpacity > 0.005) return true;
  if (u.rainOpacity > 0.01 && u.rainDensity > 0.01 && u.isUnderground < 0.5 && u.isUnderwater < 0.5 && u.isSpace < 0.5) return true;
  if (u.snowOpacity > 0.01 && u.isUnderground < 0.5 && u.isUnderwater < 0.5 && u.isSpace < 0.5) return true;

  const activePhenomena = getActivePhenomena(state);
  const exposure: WeatherExposure = state.exposure ?? "outdoor";
  if (exposure === "underwater" || exposure === "canopy" || exposure === "space") return true;
  if (exposure === "vehicle" && u.night > 0.35) return true;
  if (u.moteOpacity > 0.008 && activePhenomena.length === 0) return true;
  if (u.phenomenonOpacity > 0.01 && hasParticlePhenomena(state)) return true;
  if (u.windowDropletOpacity > 0.01 && (exposure === "indoor" || exposure === "vehicle")) return true;

  const condition = state.condition;
  if (
    exposure !== "underground" &&
    exposure !== "indoor" &&
    exposure !== "vehicle" &&
    (condition === "storm" || hasPhenomenon(state, "sandstorm") || Math.abs(u.windVelocityX) >= 0.95)
  ) {
    return true;
  }

  return false;
}

/**
 * Resolves adaptive split-rate target FPS for each layer based on the active
 * performance preset, optional user FPS cap, and scene motion complexity.
 *
 * Lowering the `back` layer cadence in `both` mode dramatically reduces Chromium
 * `backdrop-filter` re-blurring on integrated GPUs while keeping foreground
 * particles smooth on `front`.
 */
export function resolveAtmosphereTargetFps(
  u: AtmosphereUniforms,
  state: WeatherState,
  options: AtmospherePacingOptions,
): number {
  const profile = resolveAtmospherePerformanceProfile(options.performancePreset ?? "balanced");
  const numericCap = typeof options.fpsCap === "number" && Number.isFinite(options.fpsCap) ? options.fpsCap : null;

  if (options.lightningActive) {
    const lightningTarget = profile.preset === "eco" ? 30 : 60;
    return numericCap !== null ? Math.min(lightningTarget, numericCap) : lightningTarget;
  }
  if (!options.windowFocused) return options.transitioning ? 15 : 4;

  const fastMotion = hasFastLayerMotion(u, state);
  const isBackInBoth = options.kind === "back" && (options.layerMode ?? "both") === "both";
  const isBackLayer = options.kind === "back";

  const hasBackParticles = !isBackInBoth || profile.backParticleScaleInBoth > 0;
  const backAutoTarget = !isBackInBoth && fastMotion
    ? profile.frontFps
    : fastMotion && hasBackParticles
      ? profile.backFastFps
      : profile.backSlowFps;

  let target: number;
  if (numericCap !== null) {
    if (isBackInBoth && profile.preset !== "high") {
      // Even with a higher explicit cap, keep `back` split-rated in `both` mode
      // so glassmorphic chat bubbles are not re-blurred unnecessarily, without
      // ever raising `back` above the active preset's own ceiling.
      target = Math.min(numericCap, backAutoTarget);
    } else if (!fastMotion && isBackLayer && numericCap > 30) {
      target = 30;
    } else {
      target = numericCap;
    }
  } else if (isBackLayer) {
    target = backAutoTarget;
  } else {
    target = profile.frontFps;
  }

  if (options.transitioning || options.parallaxActive) {
    const smoothFloor = Math.min(30, numericCap ?? profile.frontFps);
    target = Math.max(target, smoothFloor);
  }

  return clamp(Math.round(target), 4, 60);
}

/**
 * Phase-aligned frame-deadline pacer so 60 FPS stays smooth on 60Hz, 120Hz, 144Hz,
 * 165Hz, and 240Hz displays without the 144Hz 48-FPS skip-judder bug.
 */
export function advanceFrameDeadline(
  nowMs: number,
  nextDeadlineMs: number,
  targetFps: number,
  forceDirty: boolean,
): { due: boolean; nextDeadlineMs: number } {
  const intervalMs = 1000 / Math.max(1, targetFps);
  // Allow ~2.8ms early-VSync tolerance so 60Hz monitors with slight VSync jitter never drop a frame
  // and 144Hz monitors (6.94ms period) smoothly alternate 2/3 VSyncs (~60.0 FPS avg instead of 48 FPS).
  const toleranceMs = Math.min(2.8, intervalMs * 0.2);

  if (forceDirty || nextDeadlineMs <= 0) {
    return { due: true, nextDeadlineMs: nowMs + intervalMs };
  }
  if (nowMs + toleranceMs < nextDeadlineMs) {
    return { due: false, nextDeadlineMs };
  }

  let advanced = nextDeadlineMs + intervalMs;
  // Clamp drift after tab switch / stall so we never burst frames
  if (advanced < nowMs) {
    advanced = nowMs + intervalMs;
  }
  return { due: true, nextDeadlineMs: advanced };
}

// Shared CPU pixel buffers built once across all engine instances.
let sharedCloudAtlasPixels: Uint8Array | null = null;
let sharedCloudAtlasLoading = false;
let sharedNoisePixels: Uint8Array | null = null;
let sharedSpriteAtlasPixels: Uint8Array | null = null;

function ensureSharedNoisePixels(): Uint8Array {
  if (!sharedNoisePixels) {
    sharedNoisePixels = generateSeamlessNoisePixels(NOISE_TEX_SIZE);
  }
  return sharedNoisePixels;
}

function ensureSharedSpriteAtlasPixels(): Uint8Array {
  if (!sharedSpriteAtlasPixels) {
    sharedSpriteAtlasPixels = bakeParticleAtlasPixels(SPRITE_ATLAS_SIZE);
  }
  return sharedSpriteAtlasPixels;
}

const activeEngines = new Set<AtmosphereEngine>();

function ensureSharedCloudAtlas(): Uint8Array | null {
  if (sharedCloudAtlasPixels) return sharedCloudAtlasPixels;
  if (sharedCloudAtlasLoading) return null;
  if (typeof document === "undefined" || typeof Image === "undefined") return null;

  sharedCloudAtlasLoading = true;
  const images: HTMLImageElement[] = [];
  let loadedCount = 0;

  const finalizeAtlas = () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = ATLAS_SIZE;
      canvas.height = ATLAS_SIZE;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
      const cellW = Math.floor(ATLAS_SIZE / ATLAS_COLS);
      const cellH = Math.floor(ATLAS_SIZE / ATLAS_ROWS);
      const padX = 28;
      const padY = 20;
      const drawW = cellW - padX * 2;
      const drawH = cellH - padY * 2;

      for (let i = 0; i < images.length; i += 1) {
        const img = images[i];
        if (!img.complete || img.naturalWidth < 1) continue;
        const col = i % ATLAS_COLS;
        const row = Math.floor(i / ATLAS_COLS);
        ctx.drawImage(img, col * cellW + padX, row * cellH + padY, drawW, drawH);
      }

      const raw = ctx.getImageData(0, 0, ATLAS_SIZE, ATLAS_SIZE);
      const baked = bakeCloudAtlasPixels(raw.data, ATLAS_SIZE, ATLAS_SIZE, ATLAS_COLS, ATLAS_ROWS);
      sharedCloudAtlasPixels = new Uint8Array(baked.buffer, baked.byteOffset, baked.byteLength);
      for (const engine of activeEngines) {
        engine.notifyAtlasReady();
      }
    } catch {
      // Ignore headless environment canvas limitations
    }
  };

  for (let i = 0; i < CLOUD_SOURCES.length; i += 1) {
    const img = new Image();
    img.decoding = "async";
    const onDone = () => {
      loadedCount += 1;
      if (loadedCount === CLOUD_SOURCES.length) {
        finalizeAtlas();
      }
    };
    img.onload = onDone;
    img.onerror = onDone;
    img.src = CLOUD_SOURCES[i];
    images.push(img);
  }

  return sharedCloudAtlasPixels;
}

/**
 * Single shared VSync coordinator & off-rAF backdrop contrast prober across all
 * mounted `AtmosphereEngine` instances (`back` + `front` render in lockstep on the
 * same VSync callback, with zero `getComputedStyle` calls inside `rAF`).
 */
class SharedAtmosphereScheduler {
  private rafId: number | null = null;
  private sleepTimer: number | null = null;
  private backdropTimer: number | null = null;
  private readonly animated = new Set<AtmosphereEngine>();
  private windowFocused = typeof document === "undefined" ? true : document.hasFocus();
  private listenersAttached = false;

  private readonly onFocus = () => {
    this.windowFocused = true;
    for (const engine of activeEngines) {
      engine.onWindowFocusChanged(true);
    }
    this.rescheduleImmediate();
  };

  private readonly onBlur = () => {
    this.windowFocused = false;
    for (const engine of activeEngines) {
      engine.onWindowFocusChanged(false);
    }
  };

  private readonly onFrame = (nowMs: number) => {
    this.rafId = null;
    if (this.animated.size === 0) {
      this.stopBackdropProbe();
      return;
    }

    let highestFps = 0;
    const snapshot = Array.from(this.animated);
    for (let i = 0; i < snapshot.length; i += 1) {
      const engine = snapshot[i];
      const nextFps = engine.stepFromScheduler(nowMs);
      if (nextFps <= 0) {
        this.animated.delete(engine);
      } else if (nextFps > highestFps) {
        highestFps = nextFps;
      }
    }

    if (this.animated.size > 0 && highestFps > 0) {
      this.scheduleNext(highestFps);
    } else {
      this.stopBackdropProbe();
    }
  };

  isWindowFocused(): boolean {
    return this.windowFocused;
  }

  ensureListeners(): void {
    if (this.listenersAttached || typeof window === "undefined") return;
    this.listenersAttached = true;
    window.addEventListener("focus", this.onFocus);
    window.addEventListener("blur", this.onBlur);
  }

  maybeCleanupListeners(): void {
    if (!this.listenersAttached || activeEngines.size > 0 || typeof window === "undefined") return;
    this.listenersAttached = false;
    window.removeEventListener("focus", this.onFocus);
    window.removeEventListener("blur", this.onBlur);
    this.cancelTimers();
    this.stopBackdropProbe();
  }

  registerAnimated(engine: AtmosphereEngine, immediate = false): void {
    this.ensureListeners();
    this.animated.add(engine);
    this.ensureBackdropProbe();
    if (immediate) {
      this.rescheduleImmediate();
    } else if (this.rafId === null && this.sleepTimer === null) {
      this.rafId = window.requestAnimationFrame(this.onFrame);
    }
  }

  unregisterAnimated(engine: AtmosphereEngine): void {
    this.animated.delete(engine);
    if (this.animated.size === 0) {
      this.cancelTimers();
      this.stopBackdropProbe();
    }
  }

  private cancelTimers(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.sleepTimer !== null) {
      window.clearTimeout(this.sleepTimer);
      this.sleepTimer = null;
    }
  }

  private rescheduleImmediate(): void {
    if (this.animated.size === 0 || typeof window === "undefined") return;
    this.cancelTimers();
    this.rafId = window.requestAnimationFrame(this.onFrame);
  }

  private scheduleNext(targetFps: number): void {
    if (this.rafId !== null || this.sleepTimer !== null || typeof window === "undefined") return;
    if (targetFps >= 55) {
      this.rafId = window.requestAnimationFrame(this.onFrame);
      return;
    }
    // Sleep on a timer before requesting VSync so low/split-rate targets
    // (10-30 FPS, or unfocused 4 FPS) do not wake JS at 60-144 Hz.
    const intervalMs = 1000 / Math.max(1, targetFps);
    const leadMs = targetFps >= 25 ? 16 : 12;
    const delayMs = Math.max(4, Math.floor(intervalMs - leadMs));
    this.sleepTimer = window.setTimeout(() => {
      this.sleepTimer = null;
      if (this.animated.size === 0 || this.rafId !== null) return;
      this.rafId = window.requestAnimationFrame(this.onFrame);
    }, delayMs);
  }

  private ensureBackdropProbe(): void {
    if (this.backdropTimer !== null || typeof window === "undefined") return;
    const runProbe = () => {
      if (this.animated.size === 0) {
        this.stopBackdropProbe();
        return;
      }
      const probe = () => {
        if (this.animated.size === 0 || !this.windowFocused) return;
        let sampleRoot: HTMLElement | null = null;
        for (const engine of activeEngines) {
          if (engine.isVisibleLayer()) {
            sampleRoot = engine.getRootElement();
            break;
          }
        }
        if (!sampleRoot) return;
        const boost = resolveBackdropContrastBoost(measureHostBackgroundOpacity(sampleRoot));
        const nowMs = performance.now();
        for (const engine of activeEngines) {
          engine.applyBackdropBoostFromProbe(boost, nowMs);
        }
      };

      const idleWin = window as typeof window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof idleWin.requestIdleCallback === "function") {
        idleWin.requestIdleCallback(probe, { timeout: 600 });
      } else {
        probe();
      }
    };

    // Off-rAF periodic probe (every 3.5s outside VSync, focused only) avoids style recalc spikes
    this.backdropTimer = window.setInterval(runProbe, 3500);
  }

  private stopBackdropProbe(): void {
    if (this.backdropTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.backdropTimer);
      this.backdropTimer = null;
    }
  }
}

const sharedScheduler = new SharedAtmosphereScheduler();

interface CloudInstance {
  x: number;
  baseY: number;
  widthPx: number;
  aspect: number;
  depth: number;
  spriteIndex: number;
  flipX: boolean;
  speedFactor: number;
  bobAmp: number;
  bobPhase: number;
  opacityScale: number;
}

interface StarInstance {
  x: number;
  y: number;
  sizePx: number;
  twinkleFreq: number;
  phase: number;
  spikes: number;
  coreRgb: readonly [number, number, number];
  haloRgb: readonly [number, number, number];
  opacity: number;
}

interface RainDropParticle {
  x: number;
  y: number;
  lengthPx: number;
  widthPx: number;
  speed: number;
  depth: number;
  threshold: number;
}

interface ImpactParticle {
  x: number;
  y: number;
  age: number;
  duration: number;
  sizePx: number;
  threshold: number;
}

interface WindGustInstance {
  x: number;
  y: number;
  widthPx: number;
  heightPx: number;
  age: number;
  duration: number;
  cooldown: number;
  curveFlip: number;
  opacity: number;
}

interface SnowParticle {
  x: number;
  y: number;
  sizePx: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  crystalParam: number;
  opacity: number;
}

interface PhenomenonParticle {
  x: number;
  y: number;
  sizePx: number;
  speedX: number;
  speedY: number;
  phase: number;
  spinSpeed: number;
  opacity: number;
}

interface WindowDroplet {
  x: number;
  y: number;
  radiusPx: number;
  trailLengthPx: number;
  speed: number;
  pauseTimer: number;
  phase: number;
  opacity: number;
}

interface LightningBoltSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfWidthPx: number;
  alpha: number;
}

interface GlInstancingApi {
  drawArraysInstanced(mode: number, first: number, count: number, instanceCount: number): void;
  vertexAttribDivisor(index: number, divisor: number): void;
  createVertexArray(): WebGLVertexArrayObject | null;
  bindVertexArray(vao: WebGLVertexArrayObject | null): void;
  deleteVertexArray(vao: WebGLVertexArrayObject | null): void;
  hasVao: boolean;
}

function createGlInstancingApi(gl: WebGLRenderingContext): GlInstancingApi | null {
  const isGl2 =
    typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
  if (isGl2) {
    const gl2 = gl as WebGL2RenderingContext;
    return {
      drawArraysInstanced: (m, f, c, ic) => gl2.drawArraysInstanced(m, f, c, ic),
      vertexAttribDivisor: (idx, div) => gl2.vertexAttribDivisor(idx, div),
      createVertexArray: () => gl2.createVertexArray(),
      bindVertexArray: (vao) => gl2.bindVertexArray(vao),
      deleteVertexArray: (vao) => gl2.deleteVertexArray(vao),
      hasVao: true,
    };
  }

  const instExt = gl.getExtension("ANGLE_instanced_arrays");
  if (!instExt) return null;
  const vaoExt = gl.getExtension("OES_vertex_array_object");

  return {
    drawArraysInstanced: (m, f, c, ic) => instExt.drawArraysInstancedANGLE(m, f, c, ic),
    vertexAttribDivisor: (idx, div) => instExt.vertexAttribDivisorANGLE(idx, div),
    createVertexArray: () => (vaoExt ? (vaoExt.createVertexArrayOES() as unknown as WebGLVertexArrayObject) : null),
    bindVertexArray: (vao) => {
      if (vaoExt) vaoExt.bindVertexArrayOES(vao as unknown as WebGLVertexArrayObjectOES | null);
    },
    deleteVertexArray: (vao) => {
      if (vaoExt && vao) vaoExt.deleteVertexArrayOES(vao as unknown as WebGLVertexArrayObjectOES);
    },
    hasVao: Boolean(vaoExt),
  };
}

function compileGlShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to allocate WebGL shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "Shader compile error";
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function linkGlProgram(gl: WebGLRenderingContext, vsSource: string, fsSource: string): WebGLProgram {
  const vs = compileGlShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error("Unable to create WebGL program.");
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || "Program link error";
    gl.deleteProgram(program);
    throw new Error(info);
  }
  return program;
}

const MAX_CLOUD_INSTANCES = 32;
const CLOUD_INST_FLOATS = 13; // geom(4), motion(4), uv(4), op(1)

const MAX_STAR_INSTANCES = 96;
const STAR_INST_FLOATS = 16; // pos(4), anim(4), core(4), halo(4)

const MAX_RAIN_INSTANCES = 160;
const RAIN_INST_FLOATS = 7; // seed(4), meta(3)

const MAX_SNOW_INSTANCES = 112;
const SNOW_INST_FLOATS = 9; // seed(4), sway(4), op(1)

const MAX_SPRITE_INSTANCES = 256;
const SPRITE_INST_FLOATS = 16; // posSize(4), meta(4), colorA(4), colorB(4)

const MAX_DYNAMIC_INSTANCES = 128;
const DYNAMIC_INST_FLOATS = 16; // posSize(4), meta(4), colorA(4), colorB(4)

function poolHash(index: number, salt: number): number {
  let h = (Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function scaledPoolCount(poolLength: number, scale: number, minCount = 1): number {
  if (poolLength <= 0) return 0;
  return clamp(Math.round(poolLength * scale), Math.min(minCount, poolLength), poolLength);
}

function sampledPoolIndex(slot: number, activeCount: number, poolLength: number): number {
  return Math.floor((slot * poolLength) / Math.max(1, activeCount));
}

export class AtmosphereEngine {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private glInst: GlInstancingApi | null = null;
  private fallbackCtx2d: CanvasRenderingContext2D | null = null;

  private atmoProgram: WebGLProgram | null = null;
  private blitProgram: WebGLProgram | null = null;
  private cloudProgram: WebGLProgram | null = null;
  private starProgram: WebGLProgram | null = null;
  private rainProgram: WebGLProgram | null = null;
  private snowProgram: WebGLProgram | null = null;
  private spriteProgram: WebGLProgram | null = null;
  private dynamicProgram: WebGLProgram | null = null;

  private quadBuffer: WebGLBuffer | null = null;
  private unitQuadBuffer: WebGLBuffer | null = null;
  private cloudInstBuffer: WebGLBuffer | null = null;
  private starInstBuffer: WebGLBuffer | null = null;
  private rainInstBuffer: WebGLBuffer | null = null;
  private snowInstBuffer: WebGLBuffer | null = null;
  private spriteInstBuffer: WebGLBuffer | null = null;
  private dynamicInstBuffer: WebGLBuffer | null = null;

  private atmoVao: WebGLVertexArrayObject | null = null;
  private blitVao: WebGLVertexArrayObject | null = null;
  private cloudVao: WebGLVertexArrayObject | null = null;
  private starVao: WebGLVertexArrayObject | null = null;
  private rainVao: WebGLVertexArrayObject | null = null;
  private snowVao: WebGLVertexArrayObject | null = null;
  private spriteVao: WebGLVertexArrayObject | null = null;
  private dynamicVao: WebGLVertexArrayObject | null = null;

  private atmoFbo: WebGLFramebuffer | null = null;
  private atmoFboTex: WebGLTexture | null = null;
  private atmoFboW = 0;
  private atmoFboH = 0;

  private cloudFbo: WebGLFramebuffer | null = null;
  private cloudFboTex: WebGLTexture | null = null;
  private cloudFboW = 0;
  private cloudFboH = 0;

  private noiseTex: WebGLTexture | null = null;
  private spriteAtlasTex: WebGLTexture | null = null;
  private cloudAtlasTex: WebGLTexture | null = null;
  private cloudAtlasUploaded = false;

  private atmoLocs: Record<string, WebGLUniformLocation | null> = {};
  private blitLocs: { u_tex: WebGLUniformLocation | null; u_ySpan: WebGLUniformLocation | null } = {
    u_tex: null,
    u_ySpan: null,
  };
  private cloudLocs: Record<string, WebGLUniformLocation | null> = {};
  private starLocs: Record<string, WebGLUniformLocation | null> = {};
  private rainLocs: Record<string, WebGLUniformLocation | null> = {};
  private snowLocs: Record<string, WebGLUniformLocation | null> = {};
  private spriteLocs: Record<string, WebGLUniformLocation | null> = {};
  private dynamicLocs: Record<string, WebGLUniformLocation | null> = {};

  private readonly cloudInstData = new Float32Array(MAX_CLOUD_INSTANCES * CLOUD_INST_FLOATS);
  private uploadedCloudCount = -1;
  private uploadedCloudIsBothFront = false;

  private readonly starInstData = new Float32Array(MAX_STAR_INSTANCES * STAR_INST_FLOATS);
  private uploadedStarCount = -1;

  private readonly rainInstData = new Float32Array(MAX_RAIN_INSTANCES * RAIN_INST_FLOATS);
  private uploadedRainCount = -1;

  private readonly snowInstData = new Float32Array(MAX_SNOW_INSTANCES * SNOW_INST_FLOATS);
  private uploadedSnowCount = -1;

  private readonly spriteInstData = new Float32Array(MAX_SPRITE_INSTANCES * SPRITE_INST_FLOATS);
  private spriteInstanceCount = 0;

  private readonly dynamicInstData = new Float32Array(MAX_DYNAMIC_INSTANCES * DYNAMIC_INST_FLOATS);
  private dynamicInstanceCount = 0;

  private readonly interpScratch = createMutableUniformScratch();
  private currentUniforms: AtmosphereUniforms | null = null;
  private fromUniforms: AtmosphereUniforms | null = null;
  private targetUniforms: AtmosphereUniforms | null = null;
  private transitionStartMs = 0;
  private transitionDurationMs = 0;
  private atmoPaletteDirty = true;
  private cloudPaletteDirty = true;

  private state: WeatherState | null = null;
  private tokens: SceneTokens | null = null;
  private prefs: WeatherPrefs | null = null;
  private backdropBoost = 0;
  private visible = false;
  private paused = false;
  private reducedMotion = false;
  private destroyed = false;
  private dirty = true;

  private elapsedSeconds = Math.random() * 40;
  private cloudWindAccum = 0;
  private rainFallAccum = 0;
  private rainDriftAccum = 0;
  private snowWindAccum = 0;
  private lastTickMs = 0;
  private nextFrameDeadlineMs = 0;
  private atmoFboDirty = true;
  private cloudFboDirty = true;
  private lastAtmoRenderMs = Number.NEGATIVE_INFINITY;
  private lastCloudRenderMs = Number.NEGATIVE_INFINITY;
  private cachedClientW = 0;
  private cachedClientH = 0;
  private cachedFxProfileW = 0;
  private cachedFxProfileH = 0;
  private cachedFxProfile: ViewportFxProfile | null = null;
  private lastClientW = 1280;
  private canvasHiddenForIdle = false;
  private resizeObserver: ResizeObserver | null = null;
  private readonly onContextLost: (event: Event) => void;
  private readonly onContextRestored: () => void;

  private lightningAge = -1;
  private lightningX = 0.5;
  private lightningSegments: LightningBoltSegment[] = [];

  private readonly clouds: CloudInstance[] = [];
  private readonly stars: StarInstance[] = [];
  private readonly rainDrops: RainDropParticle[] = [];
  private readonly ripples: ImpactParticle[] = [];
  private readonly splashes: ImpactParticle[] = [];
  private readonly windGusts: WindGustInstance[] = [];
  private readonly snowFlakes: SnowParticle[] = [];
  private readonly phenomenonParticles: PhenomenonParticle[] = [];
  private readonly windowDroplets: WindowDroplet[] = [];
  private worldConfig: WeatherWorldConfig = DEFAULT_WORLD_CONFIG;
  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  private pointerNormX = 0.5;
  private pointerNormY = 0.5;
  private pointerActive = false;
  private fireworkNextLaunchAt = 0;
  private fireworkFlash = 0;
  private fireworkFlashX = 0.5;
  private fireworkFlashY = 0.25;
  private fireworkFlashColor: [number, number, number] = [1, 0.82, 0.38];
  private bolideLastTriggeredSlot = -1;
  private readonly fireworkShells: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    targetY: number;
    style: "chrysanthemum" | "willow" | "crackle";
    rgb: [number, number, number];
    secondaryRgb: [number, number, number];
    daytime: boolean;
  }[] = [];
  private readonly fireworkSparks: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    sizePx: number;
    drag: number;
    gravity: number;
    twinkle: boolean;
    rgb: [number, number, number];
    secondaryRgb: [number, number, number];
  }[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly kind: "back" | "front",
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "weather-fx-shader-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.root.appendChild(this.canvas);

    activeEngines.add(this);
    sharedScheduler.ensureListeners();
    ensureSharedCloudAtlas();

    this.initScenePools();
    this.initWebGL();
    if (!this.gl) {
      this.fallbackCtx2d = this.canvas.getContext("2d", { alpha: true });
    }

    this.onContextLost = (event: Event) => {
      event.preventDefault();
      if (this.destroyed) return;
      this.resetGlHandles();
      sharedScheduler.unregisterAnimated(this);
    };

    this.onContextRestored = () => {
      if (this.destroyed) return;
      this.initWebGL();
      if (!this.gl && !this.fallbackCtx2d) {
        this.fallbackCtx2d = this.canvas.getContext("2d", { alpha: true });
      }
      this.dirty = true;
      this.atmoFboDirty = true;
      this.cloudFboDirty = true;
      this.atmoPaletteDirty = true;
      this.cloudPaletteDirty = true;
      this.syncLoopState();
    };

    this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver((entries) => {
        if (this.destroyed) return;
        const entry = entries[entries.length - 1];
        if (entry) {
          const w = Math.round(entry.contentRect.width);
          const h = Math.round(entry.contentRect.height);
          if (w > 0 && h > 0) {
            this.cachedClientW = w;
            this.cachedClientH = h;
          }
        }
        this.dirty = true;
        this.atmoFboDirty = true;
        this.cloudFboDirty = true;
        this.syncLoopState();
      });
      this.resizeObserver.observe(this.root);
    }
  }

  getRootElement(): HTMLElement {
    return this.root;
  }

  isVisibleLayer(): boolean {
    return this.visible && !this.destroyed;
  }

  onWindowFocusChanged(focused: boolean): void {
    if (this.destroyed) return;
    if (focused) {
      this.dirty = true;
      this.atmoFboDirty = true;
      this.cloudFboDirty = true;
      this.nextFrameDeadlineMs = 0;
      this.syncLoopState();
    }
  }

  setParallaxTarget(x: number, y: number): void {
    if (this.destroyed) return;
    this.targetParallaxX = clamp(Number.isFinite(x) ? x : 0, -1, 1);
    this.targetParallaxY = clamp(Number.isFinite(y) ? y : 0, -1, 1);
  }

  setPointerNormalized(x01: number, y01: number, active = true): void {
    if (this.destroyed) return;
    this.pointerNormX = clamp(Number.isFinite(x01) ? x01 : 0.5, 0, 1);
    this.pointerNormY = clamp(Number.isFinite(y01) ? y01 : 0.5, 0, 1);
    this.pointerActive = active;
  }

  triggerFirework(normX?: number, normY?: number): void {
    if (this.destroyed || !this.visible) return;
    const x = clamp(Number.isFinite(normX) ? (normX as number) : 0.16 + Math.random() * 0.68, 0.08, 0.92);
    const targetY = clamp(Number.isFinite(normY) ? (normY as number) : 0.14 + Math.random() * 0.28, 0.08, 0.52);
    this.launchFireworkShell(x, targetY, (this.currentUniforms?.daylight ?? 0) > 0.68);
    this.dirty = true;
    this.atmoFboDirty = true;
    this.syncLoopState();
  }

  private launchFireworkShell(x: number, targetY: number, daytime: boolean): void {
    const palettes: [[number, number, number], [number, number, number]][] = [
      [[1.0, 0.84, 0.36], [1.0, 0.48, 0.16]], // Gold willow
      [[1.0, 0.28, 0.48], [1.0, 0.72, 0.82]], // Crimson / rose peony
      [[0.22, 0.92, 1.0], [0.46, 0.58, 1.0]], // Electric cyan
      [[0.36, 1.0, 0.64], [0.82, 1.0, 0.44]], // Emerald sparkle
      [[0.78, 0.42, 1.0], [1.0, 0.52, 0.86]], // Violet festival
      [[1.0, 0.62, 0.22], [1.0, 0.94, 0.68]], // Warm amber chrysanthemum
    ];
    const picked = palettes[Math.floor(Math.random() * palettes.length)] ?? palettes[0]!;
    const styles: ("chrysanthemum" | "willow" | "crackle")[] = ["chrysanthemum", "willow", "crackle"];
    const style = styles[Math.floor(Math.random() * styles.length)] ?? "chrysanthemum";
    if (this.fireworkShells.length >= 6) this.fireworkShells.shift();
    this.fireworkShells.push({
      x,
      y: 0.98,
      vx: (Math.random() - 0.5) * 0.06,
      vy: -(0.78 + Math.random() * 0.28),
      targetY,
      style,
      rgb: picked[0],
      secondaryRgb: picked[1],
      daytime,
    });
  }

  private detonateFireworkShell(shell: {
    x: number;
    y: number;
    style: "chrysanthemum" | "willow" | "crackle";
    rgb: [number, number, number];
    secondaryRgb: [number, number, number];
    daytime: boolean;
  }): void {
    const count = shell.style === "willow" ? 26 : shell.style === "crackle" ? 30 : 24;
    const baseSpeed = shell.style === "willow" ? 0.22 : 0.28;
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const ring = i % 3 === 0 ? 0.58 : 0.92 + Math.random() * 0.34;
      const spd = baseSpeed * ring;
      if (this.fireworkSparks.length >= 220) this.fireworkSparks.shift();
      this.fireworkSparks.push({
        x: shell.x,
        y: shell.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 1.12 - (shell.style === "willow" ? 0.03 : 0.01),
        age: 0,
        life: shell.style === "willow" ? 1.55 + Math.random() * 0.45 : 1.05 + Math.random() * 0.38,
        sizePx: shell.daytime ? 4.2 + Math.random() * 2.4 : 3.4 + Math.random() * 2.2,
        drag: shell.style === "willow" ? 0.94 : 0.92,
        gravity: shell.style === "willow" ? 0.28 : 0.19,
        twinkle: shell.style === "crackle" || i % 4 === 0,
        rgb: i % 3 === 0 ? shell.secondaryRgb : shell.rgb,
        secondaryRgb: shell.secondaryRgb,
      });
    }
    if (!shell.daytime) {
      this.fireworkFlash = 0.85;
      this.fireworkFlashX = shell.x;
      this.fireworkFlashY = shell.y;
      this.fireworkFlashColor = [...shell.rgb];
      this.atmoFboDirty = true;
    }
    if (this.kind === "back" || this.prefs?.layerMode !== "both") {
      const dist = clamp(0.25 + (1 - shell.y) * 0.55, 0.15, 0.9);
      fireworkBurstListener?.(shell.x, dist, shell.style);
    }
  }

  applyBackdropBoostFromProbe(nextBoost: number, nowMs: number): void {
    if (this.destroyed || !this.visible || !this.state || !this.tokens || !this.prefs) return;
    if (Math.abs(nextBoost - this.backdropBoost) <= 0.03) return;
    this.backdropBoost = nextBoost;
    const retarget = resolveAtmosphereUniformTarget(
      this.state,
      this.tokens,
      this.prefs,
      this.kind,
      nextBoost,
      this.worldConfig,
    );
    if (this.currentUniforms) {
      this.fromUniforms = cloneUniforms(this.currentUniforms);
      this.targetUniforms = retarget;
      this.transitionStartMs = nowMs;
      this.transitionDurationMs = 360;
    } else {
      this.currentUniforms = retarget;
      this.targetUniforms = retarget;
    }
    this.atmoFboDirty = true;
    this.cloudFboDirty = true;
    this.atmoPaletteDirty = true;
    this.cloudPaletteDirty = true;
    this.dirty = true;
    this.syncLoopState();
  }

  notifyAtlasReady(): void {
    if (this.destroyed) return;
    this.dirty = true;
    this.cloudFboDirty = true;
    this.syncLoopState();
  }

  update(options: AtmosphereUpdateOptions): void {
    if (this.destroyed) return;

    const nowMs = performance.now();
    this.backdropBoost = resolveBackdropContrastBoost(measureHostBackgroundOpacity(this.root));
    this.worldConfig = options.worldConfig ?? this.worldConfig ?? DEFAULT_WORLD_CONFIG;

    const nextTarget = resolveAtmosphereUniformTarget(
      options.state,
      options.tokens,
      options.prefs,
      options.kind,
      this.backdropBoost,
      this.worldConfig,
    );

    const shouldTransition =
      options.prefs.transitionsEnabled &&
      !options.reducedMotion &&
      !options.paused &&
      options.visible &&
      this.currentUniforms !== null;

    if (shouldTransition && this.currentUniforms) {
      this.fromUniforms = cloneUniforms(this.currentUniforms);
      this.targetUniforms = nextTarget;
      this.transitionStartMs = nowMs;
      this.transitionDurationMs = 1200;
    } else {
      this.currentUniforms = nextTarget;
      this.fromUniforms = nextTarget;
      this.targetUniforms = nextTarget;
      this.transitionDurationMs = 0;
    }

    this.state = options.state;
    this.tokens = options.tokens;
    this.prefs = options.prefs;
    this.visible = options.visible;
    this.paused = options.paused;
    this.reducedMotion = options.reducedMotion;
    this.dirty = true;
    this.atmoFboDirty = true;
    this.cloudFboDirty = true;
    this.atmoPaletteDirty = true;
    this.cloudPaletteDirty = true;
    this.nextFrameDeadlineMs = 0;

    this.syncLoopState();
  }

  triggerLightning(boltPositionPercent = 50): void {
    if (this.destroyed || !this.visible || this.paused || this.reducedMotion) return;
    this.lightningX = clamp(boltPositionPercent / 100, 0.12, 0.88);
    this.lightningAge = 0;
    if (this.kind === "back" || this.prefs?.layerMode === "front") {
      const clientW = this.cachedClientW || this.root.clientWidth || this.lastClientW;
      this.generateLightningBolt(this.lightningX, clientW);
    } else {
      this.lightningSegments = [];
    }
    this.dirty = true;
    this.atmoFboDirty = true;
    this.cloudFboDirty = true;
    this.nextFrameDeadlineMs = 0;
    this.syncLoopState();
  }

  private resetGlHandles(): void {
    this.gl = null;
    this.glInst = null;
    this.atmoProgram = null;
    this.blitProgram = null;
    this.cloudProgram = null;
    this.starProgram = null;
    this.rainProgram = null;
    this.snowProgram = null;
    this.spriteProgram = null;
    this.dynamicProgram = null;
    this.quadBuffer = null;
    this.unitQuadBuffer = null;
    this.cloudInstBuffer = null;
    this.starInstBuffer = null;
    this.rainInstBuffer = null;
    this.snowInstBuffer = null;
    this.spriteInstBuffer = null;
    this.dynamicInstBuffer = null;
    this.atmoVao = null;
    this.blitVao = null;
    this.cloudVao = null;
    this.starVao = null;
    this.rainVao = null;
    this.snowVao = null;
    this.spriteVao = null;
    this.dynamicVao = null;
    this.atmoFbo = null;
    this.atmoFboTex = null;
    this.atmoFboW = 0;
    this.atmoFboH = 0;
    this.cloudFbo = null;
    this.cloudFboTex = null;
    this.cloudFboW = 0;
    this.cloudFboH = 0;
    this.atmoFboDirty = true;
    this.cloudFboDirty = true;
    this.lastAtmoRenderMs = Number.NEGATIVE_INFINITY;
    this.lastCloudRenderMs = Number.NEGATIVE_INFINITY;
    this.atmoPaletteDirty = true;
    this.cloudPaletteDirty = true;
    this.noiseTex = null;
    this.spriteAtlasTex = null;
    this.cloudAtlasTex = null;
    this.cloudAtlasUploaded = false;
    this.uploadedCloudCount = -1;
    this.uploadedStarCount = -1;
    this.uploadedRainCount = -1;
    this.uploadedSnowCount = -1;
    this.atmoLocs = {};
    this.blitLocs = { u_tex: null, u_ySpan: null };
    this.cloudLocs = {};
    this.starLocs = {};
    this.rainLocs = {};
    this.snowLocs = {};
    this.spriteLocs = {};
    this.dynamicLocs = {};
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    activeEngines.delete(this);
    sharedScheduler.unregisterAnimated(this);
    sharedScheduler.maybeCleanupListeners();

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);

    const gl = this.gl;
    const glInst = this.glInst;
    if (gl) {
      if (glInst) {
        if (this.atmoVao) glInst.deleteVertexArray(this.atmoVao);
        if (this.blitVao) glInst.deleteVertexArray(this.blitVao);
        if (this.cloudVao) glInst.deleteVertexArray(this.cloudVao);
        if (this.starVao) glInst.deleteVertexArray(this.starVao);
        if (this.rainVao) glInst.deleteVertexArray(this.rainVao);
        if (this.snowVao) glInst.deleteVertexArray(this.snowVao);
        if (this.spriteVao) glInst.deleteVertexArray(this.spriteVao);
        if (this.dynamicVao) glInst.deleteVertexArray(this.dynamicVao);
      }
      if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
      if (this.unitQuadBuffer) gl.deleteBuffer(this.unitQuadBuffer);
      if (this.cloudInstBuffer) gl.deleteBuffer(this.cloudInstBuffer);
      if (this.starInstBuffer) gl.deleteBuffer(this.starInstBuffer);
      if (this.rainInstBuffer) gl.deleteBuffer(this.rainInstBuffer);
      if (this.snowInstBuffer) gl.deleteBuffer(this.snowInstBuffer);
      if (this.spriteInstBuffer) gl.deleteBuffer(this.spriteInstBuffer);
      if (this.dynamicInstBuffer) gl.deleteBuffer(this.dynamicInstBuffer);
      if (this.atmoFboTex) gl.deleteTexture(this.atmoFboTex);
      if (this.atmoFbo) gl.deleteFramebuffer(this.atmoFbo);
      if (this.cloudFboTex) gl.deleteTexture(this.cloudFboTex);
      if (this.cloudFbo) gl.deleteFramebuffer(this.cloudFbo);
      if (this.noiseTex) gl.deleteTexture(this.noiseTex);
      if (this.spriteAtlasTex) gl.deleteTexture(this.spriteAtlasTex);
      if (this.cloudAtlasTex) gl.deleteTexture(this.cloudAtlasTex);
      if (this.atmoProgram) gl.deleteProgram(this.atmoProgram);
      if (this.blitProgram) gl.deleteProgram(this.blitProgram);
      if (this.cloudProgram) gl.deleteProgram(this.cloudProgram);
      if (this.starProgram) gl.deleteProgram(this.starProgram);
      if (this.rainProgram) gl.deleteProgram(this.rainProgram);
      if (this.snowProgram) gl.deleteProgram(this.snowProgram);
      if (this.spriteProgram) gl.deleteProgram(this.spriteProgram);
      if (this.dynamicProgram) gl.deleteProgram(this.dynamicProgram);
      try {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
        // Ignore if extension is unavailable
      }
    }
    this.resetGlHandles();
    this.canvas.remove();
  }

  private setCanvasIdleHidden(hidden: boolean): void {
    if (this.canvasHiddenForIdle === hidden) return;
    this.canvasHiddenForIdle = hidden;
    this.canvas.style.visibility = hidden ? "hidden" : "";
  }

  private clearCanvasOnce(): void {
    if (this.gl) {
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
      this.gl.clearColor(0, 0, 0, 0);
      this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    } else if (this.fallbackCtx2d) {
      this.fallbackCtx2d.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  private syncLoopState(): void {
    if (this.destroyed) return;
    const docVisible = typeof document === "undefined" || document.visibilityState !== "hidden";
    const shouldAnimate = this.visible && docVisible && !this.paused && !this.reducedMotion;

    if (!this.visible || !docVisible) {
      sharedScheduler.unregisterAnimated(this);
      return;
    }

    const activeUniforms = this.targetUniforms ?? this.currentUniforms;
    const hasContent =
      activeUniforms !== null &&
      this.state !== null &&
      (this.transitionDurationMs > 0 ||
        hasAtmosphereLayerContent(activeUniforms, this.state, this.lightningAge >= 0));

    if (!hasContent) {
      sharedScheduler.unregisterAnimated(this);
      if (this.dirty) {
        this.clearCanvasOnce();
        this.dirty = false;
      }
      this.setCanvasIdleHidden(true);
      return;
    }

    this.setCanvasIdleHidden(false);

    if (!shouldAnimate) {
      sharedScheduler.unregisterAnimated(this);
      if (this.dirty) {
        this.currentUniforms = this.targetUniforms;
        this.renderFrame(0);
        this.dirty = false;
      }
      return;
    }

    if (this.lastTickMs === 0) {
      this.lastTickMs = performance.now();
    }
    sharedScheduler.registerAnimated(this, this.dirty);
  }

  /**
   * Called by `SharedAtmosphereScheduler` on each unified VSync tick.
   * Returns the desired next FPS (`<= 0` unregisters this engine from animation).
   */
  stepFromScheduler(nowMs: number): number {
    if (this.destroyed) return 0;

    const docVisible = typeof document === "undefined" || document.visibilityState !== "hidden";
    if (!this.visible || !docVisible || this.paused || this.reducedMotion) {
      if (this.dirty && this.visible && docVisible) {
        this.currentUniforms = this.targetUniforms;
        this.renderFrame(0);
        this.dirty = false;
      }
      return 0;
    }

    const activeUniforms = this.currentUniforms ?? this.targetUniforms;
    if (!activeUniforms || !this.state) return 0;

    const transitioning = this.transitionDurationMs > 0 && !!this.fromUniforms && !!this.targetUniforms;
    const lightningActive = this.lightningAge >= 0;

    if (!transitioning && !hasAtmosphereLayerContent(activeUniforms, this.state, lightningActive)) {
      this.clearCanvasOnce();
      this.setCanvasIdleHidden(true);
      this.dirty = false;
      return 0;
    }

    const parallaxActive =
      Boolean(this.prefs?.parallaxEnabled !== false && !this.reducedMotion && !this.paused) &&
      (Math.abs(this.targetParallaxX - this.parallaxX) > 0.002 ||
        Math.abs(this.targetParallaxY - this.parallaxY) > 0.002);

    const targetFps = resolveAtmosphereTargetFps(activeUniforms, this.state, {
      windowFocused: sharedScheduler.isWindowFocused(),
      lightningActive,
      transitioning,
      kind: this.kind,
      layerMode: this.prefs?.layerMode ?? "both",
      performancePreset: this.prefs?.performancePreset ?? "balanced",
      fpsCap: this.prefs?.fpsCap ?? "auto",
      parallaxActive,
    });

    const paced = advanceFrameDeadline(nowMs, this.nextFrameDeadlineMs, targetFps, this.dirty);
    if (!paced.due) {
      return targetFps;
    }
    this.nextFrameDeadlineMs = paced.nextDeadlineMs;

    const maxDt = targetFps <= 6 ? 0.35 : targetFps <= 15 ? 0.2 : targetFps <= 24 ? 0.12 : 0.06;
    const dt = this.lastTickMs > 0 ? clamp((nowMs - this.lastTickMs) / 1000, 0.001, maxDt) : 1 / 60;
    this.lastTickMs = nowMs;
    this.elapsedSeconds += dt;
    this.dirty = false;

    const isTransitioning = this.transitionDurationMs > 0 && !!this.fromUniforms && !!this.targetUniforms;
    if (isTransitioning && this.fromUniforms && this.targetUniforms) {
      const progress = clamp((nowMs - this.transitionStartMs) / this.transitionDurationMs, 0, 1);
      this.currentUniforms = interpolateUniformsInto(
        this.interpScratch,
        this.fromUniforms,
        this.targetUniforms,
        progress,
      );
      this.atmoFboDirty = true;
      this.cloudFboDirty = true;
      this.atmoPaletteDirty = true;
      this.cloudPaletteDirty = true;
      if (progress >= 1) {
        this.transitionDurationMs = 0;
      }
    } else {
      this.currentUniforms = this.targetUniforms;
    }

    if (this.lightningAge >= 0) {
      this.lightningAge += dt;
      this.atmoFboDirty = true;
      this.cloudFboDirty = true;
      if (this.lightningAge > 0.68) {
        this.lightningAge = -1;
      }
    }

    this.renderFrame(dt, nowMs);

    const nextUniforms = this.currentUniforms ?? this.targetUniforms;
    if (
      nextUniforms &&
      this.state &&
      (this.transitionDurationMs > 0 ||
        hasAtmosphereLayerContent(nextUniforms, this.state, this.lightningAge >= 0))
    ) {
      const nextParallaxActive =
        Boolean(this.prefs?.parallaxEnabled !== false && !this.reducedMotion && !this.paused) &&
        (Math.abs(this.targetParallaxX - this.parallaxX) > 0.002 ||
          Math.abs(this.targetParallaxY - this.parallaxY) > 0.002);
      return resolveAtmosphereTargetFps(nextUniforms, this.state, {
        windowFocused: sharedScheduler.isWindowFocused(),
        lightningActive: this.lightningAge >= 0,
        transitioning: this.transitionDurationMs > 0,
        kind: this.kind,
        layerMode: this.prefs?.layerMode ?? "both",
        performancePreset: this.prefs?.performancePreset ?? "balanced",
        fpsCap: this.prefs?.fpsCap ?? "auto",
        parallaxActive: nextParallaxActive,
      });
    }

    this.clearCanvasOnce();
    this.setCanvasIdleHidden(true);
    return 0;
  }

  private initWebGL(): void {
    try {
      const attrs: WebGLContextAttributes = {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: "low-power",
      };
      const gl =
        (this.canvas.getContext("webgl2", attrs) as WebGLRenderingContext | null) ??
        (this.canvas.getContext("webgl", attrs) as WebGLRenderingContext | null);
      if (!gl) return;

      const glInst = createGlInstancingApi(gl);
      if (!glInst) return;

      const atmoProgram = linkGlProgram(gl, ATMOSPHERE_VERTEX_SHADER, ATMOSPHERE_FRAGMENT_SHADER);
      const blitProgram = linkGlProgram(gl, BLIT_VERTEX_SHADER, BLIT_FRAGMENT_SHADER);
      const cloudProgram = linkGlProgram(gl, CLOUD_VERTEX_SHADER, CLOUD_FRAGMENT_SHADER);
      const starProgram = linkGlProgram(gl, GPU_STAR_VERTEX_SHADER, SPRITE_FRAGMENT_SHADER);
      const rainProgram = linkGlProgram(gl, GPU_RAIN_VERTEX_SHADER, RAIN_FRAGMENT_SHADER);
      const snowProgram = linkGlProgram(gl, GPU_SNOW_VERTEX_SHADER, SPRITE_FRAGMENT_SHADER);
      const spriteProgram = linkGlProgram(gl, INSTANCED_SPRITE_VERTEX_SHADER, SPRITE_FRAGMENT_SHADER);
      const dynamicProgram = linkGlProgram(gl, PARTICLE_VERTEX_SHADER, PARTICLE_FRAGMENT_SHADER);

      const quadBuffer = gl.createBuffer();
      const unitQuadBuffer = gl.createBuffer();
      const cloudInstBuffer = gl.createBuffer();
      const starInstBuffer = gl.createBuffer();
      const rainInstBuffer = gl.createBuffer();
      const snowInstBuffer = gl.createBuffer();
      const spriteInstBuffer = gl.createBuffer();
      const dynamicInstBuffer = gl.createBuffer();
      if (
        !quadBuffer ||
        !unitQuadBuffer ||
        !cloudInstBuffer ||
        !starInstBuffer ||
        !rainInstBuffer ||
        !snowInstBuffer ||
        !spriteInstBuffer ||
        !dynamicInstBuffer
      ) {
        return;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );

      gl.bindBuffer(gl.ARRAY_BUFFER, unitQuadBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
        gl.STATIC_DRAW,
      );

      gl.bindBuffer(gl.ARRAY_BUFFER, cloudInstBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.cloudInstData.byteLength, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, starInstBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.starInstData.byteLength, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, rainInstBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.rainInstData.byteLength, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, snowInstBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.snowInstData.byteLength, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, spriteInstBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.spriteInstData.byteLength, gl.STREAM_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, dynamicInstBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.dynamicInstData.byteLength, gl.STREAM_DRAW);

      // Upload 256x256 seamless RGBA noise texture once
      const noiseTex = gl.createTexture();
      if (!noiseTex) return;
      gl.bindTexture(gl.TEXTURE_2D, noiseTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        NOISE_TEX_SIZE,
        NOISE_TEX_SIZE,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        ensureSharedNoisePixels(),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

      // Upload 256x256 pre-baked particle sprite atlas once (linear without mipmaps so
      // narrow anisotropic sprites like window trails, lightning, and blossoms stay crisp)
      const spriteAtlasTex = gl.createTexture();
      if (!spriteAtlasTex) return;
      gl.bindTexture(gl.TEXTURE_2D, spriteAtlasTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        SPRITE_ATLAS_SIZE,
        SPRITE_ATLAS_SIZE,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        ensureSharedSpriteAtlasPixels(),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);

      const lookupUniforms = (prog: WebGLProgram, names: readonly string[]) => {
        const out: Record<string, WebGLUniformLocation | null> = {};
        for (const name of names) {
          out[name] = gl.getUniformLocation(prog, name);
        }
        return out;
      };

      this.atmoLocs = lookupUniforms(atmoProgram, [
        "u_noiseTex",
        "u_resolution",
        "u_time",
        "u_bgStart",
        "u_bgMid",
        "u_bgEnd",
        "u_glow",
        "u_beamColor",
        "u_horizonColor",
        "u_fogColor",
        "u_mistColor",
        "u_skyOpacity",
        "u_glowOpacity",
        "u_beamOpacity",
        "u_horizonOpacity",
        "u_mistOpacity",
        "u_fogOpacity",
        "u_auroraOpacity",
        "u_moonlightOpacity",
        "u_moonIllumination",
        "u_moonPos",
        "u_sunPos",
        "u_parallax",
        "u_windX",
        "u_isSandstorm",
        "u_isIndoor",
        "u_isUnderwater",
        "u_isVehicle",
        "u_isSpace",
        "u_isCanopy",
        "u_indoorWarmth",
        "u_rainbowOpacity",
        "u_eclipseStrength",
        "u_bloodMoon",
        "u_heatHaze",
        "u_daylight",
        "u_twilight",
        "u_night",
        "u_neonHaze",
        "u_cosmicNebula",
        "u_wildfireHaze",
        "u_frostGlass",
        "u_fireworkFlash",
        "u_fireworkPos",
        "u_fireworkColor",
        "u_lightningFlash",
        "u_lightningX",
        "u_backdropDarken",
        "u_fogQuality",
      ]);

      this.blitLocs = {
        u_tex: gl.getUniformLocation(blitProgram, "u_tex"),
        u_ySpan: gl.getUniformLocation(blitProgram, "u_ySpan"),
      };

      this.cloudLocs = lookupUniforms(cloudProgram, [
        "u_clientSize",
        "u_time",
        "u_cloudWindAccum",
        "u_cloudSizeScale",
        "u_cloudMaxW",
        "u_cloudMaxH",
        "u_cloudBaseAlpha",
        "u_ySpan",
        "u_atlas",
        "u_aspect",
        "u_cloudCore",
        "u_cloudEdge",
        "u_rimLight",
        "u_underGlow",
        "u_shadowTint",
        "u_underGlowStrength",
        "u_detailStrength",
        "u_lightningFlash",
        "u_lightningX",
        "u_frontMask",
      ]);

      this.starLocs = lookupUniforms(starProgram, [
        "u_clientSize",
        "u_time",
        "u_starOpacity",
        "u_sizeScale",
        "u_spriteAtlas",
        "u_frontMask",
        "u_bgContrast",
      ]);

      this.rainLocs = lookupUniforms(rainProgram, [
        "u_clientSize",
        "u_rainFallAccum",
        "u_rainDriftAccum",
        "u_visibleDensity",
        "u_rainOpacity",
        "u_sizeScale",
        "u_verticalSpanScale",
        "u_angleCosSin",
        "u_colorA",
        "u_colorB",
        "u_frontMask",
        "u_bgContrast",
      ]);

      this.snowLocs = lookupUniforms(snowProgram, [
        "u_clientSize",
        "u_time",
        "u_snowWindAccum",
        "u_snowOpacity",
        "u_sizeScale",
        "u_colorA",
        "u_colorB",
        "u_spriteAtlas",
        "u_frontMask",
        "u_bgContrast",
      ]);

      this.spriteLocs = lookupUniforms(spriteProgram, [
        "u_clientSize",
        "u_spriteAtlas",
        "u_frontMask",
        "u_bgContrast",
      ]);

      this.dynamicLocs = lookupUniforms(dynamicProgram, [
        "u_clientSize",
        "u_noiseTex",
        "u_frontMask",
        "u_bgContrast",
      ]);

      this.gl = gl;
      this.glInst = glInst;
      this.atmoProgram = atmoProgram;
      this.blitProgram = blitProgram;
      this.cloudProgram = cloudProgram;
      this.starProgram = starProgram;
      this.rainProgram = rainProgram;
      this.snowProgram = snowProgram;
      this.spriteProgram = spriteProgram;
      this.dynamicProgram = dynamicProgram;
      this.quadBuffer = quadBuffer;
      this.unitQuadBuffer = unitQuadBuffer;
      this.cloudInstBuffer = cloudInstBuffer;
      this.starInstBuffer = starInstBuffer;
      this.rainInstBuffer = rainInstBuffer;
      this.snowInstBuffer = snowInstBuffer;
      this.spriteInstBuffer = spriteInstBuffer;
      this.dynamicInstBuffer = dynamicInstBuffer;
      this.noiseTex = noiseTex;
      this.spriteAtlasTex = spriteAtlasTex;

      // Bind static sampler slots once per program
      gl.useProgram(atmoProgram);
      gl.uniform1i(this.atmoLocs.u_noiseTex ?? null, 0);
      gl.useProgram(blitProgram);
      gl.uniform1i(this.blitLocs.u_tex, 0);
      gl.useProgram(cloudProgram);
      gl.uniform1i(this.cloudLocs.u_atlas ?? null, 0);
      gl.useProgram(starProgram);
      gl.uniform1i(this.starLocs.u_spriteAtlas ?? null, 0);
      gl.useProgram(snowProgram);
      gl.uniform1i(this.snowLocs.u_spriteAtlas ?? null, 0);
      gl.useProgram(spriteProgram);
      gl.uniform1i(this.spriteLocs.u_spriteAtlas ?? null, 0);
      gl.useProgram(dynamicProgram);
      gl.uniform1i(this.dynamicLocs.u_noiseTex ?? null, 0);

      // Build VAOs once for single-call pass binding
      if (glInst.hasVao) {
        this.atmoVao = this.buildSimpleQuadVao(gl, glInst, atmoProgram, quadBuffer);
        this.blitVao = this.buildSimpleQuadVao(gl, glInst, blitProgram, quadBuffer);
        this.cloudVao = this.buildInstancedVao(gl, glInst, cloudProgram, unitQuadBuffer, cloudInstBuffer, CLOUD_INST_FLOATS, [
          { name: "a_cloudGeom", size: 4, offsetFloats: 0 },
          { name: "a_cloudMotion", size: 4, offsetFloats: 4 },
          { name: "a_cloudUv", size: 4, offsetFloats: 8 },
          { name: "a_cloudOp", size: 1, offsetFloats: 12 },
        ]);
        this.starVao = this.buildInstancedVao(gl, glInst, starProgram, unitQuadBuffer, starInstBuffer, STAR_INST_FLOATS, [
          { name: "a_starPos", size: 4, offsetFloats: 0 },
          { name: "a_starAnim", size: 4, offsetFloats: 4 },
          { name: "a_starCore", size: 4, offsetFloats: 8 },
          { name: "a_starHalo", size: 4, offsetFloats: 12 },
        ]);
        this.rainVao = this.buildInstancedVao(gl, glInst, rainProgram, unitQuadBuffer, rainInstBuffer, RAIN_INST_FLOATS, [
          { name: "a_rainSeed", size: 4, offsetFloats: 0 },
          { name: "a_rainMeta", size: 3, offsetFloats: 4 },
        ]);
        this.snowVao = this.buildInstancedVao(gl, glInst, snowProgram, unitQuadBuffer, snowInstBuffer, SNOW_INST_FLOATS, [
          { name: "a_snowSeed", size: 4, offsetFloats: 0 },
          { name: "a_snowSway", size: 4, offsetFloats: 4 },
          { name: "a_snowOp", size: 1, offsetFloats: 8 },
        ]);
        this.spriteVao = this.buildInstancedVao(gl, glInst, spriteProgram, unitQuadBuffer, spriteInstBuffer, SPRITE_INST_FLOATS, [
          { name: "a_instPosSize", size: 4, offsetFloats: 0 },
          { name: "a_instMeta", size: 4, offsetFloats: 4 },
          { name: "a_instColorA", size: 4, offsetFloats: 8 },
          { name: "a_instColorB", size: 4, offsetFloats: 12 },
        ]);
        this.dynamicVao = this.buildInstancedVao(gl, glInst, dynamicProgram, unitQuadBuffer, dynamicInstBuffer, DYNAMIC_INST_FLOATS, [
          { name: "a_instPosSize", size: 4, offsetFloats: 0 },
          { name: "a_instMeta", size: 4, offsetFloats: 4 },
          { name: "a_instColorA", size: 4, offsetFloats: 8 },
          { name: "a_instColorB", size: 4, offsetFloats: 12 },
        ]);
        glInst.bindVertexArray(null);
      }
    } catch {
      this.gl = null;
      this.glInst = null;
    }
  }

  private buildSimpleQuadVao(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    program: WebGLProgram,
    quadBuffer: WebGLBuffer,
  ): WebGLVertexArrayObject | null {
    const vao = glInst.createVertexArray();
    if (!vao) return null;
    glInst.bindVertexArray(vao);
    const loc = gl.getAttribLocation(program, "a_pos");
    if (loc >= 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      glInst.vertexAttribDivisor(loc, 0);
    }
    glInst.bindVertexArray(null);
    return vao;
  }

  private buildInstancedVao(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    program: WebGLProgram,
    unitQuadBuffer: WebGLBuffer,
    instBuffer: WebGLBuffer,
    strideFloats: number,
    fields: ReadonlyArray<{ name: string; size: number; offsetFloats: number }>,
  ): WebGLVertexArrayObject | null {
    const vao = glInst.createVertexArray();
    if (!vao) return null;
    glInst.bindVertexArray(vao);

    const quadLoc = gl.getAttribLocation(program, "a_quad");
    if (quadLoc >= 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, unitQuadBuffer);
      gl.enableVertexAttribArray(quadLoc);
      gl.vertexAttribPointer(quadLoc, 2, gl.FLOAT, false, 0, 0);
      glInst.vertexAttribDivisor(quadLoc, 0);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, instBuffer);
    const strideBytes = strideFloats * 4;
    for (let i = 0; i < fields.length; i += 1) {
      const f = fields[i];
      const loc = gl.getAttribLocation(program, f.name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, f.size, gl.FLOAT, false, strideBytes, f.offsetFloats * 4);
        glInst.vertexAttribDivisor(loc, 1);
      }
    }

    glInst.bindVertexArray(null);
    return vao;
  }

  private bindInstancedAttribsFallback(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    program: WebGLProgram,
    instBuffer: WebGLBuffer,
    strideFloats: number,
    fields: ReadonlyArray<{ name: string; size: number; offsetFloats: number }>,
  ): void {
    for (let i = 0; i < 6; i += 1) {
      gl.disableVertexAttribArray(i);
      glInst.vertexAttribDivisor(i, 0);
    }
    const quadLoc = gl.getAttribLocation(program, "a_quad");
    if (quadLoc >= 0 && this.unitQuadBuffer) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.unitQuadBuffer);
      gl.enableVertexAttribArray(quadLoc);
      gl.vertexAttribPointer(quadLoc, 2, gl.FLOAT, false, 0, 0);
      glInst.vertexAttribDivisor(quadLoc, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuffer);
    const strideBytes = strideFloats * 4;
    for (let i = 0; i < fields.length; i += 1) {
      const f = fields[i];
      const loc = gl.getAttribLocation(program, f.name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, f.size, gl.FLOAT, false, strideBytes, f.offsetFloats * 4);
        glInst.vertexAttribDivisor(loc, 1);
      }
    }
  }

  private ensureFramebuffer(
    gl: WebGLRenderingContext,
    existingFbo: WebGLFramebuffer | null,
    existingTex: WebGLTexture | null,
    curW: number,
    curH: number,
    targetW: number,
    targetH: number,
  ): { fbo: WebGLFramebuffer; tex: WebGLTexture; recreated: boolean } | null {
    if (existingFbo && existingTex && curW === targetW && curH === targetH) {
      return { fbo: existingFbo, tex: existingTex, recreated: false };
    }

    if (existingTex) gl.deleteTexture(existingTex);
    if (existingFbo) gl.deleteFramebuffer(existingFbo);

    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, targetW, targetH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);

    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);
      return null;
    }

    return { fbo, tex, recreated: true };
  }

  private ensureAtmosphereFbo(gl: WebGLRenderingContext, targetW: number, targetH: number): boolean {
    const res = this.ensureFramebuffer(
      gl,
      this.atmoFbo,
      this.atmoFboTex,
      this.atmoFboW,
      this.atmoFboH,
      targetW,
      targetH,
    );
    if (!res) {
      this.atmoFbo = null;
      this.atmoFboTex = null;
      return false;
    }
    this.atmoFbo = res.fbo;
    this.atmoFboTex = res.tex;
    this.atmoFboW = targetW;
    this.atmoFboH = targetH;
    if (res.recreated) this.atmoFboDirty = true;
    return true;
  }

  private ensureCloudFbo(gl: WebGLRenderingContext, targetW: number, targetH: number): boolean {
    const res = this.ensureFramebuffer(
      gl,
      this.cloudFbo,
      this.cloudFboTex,
      this.cloudFboW,
      this.cloudFboH,
      targetW,
      targetH,
    );
    if (!res) {
      this.cloudFbo = null;
      this.cloudFboTex = null;
      return false;
    }
    this.cloudFbo = res.fbo;
    this.cloudFboTex = res.tex;
    this.cloudFboW = targetW;
    this.cloudFboH = targetH;
    if (res.recreated) this.cloudFboDirty = true;
    return true;
  }

  private ensureCloudAtlasTexture(gl: WebGLRenderingContext): boolean {
    if (this.cloudAtlasUploaded && this.cloudAtlasTex) return true;
    const atlasPixels = ensureSharedCloudAtlas();
    if (!atlasPixels) return false;

    const tex = gl.createTexture();
    if (!tex) return false;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      ATLAS_SIZE,
      ATLAS_SIZE,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      atlasPixels,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);

    this.cloudAtlasTex = tex;
    this.cloudAtlasUploaded = true;
    return true;
  }

  private initScenePools(): void {
    const isFront = this.kind === "front";
    const layerSalt = isFront ? 1009 : 0;

    // Multi-depth billowing cloud instances (sorted back-to-front by depth)
    const cloudCount = isFront ? 8 : 18;
    for (let i = 0; i < cloudCount; i += 1) {
      const tier = i / Math.max(1, cloudCount - 1);
      const depth = clamp(0.15 + tier * 0.82, 0.1, 1);
      const row = (i + (isFront ? 1 : 0)) % 3;
      this.clouds.push({
        x: -0.16 + ((i * 0.61803398875 + poolHash(i, layerSalt + 1) * 0.24) % 1) * 1.28,
        baseY: (row === 0 ? -0.04 : row === 1 ? 0.02 : 0.08) + poolHash(i, layerSalt + 3) * 0.064,
        widthPx: (isFront ? 360 : 320) + depth * 170 + poolHash(i, layerSalt + 5) * 80,
        aspect: 0.48 + poolHash(i, layerSalt + 7) * 0.12,
        depth,
        spriteIndex: (i + (isFront ? 3 : 0)) % CLOUD_SOURCES.length,
        flipX: (i + (isFront ? 1 : 0)) % 2 === 1,
        speedFactor: 0.55 + depth * 0.65,
        bobAmp: 0.004 + depth * 0.005,
        bobPhase: poolHash(i, layerSalt + 9) * Math.PI * 2,
        opacityScale: 0.68 + depth * 0.28,
      });
    }

    // Chromatic night stars with blackbody color diversity
    const starPalettes: ReadonlyArray<readonly [readonly [number, number, number], readonly [number, number, number]]> = [
      [[1.0, 0.99, 0.98], [0.68, 0.82, 1.0]],
      [[1.0, 0.97, 0.90], [0.98, 0.82, 0.58]],
      [[0.96, 0.98, 1.0], [0.54, 0.74, 1.0]],
      [[1.0, 0.94, 0.88], [0.96, 0.68, 0.56]],
    ];
    const starCount = isFront ? 28 : 88;
    for (let i = 0; i < starCount; i += 1) {
      const seed = i + (isFront ? 97 : 11);
      const pal = starPalettes[seed % starPalettes.length];
      const bright = seed % 7 === 0;
      this.stars.push({
        x: 0.02 + poolHash(i, layerSalt + 11) * 0.96,
        y: 0.02 + poolHash(i, layerSalt + 13) * 0.62,
        sizePx: bright
          ? 7.5 + poolHash(i, layerSalt + 15) * 4.2
          : 3.2 + poolHash(i, layerSalt + 17) * 4.0,
        twinkleFreq: 1.1 + poolHash(i, layerSalt + 18) * 2.7,
        phase: poolHash(i, layerSalt + 20) * Math.PI * 2,
        spikes: bright ? 0.85 : 0.0,
        coreRgb: pal[0],
        haloRgb: pal[1],
        opacity: bright ? 0.96 : 0.52 + poolHash(i, layerSalt + 21) * 0.40,
      });
    }

    // 3-depth parallax gradient raindrops
    const rainCount = isFront ? 78 : 136;
    for (let i = 0; i < rainCount; i += 1) {
      const depth = poolHash(i, layerSalt + 19);
      this.rainDrops.push({
        x: (i * 0.61803398875 + poolHash(i, layerSalt + 23) * 0.28) % 1,
        y: poolHash(i, layerSalt + 29),
        lengthPx: (isFront ? 36 : 22) + depth * (isFront ? 42 : 28),
        widthPx: (isFront ? 3.2 : 2.3) + depth * 1.6,
        speed: (isFront ? 1.18 : 0.88) + depth * 0.62,
        depth,
        threshold: (i + 0.5) / rainCount,
      });
    }

    // Expanding ground water ripples
    const rippleCount = isFront ? 14 : 24;
    for (let i = 0; i < rippleCount; i += 1) {
      this.ripples.push({
        x: 0.03 + ((i * 0.61803398875 + poolHash(i, layerSalt + 31) * 0.24) % 1) * 0.94,
        y: 0.85 + poolHash(i, layerSalt + 37) * 0.14,
        age: poolHash(i, layerSalt + 41) * 0.95,
        duration: 0.75 + poolHash(i, layerSalt + 43) * 0.45,
        sizePx: (isFront ? 22 : 15) + poolHash(i, layerSalt + 47) * 16,
        threshold: (i + 0.5) / rippleCount,
      });
    }

    // Parabolic splash crowns + leaping micro-droplets
    const splashCount = isFront ? 12 : 20;
    for (let i = 0; i < splashCount; i += 1) {
      this.splashes.push({
        x: 0.04 + ((i * 0.61803398875 + poolHash(i, layerSalt + 53) * 0.24) % 1) * 0.92,
        y: 0.86 + poolHash(i, layerSalt + 59) * 0.13,
        age: poolHash(i, layerSalt + 61) * 0.7,
        duration: 0.52 + poolHash(i, layerSalt + 67) * 0.32,
        sizePx: (isFront ? 18 : 13) + poolHash(i, layerSalt + 71) * 10,
        threshold: (i + 0.5) / splashCount,
      });
    }

    // Sparse, intermittent progressive wind-gust wisps (only active during strong wind/storm/sandstorm)
    const gustCount = isFront ? 2 : 4;
    for (let i = 0; i < gustCount; i += 1) {
      const duration = 1.2 + poolHash(i, layerSalt + 97) * 0.75;
      const cooldown = 2.4 + poolHash(i, layerSalt + 101) * 3.2;
      this.windGusts.push({
        x: 0.14 + poolHash(i, layerSalt + 73) * 0.72,
        y: 0.14 + poolHash(i, layerSalt + 79) * 0.68,
        widthPx: 240 + poolHash(i, layerSalt + 83) * 180,
        heightPx: 16 + poolHash(i, layerSalt + 89) * 12,
        age: -poolHash(i, layerSalt + 105) * cooldown,
        duration,
        cooldown,
        curveFlip: i % 2 === 0 ? 1 : -1,
        opacity: 0.09 + poolHash(i, layerSalt + 103) * 0.07,
      });
    }

    // Multi-depth bokeh & 6-point crystalline snowflakes
    const snowCount = isFront ? 58 : 98;
    for (let i = 0; i < snowCount; i += 1) {
      const depth = poolHash(i, layerSalt + 107);
      const isCrystal = depth > 0.62 && (isFront || i % 2 === 0);
      this.snowFlakes.push({
        x: (i * 0.61803398875 + poolHash(i, layerSalt + 109) * 0.28) % 1,
        y: poolHash(i, layerSalt + 113),
        sizePx: isCrystal
          ? (isFront ? 11 : 8.5) + depth * 6.5
          : (isFront ? 5.5 : 4.0) + depth * 5.2,
        speedY: 0.038 + depth * 0.058,
        swayAmp: 0.014 + depth * 0.024,
        swayFreq: 0.9 + poolHash(i, layerSalt + 127) * 1.8,
        phase: poolHash(i, layerSalt + 131) * Math.PI * 2,
        crystalParam: isCrystal ? 0.58 + (i % 7) * 0.06 : 0.2,
        opacity: 0.42 + depth * 0.52,
      });
    }

    // Secondary phenomena & mote pool
    const phenomCount = isFront ? 34 : 58;
    for (let i = 0; i < phenomCount; i += 1) {
      this.phenomenonParticles.push({
        x: (i * 0.61803398875 + poolHash(i, layerSalt + 137) * 0.28) % 1,
        y: poolHash(i, layerSalt + 139),
        sizePx: 8 + poolHash(i, layerSalt + 149) * 10,
        speedX: 0.03 + poolHash(i, layerSalt + 151) * 0.05,
        speedY: 0.042 + poolHash(i, layerSalt + 157) * 0.06,
        phase: poolHash(i, layerSalt + 163) * Math.PI * 2,
        spinSpeed: 1.3 + poolHash(i, layerSalt + 167) * 2.8,
        opacity: 0.52 + poolHash(i, layerSalt + 173) * 0.45,
      });
    }

    // Refractive indoor windowpane droplets + trails
    const dropletCount = isFront ? 32 : 16;
    for (let i = 0; i < dropletCount; i += 1) {
      this.windowDroplets.push({
        x: 0.03 + ((i * 0.61803398875 + poolHash(i, layerSalt + 179) * 0.24) % 1) * 0.94,
        y: poolHash(i, layerSalt + 181),
        radiusPx: (isFront ? 4.2 : 3.2) + poolHash(i, layerSalt + 191) * 4.8,
        trailLengthPx: 28 + poolHash(i, layerSalt + 193) * 52,
        speed: 0.028 + poolHash(i, layerSalt + 197) * 0.042,
        pauseTimer: poolHash(i, layerSalt + 199) * 2.6,
        phase: poolHash(i, layerSalt + 211) * Math.PI * 2,
        opacity: 0.48 + poolHash(i, layerSalt + 223) * 0.42,
      });
    }
  }

  private generateLightningBolt(startX: number, clientW = 1280): void {
    const profile = resolveViewportFxProfile(clientW, clientW);
    this.lightningSegments = [];
    let x = startX;
    let y = -0.02;
    const steps = 15;
    for (let i = 0; i < steps; i += 1) {
      const nextY = y + (0.74 / steps) * (0.78 + Math.random() * 0.45);
      const nextX = clamp(
        x + (Math.random() - 0.5) * 0.085 * profile.lightningSpreadScale,
        0.06,
        0.94,
      );
      this.lightningSegments.push({
        x1: x,
        y1: y,
        x2: nextX,
        y2: nextY,
        halfWidthPx: (14 - (i / steps) * 5.5) * profile.lightningWidthScale,
        alpha: 0.98,
      });

      if (i > 1 && i < steps - 2 && Math.random() < 0.48) {
        let bx = nextX;
        let by = nextY;
        const dir = Math.random() < 0.5 ? -1 : 1;
        for (let b = 0; b < 4; b += 1) {
          const nbx = clamp(
            bx + dir * (0.018 + Math.random() * 0.036) * profile.lightningSpreadScale,
            0.02,
            0.98,
          );
          const nby = by + 0.042 + Math.random() * 0.032;
          this.lightningSegments.push({
            x1: bx,
            y1: by,
            x2: nbx,
            y2: nby,
            halfWidthPx: (7.5 - b * 1.2) * profile.lightningWidthScale,
            alpha: 0.72 - b * 0.13,
          });
          bx = nbx;
          by = nby;
        }
      }
      x = nextX;
      y = nextY;
    }
  }

  private syncCloudStaticBuffer(gl: WebGLRenderingContext, activeCount: number, isBothFront: boolean): void {
    if (
      !this.cloudInstBuffer ||
      (this.uploadedCloudCount === activeCount && this.uploadedCloudIsBothFront === isBothFront)
    ) {
      return;
    }
    const poolCount = isBothFront ? Math.min(4, this.clouds.length) : this.clouds.length;
    const cellW = Math.floor(ATLAS_SIZE / ATLAS_COLS);
    const cellH = Math.floor(ATLAS_SIZE / ATLAS_ROWS);
    const buf = this.cloudInstData;

    for (let k = 0; k < activeCount; k += 1) {
      const c = this.clouds[sampledPoolIndex(k, activeCount, poolCount)];
      const col = c.spriteIndex % ATLAS_COLS;
      const row = Math.floor(c.spriteIndex / ATLAS_COLS);
      const uMin = (col * cellW + 14) / ATLAS_SIZE;
      const uMax = ((col + 1) * cellW - 14) / ATLAS_SIZE;
      const vMin = (row * cellH + 10) / ATLAS_SIZE;
      const vMax = ((row + 1) * cellH - 10) / ATLAS_SIZE;

      let o = k * CLOUD_INST_FLOATS;
      buf[o++] = c.x;
      buf[o++] = c.baseY;
      buf[o++] = c.widthPx;
      buf[o++] = c.aspect;
      buf[o++] = c.depth;
      buf[o++] = c.speedFactor;
      buf[o++] = c.bobAmp;
      buf[o++] = c.bobPhase;
      buf[o++] = c.flipX ? uMax : uMin;
      buf[o++] = vMin;
      buf[o++] = c.flipX ? uMin : uMax;
      buf[o++] = vMax;
      buf[o] = c.opacityScale;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudInstBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, activeCount * CLOUD_INST_FLOATS));
    this.uploadedCloudCount = activeCount;
    this.uploadedCloudIsBothFront = isBothFront;
  }

  private syncStarStaticBuffer(gl: WebGLRenderingContext, activeCount: number): void {
    if (!this.starInstBuffer || this.uploadedStarCount === activeCount) return;
    const buf = this.starInstData;
    for (let k = 0; k < activeCount; k += 1) {
      const s = this.stars[sampledPoolIndex(k, activeCount, this.stars.length)];
      let o = k * STAR_INST_FLOATS;
      buf[o++] = s.x;
      buf[o++] = s.y;
      buf[o++] = s.sizePx;
      buf[o++] = s.opacity;
      buf[o++] = s.twinkleFreq;
      buf[o++] = s.phase;
      buf[o++] = s.spikes > 0.2 ? SPRITE_CELL.STAR_SPIKE : SPRITE_CELL.STAR_PLAIN;
      buf[o++] = 0;
      buf[o++] = s.coreRgb[0];
      buf[o++] = s.coreRgb[1];
      buf[o++] = s.coreRgb[2];
      buf[o++] = 1;
      buf[o++] = s.haloRgb[0];
      buf[o++] = s.haloRgb[1];
      buf[o++] = s.haloRgb[2];
      buf[o] = 1;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starInstBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, activeCount * STAR_INST_FLOATS));
    this.uploadedStarCount = activeCount;
  }

  private syncRainStaticBuffer(gl: WebGLRenderingContext, activeCount: number): void {
    if (!this.rainInstBuffer || this.uploadedRainCount === activeCount) return;
    const buf = this.rainInstData;
    for (let k = 0; k < activeCount; k += 1) {
      const drop = this.rainDrops[sampledPoolIndex(k, activeCount, this.rainDrops.length)];
      let o = k * RAIN_INST_FLOATS;
      buf[o++] = drop.x;
      buf[o++] = drop.y;
      buf[o++] = drop.lengthPx;
      buf[o++] = drop.widthPx;
      buf[o++] = drop.speed;
      buf[o++] = drop.depth;
      buf[o] = drop.threshold;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rainInstBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, activeCount * RAIN_INST_FLOATS));
    this.uploadedRainCount = activeCount;
  }

  private syncSnowStaticBuffer(gl: WebGLRenderingContext, activeCount: number): void {
    if (!this.snowInstBuffer || this.uploadedSnowCount === activeCount) return;
    const buf = this.snowInstData;
    for (let k = 0; k < activeCount; k += 1) {
      const f = this.snowFlakes[sampledPoolIndex(k, activeCount, this.snowFlakes.length)];
      let o = k * SNOW_INST_FLOATS;
      buf[o++] = f.x;
      buf[o++] = f.y;
      buf[o++] = f.sizePx;
      buf[o++] = f.speedY;
      buf[o++] = f.swayAmp;
      buf[o++] = f.swayFreq;
      buf[o++] = f.phase;
      buf[o++] = f.crystalParam;
      buf[o] = f.opacity;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.snowInstBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, activeCount * SNOW_INST_FLOATS));
    this.uploadedSnowCount = activeCount;
  }

  private renderFrame(dt: number, nowMs = performance.now()): void {
    const u = this.currentUniforms;
    if (!u || !this.state) return;

    const clientW = this.cachedClientW || this.root.clientWidth || window.innerWidth || 1;
    const clientH = this.cachedClientH || this.root.clientHeight || window.innerHeight || 1;
    if (clientW < 2 || clientH < 2) return;
    if (this.cachedClientW <= 0) this.cachedClientW = clientW;
    if (this.cachedClientH <= 0) this.cachedClientH = clientH;
    this.lastClientW = clientW;

    let fxProfile = this.cachedFxProfile;
    if (!fxProfile || this.cachedFxProfileW !== clientW || this.cachedFxProfileH !== clientH) {
      fxProfile = resolveViewportFxProfile(clientW, clientH);
      this.cachedFxProfile = fxProfile;
      this.cachedFxProfileW = clientW;
      this.cachedFxProfileH = clientH;
    }

    if (!this.gl || !this.glInst) {
      this.renderHeadlessFallback(u, clientW, clientH);
      return;
    }

    const gl = this.gl;
    const glInst = this.glInst;
    const perf = resolveAtmospherePerformanceProfile(this.prefs?.performancePreset ?? "balanced");

    // Step smooth parallax damping once per rendered frame
    const allowParallax = Boolean(this.prefs?.parallaxEnabled !== false && !this.reducedMotion && !this.paused);
    const prevParallaxX = this.parallaxX;
    const prevParallaxY = this.parallaxY;
    if (allowParallax) {
      const damp = clamp(dt * 4.8, 0.04, 0.25);
      this.parallaxX += (this.targetParallaxX - this.parallaxX) * damp;
      this.parallaxY += (this.targetParallaxY - this.parallaxY) * damp;
      if (Math.abs(this.targetParallaxX - this.parallaxX) < 0.0005) this.parallaxX = this.targetParallaxX;
      if (Math.abs(this.targetParallaxY - this.parallaxY) < 0.0005) this.parallaxY = this.targetParallaxY;
    } else {
      this.parallaxX *= 0.8;
      this.parallaxY *= 0.8;
      if (Math.abs(this.parallaxX) < 0.0005) this.parallaxX = 0;
      if (Math.abs(this.parallaxY) < 0.0005) this.parallaxY = 0;
    }
    const parallaxMoved =
      Math.abs(this.parallaxX - prevParallaxX) > 0.0004 ||
      Math.abs(this.parallaxY - prevParallaxY) > 0.0004;

    const isBack = this.kind === "back";
    const dpr = Math.min(window.devicePixelRatio || 1, isBack ? perf.maxBackDpr : perf.maxFrontDpr);
    const maxMainPixels = isBack ? perf.maxBackPixels : perf.maxFrontPixels;
    const mainBudget = Math.sqrt(maxMainPixels / Math.max(1, clientW * clientH));
    const effDpr = Math.min(dpr, mainBudget);
    const mainW = Math.max(1, Math.floor(clientW * effDpr));
    const mainH = Math.max(1, Math.floor(clientH * effDpr));

    if (this.canvas.width !== mainW || this.canvas.height !== mainH) {
      this.canvas.width = mainW;
      this.canvas.height = mainH;
    }

    const lightningFlicker = evaluateLightningFlicker(this.lightningAge);
    const frontMaskFlag = this.kind === "front" ? 1 : 0;
    const isTransitioning = this.transitionDurationMs > 0;

    // PASS 1: Volumetric sky / aurora / god-rays / noise-LUT fog into cached offscreen FBO.
    // Re-rendered only when dirty, during lightning/transitions, when parallax shifts, or at
    // the throttled FBO cadence (0.5 FPS for static clear skies, 6-15 FPS for animated fog/aurora).
    let atmoFboReady = false;
    if (u.renderAtmosphereShader) {
      const fboScale = Math.min(0.48, Math.sqrt(perf.atmoFboMaxPixels / Math.max(1, clientW * clientH)));
      const fboW = Math.max(64, Math.floor(clientW * fboScale));
      const fboH = Math.max(64, Math.floor(clientH * fboScale));
      atmoFboReady = this.ensureAtmosphereFbo(gl, fboW, fboH);

      if (atmoFboReady && this.atmoFbo) {
        const atmoAnimated = isAtmosphereTimeAnimated(u);
        const atmoTargetFps = parallaxMoved
          ? Math.max(perf.atmoFboFps, 20)
          : atmoAnimated
            ? perf.atmoFboFps
            : 0.5;
        const forceAtmo = this.atmoFboDirty || lightningFlicker > 0.005 || isTransitioning;
        if (shouldRefreshOffscreenFbo(nowMs, this.lastAtmoRenderMs, atmoTargetFps, forceAtmo)) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.atmoFbo);
          gl.viewport(0, 0, fboW, fboH);
          gl.disable(gl.BLEND);
          this.drawAtmosphereFullscreen(gl, glInst, u, fboW, fboH, lightningFlicker, fxProfile, perf);
          this.atmoFboDirty = false;
          this.lastAtmoRenderMs = nowMs;
        }
      }
    }

    // PASS 2 (pre-pass): Render soft overlapping clouds into cached top-band FBO.
    // Clouds drift slowly (~0.15 px/frame), so refreshing the FBO at 8-20 FPS cuts cloud
    // overdraw by 3x-7x while intermediate frames blit the cached texture cleanly.
    const hasClouds =
      u.cloudOpacity > 0.005 &&
      u.isUnderground < 0.5 &&
      Boolean(this.cloudProgram && this.cloudInstBuffer && this.ensureCloudAtlasTexture(gl) && this.cloudAtlasTex);
    let cloudFboReady = false;
    if (hasClouds) {
      if (dt > 0) {
        this.cloudWindAccum += u.windVelocityX * 0.0085 * dt;
      }
      const cFboW = Math.max(64, Math.floor(mainW * perf.cloudFboScale));
      const cFboH = Math.max(48, Math.floor(mainH * perf.cloudFboScale * CLOUD_FBO_Y_SPAN));
      cloudFboReady = this.ensureCloudFbo(gl, cFboW, cFboH);
      if (cloudFboReady && this.cloudFbo) {
        const forceCloud = this.cloudFboDirty || lightningFlicker > 0.005 || isTransitioning;
        if (shouldRefreshOffscreenFbo(nowMs, this.lastCloudRenderMs, perf.cloudFboFps, forceCloud)) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.cloudFbo);
          gl.viewport(0, 0, cFboW, cFboH);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          this.drawCloudsInstanced(gl, glInst, u, clientW, clientH, lightningFlicker, frontMaskFlag, fxProfile, CLOUD_FBO_Y_SPAN, perf);
          this.cloudFboDirty = false;
          this.lastCloudRenderMs = nowMs;
        }
      }
    }

    // Bind main backbuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, mainW, mainH);

    // Blit Pass 1 with blending DISABLED (pure framebuffer write, skips destination reads)
    if (u.renderAtmosphereShader) {
      gl.disable(gl.BLEND);
      if (atmoFboReady && this.atmoFboTex && this.blitProgram) {
        this.drawBlit(gl, glInst, this.atmoFboTex, 1.0);
      } else {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        this.drawAtmosphereFullscreen(gl, glInst, u, mainW, mainH, lightningFlicker, fxProfile, perf);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    // Pre-cloud celestial pass: GPU-animated stars + 1 dynamic lunar disc sit behind the cloud deck
    if (u.starOpacity > 0.005) {
      this.drawStarsGpu(gl, glInst, u, clientW, clientH, frontMaskFlag, fxProfile, perf);
    }
    if (u.moonlightOpacity > 0.005) {
      this.dynamicInstanceCount = 0;
      this.emitMoon(u, fxProfile);
      if (this.dynamicInstanceCount > 0) {
        this.flushDynamicParticles(gl, glInst, clientW, clientH, frontMaskFlag, u.backdropBoost);
      }
    }

    // Composite clouds onto main canvas (either 1 cheap top-band blit or direct fallback)
    if (hasClouds) {
      if (cloudFboReady && this.cloudFboTex && this.blitProgram) {
        this.drawBlit(gl, glInst, this.cloudFboTex, CLOUD_FBO_Y_SPAN);
      } else {
        this.drawCloudsInstanced(gl, glInst, u, clientW, clientH, lightningFlicker, frontMaskFlag, fxProfile, 1.0, perf);
      }
    }

    // PASS 3: Weather particles (GPU-resident rain & snow + compact instanced sprites + dynamic ripples/splashes/gusts)
    this.renderWeatherParticles(gl, glInst, u, clientW, clientH, dt, lightningFlicker, frontMaskFlag, fxProfile, perf);
  }

  private drawBlit(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    texture: WebGLTexture,
    ySpan: number,
  ): void {
    if (!this.blitProgram || !this.quadBuffer) return;
    gl.useProgram(this.blitProgram);
    if (this.blitVao) {
      glInst.bindVertexArray(this.blitVao);
    } else {
      for (let i = 0; i < 6; i += 1) {
        gl.disableVertexAttribArray(i);
        glInst.vertexAttribDivisor(i, 0);
      }
      const posLoc = gl.getAttribLocation(this.blitProgram, "a_pos");
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1f(this.blitLocs.u_ySpan, ySpan);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (this.blitVao) glInst.bindVertexArray(null);
  }

  private drawAtmosphereFullscreen(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    u: AtmosphereUniforms,
    w: number,
    h: number,
    lightningFlicker: number,
    fxProfile: ViewportFxProfile,
    perf: AtmospherePerformanceProfile,
  ): void {
    if (!this.atmoProgram || !this.quadBuffer || !this.noiseTex) return;
    gl.useProgram(this.atmoProgram);
    if (this.atmoVao) {
      glInst.bindVertexArray(this.atmoVao);
    } else {
      for (let i = 0; i < 6; i += 1) {
        gl.disableVertexAttribArray(i);
        glInst.vertexAttribDivisor(i, 0);
      }
      const posLoc = gl.getAttribLocation(this.atmoProgram, "a_pos");
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);

    const moonX = clamp(u.moonPosX, 0.14, 0.86);
    const moonY = clamp(u.moonPosY, 0.10, fxProfile.moonY + 0.14);

    const loc = this.atmoLocs;
    gl.uniform2f(loc.u_resolution ?? null, w, h);
    gl.uniform1f(loc.u_time ?? null, this.elapsedSeconds);
    gl.uniform1f(loc.u_lightningFlash ?? null, lightningFlicker * (0.45 + u.flashOpacity));
    gl.uniform1f(loc.u_lightningX ?? null, this.lightningX);
    gl.uniform1f(loc.u_fireworkFlash ?? null, this.fireworkFlash);
    gl.uniform2f(loc.u_fireworkPos ?? null, this.fireworkFlashX, this.fireworkFlashY);
    gl.uniform3f(
      loc.u_fireworkColor ?? null,
      this.fireworkFlashColor[0],
      this.fireworkFlashColor[1],
      this.fireworkFlashColor[2],
    );
    gl.uniform2f(loc.u_moonPos ?? null, moonX, moonY);
    gl.uniform2f(loc.u_sunPos ?? null, u.sunPosX, u.sunPosY);
    gl.uniform2f(loc.u_parallax ?? null, this.parallaxX, this.parallaxY);
    gl.uniform1f(loc.u_fogQuality ?? null, perf.fogQuality);

    if (this.atmoPaletteDirty || this.atmoFboDirty) {
      gl.uniform4fv(loc.u_bgStart ?? null, u.bgStart);
      gl.uniform4fv(loc.u_bgMid ?? null, u.bgMid);
      gl.uniform4fv(loc.u_bgEnd ?? null, u.bgEnd);
      gl.uniform4fv(loc.u_glow ?? null, u.glow);
      gl.uniform4fv(loc.u_beamColor ?? null, u.beamColor);
      gl.uniform4fv(loc.u_horizonColor ?? null, u.horizonColor);
      gl.uniform4fv(loc.u_fogColor ?? null, u.fogColor);
      gl.uniform4fv(loc.u_mistColor ?? null, u.mistColor);
      gl.uniform1f(loc.u_skyOpacity ?? null, u.skyOpacity);
      gl.uniform1f(loc.u_glowOpacity ?? null, u.glowOpacity);
      gl.uniform1f(loc.u_beamOpacity ?? null, u.beamOpacity);
      gl.uniform1f(loc.u_horizonOpacity ?? null, u.horizonOpacity);
      gl.uniform1f(loc.u_mistOpacity ?? null, u.mistOpacity);
      gl.uniform1f(loc.u_fogOpacity ?? null, u.fogOpacity);
      gl.uniform1f(loc.u_auroraOpacity ?? null, u.auroraOpacity);
      gl.uniform1f(loc.u_moonlightOpacity ?? null, u.moonlightOpacity);
      gl.uniform1f(loc.u_moonIllumination ?? null, u.moonIllumination);
      gl.uniform1f(loc.u_windX ?? null, u.windVelocityX);
      gl.uniform1f(loc.u_isSandstorm ?? null, u.isSandstorm);
      gl.uniform1f(loc.u_isIndoor ?? null, u.isIndoor);
      gl.uniform1f(loc.u_isUnderwater ?? null, u.isUnderwater);
      gl.uniform1f(loc.u_isVehicle ?? null, u.isVehicle);
      gl.uniform1f(loc.u_isSpace ?? null, u.isSpace);
      gl.uniform1f(loc.u_isCanopy ?? null, u.isCanopy);
      gl.uniform1f(loc.u_indoorWarmth ?? null, u.indoorWarmth);
      gl.uniform1f(loc.u_rainbowOpacity ?? null, u.rainbowOpacity);
      gl.uniform1f(loc.u_eclipseStrength ?? null, u.eclipseStrength);
      gl.uniform1f(loc.u_bloodMoon ?? null, u.bloodMoon);
      gl.uniform1f(loc.u_heatHaze ?? null, u.heatHaze);
      gl.uniform1f(loc.u_daylight ?? null, u.daylight);
      gl.uniform1f(loc.u_twilight ?? null, u.twilight);
      gl.uniform1f(loc.u_night ?? null, u.night);
      gl.uniform1f(loc.u_neonHaze ?? null, u.neonHaze);
      gl.uniform1f(loc.u_cosmicNebula ?? null, u.cosmicNebula);
      gl.uniform1f(loc.u_wildfireHaze ?? null, u.wildfireHaze);
      gl.uniform1f(loc.u_frostGlass ?? null, u.frostGlass);
      gl.uniform1f(loc.u_backdropDarken ?? null, u.backdropDarken);
      this.atmoPaletteDirty = false;
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (this.atmoVao) glInst.bindVertexArray(null);
  }

  private drawCloudsInstanced(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    u: AtmosphereUniforms,
    clientW: number,
    clientH: number,
    lightningFlicker: number,
    frontMaskFlag: number,
    fxProfile: ViewportFxProfile,
    ySpan: number,
    perf: AtmospherePerformanceProfile,
  ): void {
    if (!this.cloudProgram || !this.cloudInstBuffer || !this.cloudAtlasTex) return;

    const isBothFront = this.kind === "front" && this.prefs?.layerMode === "both";
    const poolCount = isBothFront ? Math.min(4, this.clouds.length) : this.clouds.length;
    const activeCount = scaledPoolCount(poolCount, fxProfile.cloudCountScale * perf.cloudScale, isBothFront ? 2 : 5);
    if (activeCount <= 0) return;

    this.syncCloudStaticBuffer(gl, activeCount, isBothFront);

    const baseOpacityBoost = clamp(0.45 + u.cloudCore[3] * 0.85, 0.52, 0.98);
    const layerOpacityScale =
      fxProfile.cloudOpacityScale * (isBothFront && fxProfile.compact ? 0.78 : 1);
    const cloudBaseAlpha = u.cloudOpacity * baseOpacityBoost * layerOpacityScale;

    gl.useProgram(this.cloudProgram);
    if (this.cloudVao) {
      glInst.bindVertexArray(this.cloudVao);
    } else {
      this.bindInstancedAttribsFallback(gl, glInst, this.cloudProgram, this.cloudInstBuffer, CLOUD_INST_FLOATS, [
        { name: "a_cloudGeom", size: 4, offsetFloats: 0 },
        { name: "a_cloudMotion", size: 4, offsetFloats: 4 },
        { name: "a_cloudUv", size: 4, offsetFloats: 8 },
        { name: "a_cloudOp", size: 1, offsetFloats: 12 },
      ]);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.cloudAtlasTex);

    const loc = this.cloudLocs;
    gl.uniform2f(loc.u_clientSize ?? null, clientW, clientH);
    gl.uniform1f(loc.u_time ?? null, this.elapsedSeconds);
    gl.uniform1f(loc.u_cloudWindAccum ?? null, this.cloudWindAccum);
    gl.uniform1f(loc.u_cloudSizeScale ?? null, fxProfile.cloudSizeScale);
    gl.uniform1f(loc.u_cloudMaxW ?? null, fxProfile.cloudMaxWidthNorm);
    gl.uniform1f(loc.u_cloudMaxH ?? null, fxProfile.cloudMaxHeightNorm);
    gl.uniform1f(loc.u_cloudBaseAlpha ?? null, cloudBaseAlpha);
    gl.uniform1f(loc.u_ySpan ?? null, ySpan);
    gl.uniform1f(loc.u_aspect ?? null, clientW / Math.max(1, clientH));
    gl.uniform1f(loc.u_lightningFlash ?? null, lightningFlicker);
    gl.uniform1f(loc.u_lightningX ?? null, this.lightningX);
    gl.uniform1f(loc.u_frontMask ?? null, frontMaskFlag);

    if (this.cloudPaletteDirty) {
      gl.uniform4fv(loc.u_cloudCore ?? null, u.cloudCore);
      gl.uniform4fv(loc.u_cloudEdge ?? null, u.cloudEdge);
      gl.uniform4fv(loc.u_rimLight ?? null, u.cloudRimLight);
      gl.uniform4fv(loc.u_underGlow ?? null, u.cloudUnderGlow);
      gl.uniform4fv(loc.u_shadowTint ?? null, u.cloudShadowTint);
      gl.uniform1f(loc.u_underGlowStrength ?? null, u.cloudUnderGlowStrength);
      gl.uniform1f(loc.u_detailStrength ?? null, u.cloudDetailStrength);
      this.cloudPaletteDirty = false;
    }

    glInst.drawArraysInstanced(gl.TRIANGLES, 0, 6, activeCount);
    if (this.cloudVao) glInst.bindVertexArray(null);
  }

  private drawStarsGpu(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    u: AtmosphereUniforms,
    clientW: number,
    clientH: number,
    frontMaskFlag: number,
    fxProfile: ViewportFxProfile,
    perf: AtmospherePerformanceProfile,
  ): void {
    if (!this.starProgram || !this.starInstBuffer || !this.spriteAtlasTex) return;
    const starCount = scaledPoolCount(this.stars.length, fxProfile.particleCountScale * perf.particleScale, 12);
    if (starCount <= 0) return;

    this.syncStarStaticBuffer(gl, starCount);

    gl.useProgram(this.starProgram);
    if (this.starVao) {
      glInst.bindVertexArray(this.starVao);
    } else {
      this.bindInstancedAttribsFallback(gl, glInst, this.starProgram, this.starInstBuffer, STAR_INST_FLOATS, [
        { name: "a_starPos", size: 4, offsetFloats: 0 },
        { name: "a_starAnim", size: 4, offsetFloats: 4 },
        { name: "a_starCore", size: 4, offsetFloats: 8 },
        { name: "a_starHalo", size: 4, offsetFloats: 12 },
      ]);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.spriteAtlasTex);

    const loc = this.starLocs;
    gl.uniform2f(loc.u_clientSize ?? null, clientW, clientH);
    gl.uniform1f(loc.u_time ?? null, this.elapsedSeconds);
    gl.uniform1f(loc.u_starOpacity ?? null, u.starOpacity);
    gl.uniform1f(loc.u_sizeScale ?? null, Math.max(0.78, fxProfile.particleSizeScale));
    gl.uniform1f(loc.u_frontMask ?? null, frontMaskFlag);
    gl.uniform1f(loc.u_bgContrast ?? null, u.backdropBoost);

    glInst.drawArraysInstanced(gl.TRIANGLES, 0, 6, starCount);
    if (this.starVao) glInst.bindVertexArray(null);
  }

  private drawRainGpu(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    u: AtmosphereUniforms,
    clientW: number,
    clientH: number,
    dt: number,
    frontMaskFlag: number,
    fxProfile: ViewportFxProfile,
    isStorm: boolean,
    densityScale: number,
  ): void {
    if (!this.rainProgram || !this.rainInstBuffer || densityScale <= 0) return;
    const rainCount = scaledPoolCount(this.rainDrops.length, fxProfile.particleCountScale * densityScale, 14);
    if (rainCount <= 0) return;

    this.syncRainStaticBuffer(gl, rainCount);

    const fallAngleRad = (-u.windAngleDeg * Math.PI) / 180;
    const tanFallAngle = Math.tan(fallAngleRad);
    const fallVel = 1.12 / Math.max(0.52, u.rainSpeedScale);
    const visibleDensity = this.reducedMotion ? Math.min(u.rainDensity, 0.22) : u.rainDensity;
    const safeClientW = Math.max(1, clientW);
    const safeClientH = Math.max(1, clientH);
    const effectiveFallH = clamp(safeClientH, 560, 1080);

    const baseVyPx = fallVel * effectiveFallH;
    const baseVxPx = tanFallAngle * baseVyPx;
    if (dt > 0) {
      this.rainFallAccum += (baseVyPx / safeClientH) * dt;
      this.rainDriftAccum += (baseVxPx / safeClientW) * dt;
    }

    const quadAngleRad = Math.atan2(-baseVxPx, baseVyPx);

    gl.useProgram(this.rainProgram);
    if (this.rainVao) {
      glInst.bindVertexArray(this.rainVao);
    } else {
      this.bindInstancedAttribsFallback(gl, glInst, this.rainProgram, this.rainInstBuffer, RAIN_INST_FLOATS, [
        { name: "a_rainSeed", size: 4, offsetFloats: 0 },
        { name: "a_rainMeta", size: 3, offsetFloats: 4 },
      ]);
    }

    const loc = this.rainLocs;
    gl.uniform2f(loc.u_clientSize ?? null, clientW, clientH);
    gl.uniform1f(loc.u_rainFallAccum ?? null, this.rainFallAccum);
    gl.uniform1f(loc.u_rainDriftAccum ?? null, this.rainDriftAccum);
    gl.uniform1f(loc.u_visibleDensity ?? null, visibleDensity);
    gl.uniform1f(loc.u_rainOpacity ?? null, u.rainOpacity * (this.reducedMotion ? 0.35 : 1));
    gl.uniform1f(loc.u_sizeScale ?? null, fxProfile.particleSizeScale);
    gl.uniform1f(loc.u_verticalSpanScale ?? null, fxProfile.verticalSpanScale);
    gl.uniform2f(loc.u_angleCosSin ?? null, Math.cos(quadAngleRad), Math.sin(quadAngleRad));
    gl.uniform3f(loc.u_colorA ?? null, isStorm ? 0.72 : 0.66, isStorm ? 0.84 : 0.8, 1.0);
    gl.uniform3f(loc.u_colorB ?? null, 0.92, 0.97, 1.0);
    gl.uniform1f(loc.u_frontMask ?? null, frontMaskFlag);
    gl.uniform1f(loc.u_bgContrast ?? null, u.backdropBoost);

    glInst.drawArraysInstanced(gl.TRIANGLES, 0, 6, rainCount);
    if (this.rainVao) glInst.bindVertexArray(null);
  }

  private drawSnowGpu(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    u: AtmosphereUniforms,
    clientW: number,
    clientH: number,
    dt: number,
    frontMaskFlag: number,
    fxProfile: ViewportFxProfile,
    isNight: boolean,
    densityScale: number,
  ): void {
    if (!this.snowProgram || !this.snowInstBuffer || !this.spriteAtlasTex || densityScale <= 0) return;
    const baseCount = scaledPoolCount(this.snowFlakes.length, fxProfile.particleCountScale * densityScale, 12);
    const activeCount = this.reducedMotion ? Math.max(1, Math.floor(baseCount / 3)) : baseCount;
    if (activeCount <= 0) return;

    this.syncSnowStaticBuffer(gl, baseCount);
    if (dt > 0) {
      this.snowWindAccum += u.windVelocityX * 0.028 * dt;
    }

    gl.useProgram(this.snowProgram);
    if (this.snowVao) {
      glInst.bindVertexArray(this.snowVao);
    } else {
      this.bindInstancedAttribsFallback(gl, glInst, this.snowProgram, this.snowInstBuffer, SNOW_INST_FLOATS, [
        { name: "a_snowSeed", size: 4, offsetFloats: 0 },
        { name: "a_snowSway", size: 4, offsetFloats: 4 },
        { name: "a_snowOp", size: 1, offsetFloats: 8 },
      ]);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.spriteAtlasTex);

    const loc = this.snowLocs;
    gl.uniform2f(loc.u_clientSize ?? null, clientW, clientH);
    gl.uniform1f(loc.u_time ?? null, this.elapsedSeconds);
    gl.uniform1f(loc.u_snowWindAccum ?? null, this.snowWindAccum);
    gl.uniform1f(loc.u_snowOpacity ?? null, u.snowOpacity * (this.reducedMotion ? 0.35 : 1));
    gl.uniform1f(loc.u_sizeScale ?? null, fxProfile.particleSizeScale);
    gl.uniform3f(loc.u_colorA ?? null, isNight ? 0.9 : 0.99, isNight ? 0.95 : 0.995, 1.0);
    gl.uniform3f(loc.u_colorB ?? null, 0.74, 0.86, 1.0);
    gl.uniform1f(loc.u_frontMask ?? null, frontMaskFlag);
    gl.uniform1f(loc.u_bgContrast ?? null, u.backdropBoost);

    glInst.drawArraysInstanced(gl.TRIANGLES, 0, 6, activeCount);
    if (this.snowVao) glInst.bindVertexArray(null);
  }

  private pushSpriteInstance(
    cxNorm: number,
    cyNorm: number,
    halfWidthPx: number,
    halfHeightPx: number,
    angleRad: number,
    cellIdx: number,
    flags: number,
    extraRimAlpha: number,
    cAr: number,
    cAg: number,
    cAb: number,
    cAa: number,
    cBr: number,
    cBg: number,
    cBb: number,
  ): void {
    if (this.spriteInstanceCount >= MAX_SPRITE_INSTANCES) return;
    let o = this.spriteInstanceCount * SPRITE_INST_FLOATS;
    const buf = this.spriteInstData;
    buf[o++] = cxNorm;
    buf[o++] = cyNorm;
    buf[o++] = halfWidthPx;
    buf[o++] = halfHeightPx;
    buf[o++] = angleRad;
    buf[o++] = cellIdx;
    buf[o++] = flags;
    buf[o++] = extraRimAlpha;
    buf[o++] = cAr;
    buf[o++] = cAg;
    buf[o++] = cAb;
    buf[o++] = cAa;
    buf[o++] = cBr;
    buf[o++] = cBg;
    buf[o++] = cBb;
    buf[o] = cAa;
    this.spriteInstanceCount += 1;
  }

  private pushDynamicInstance(
    cxNorm: number,
    cyNorm: number,
    halfWidthPx: number,
    halfHeightPx: number,
    angleRad: number,
    kind: number,
    param: number,
    cAr: number,
    cAg: number,
    cAb: number,
    cAa: number,
    cBr: number,
    cBg: number,
    cBb: number,
    cBa: number,
  ): void {
    if (this.dynamicInstanceCount >= MAX_DYNAMIC_INSTANCES) return;
    let o = this.dynamicInstanceCount * DYNAMIC_INST_FLOATS;
    const buf = this.dynamicInstData;
    buf[o++] = cxNorm;
    buf[o++] = cyNorm;
    buf[o++] = halfWidthPx;
    buf[o++] = halfHeightPx;
    buf[o++] = angleRad;
    buf[o++] = kind;
    buf[o++] = param;
    buf[o++] = 0;
    buf[o++] = cAr;
    buf[o++] = cAg;
    buf[o++] = cAb;
    buf[o++] = cAa;
    buf[o++] = cBr;
    buf[o++] = cBg;
    buf[o++] = cBb;
    buf[o] = cBa;
    this.dynamicInstanceCount += 1;
  }

  private flushSprites(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    clientW: number,
    clientH: number,
    frontMaskFlag: number,
    bgContrast: number,
  ): void {
    if (
      !this.spriteProgram ||
      !this.spriteInstBuffer ||
      !this.spriteAtlasTex ||
      this.spriteInstanceCount === 0
    ) {
      return;
    }

    gl.useProgram(this.spriteProgram);
    if (this.spriteVao) {
      glInst.bindVertexArray(this.spriteVao);
    } else {
      this.bindInstancedAttribsFallback(gl, glInst, this.spriteProgram, this.spriteInstBuffer, SPRITE_INST_FLOATS, [
        { name: "a_instPosSize", size: 4, offsetFloats: 0 },
        { name: "a_instMeta", size: 4, offsetFloats: 4 },
        { name: "a_instColorA", size: 4, offsetFloats: 8 },
        { name: "a_instColorB", size: 4, offsetFloats: 12 },
      ]);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteInstBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.spriteInstData.byteLength, gl.STREAM_DRAW);
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      0,
      this.spriteInstData.subarray(0, this.spriteInstanceCount * SPRITE_INST_FLOATS),
    );

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.spriteAtlasTex);

    gl.uniform2f(this.spriteLocs.u_clientSize ?? null, clientW, clientH);
    gl.uniform1f(this.spriteLocs.u_frontMask ?? null, frontMaskFlag);
    gl.uniform1f(this.spriteLocs.u_bgContrast ?? null, bgContrast);

    glInst.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.spriteInstanceCount);
    if (this.spriteVao) glInst.bindVertexArray(null);
    this.spriteInstanceCount = 0;
  }

  private flushDynamicParticles(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    clientW: number,
    clientH: number,
    frontMaskFlag: number,
    bgContrast: number,
  ): void {
    if (!this.dynamicProgram || !this.dynamicInstBuffer || this.dynamicInstanceCount === 0) return;

    gl.useProgram(this.dynamicProgram);
    if (this.dynamicVao) {
      glInst.bindVertexArray(this.dynamicVao);
    } else {
      this.bindInstancedAttribsFallback(gl, glInst, this.dynamicProgram, this.dynamicInstBuffer, DYNAMIC_INST_FLOATS, [
        { name: "a_instPosSize", size: 4, offsetFloats: 0 },
        { name: "a_instMeta", size: 4, offsetFloats: 4 },
        { name: "a_instColorA", size: 4, offsetFloats: 8 },
        { name: "a_instColorB", size: 4, offsetFloats: 12 },
      ]);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynamicInstBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.dynamicInstData.byteLength, gl.STREAM_DRAW);
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      0,
      this.dynamicInstData.subarray(0, this.dynamicInstanceCount * DYNAMIC_INST_FLOATS),
    );

    if (this.noiseTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
    }

    gl.uniform2f(this.dynamicLocs.u_clientSize ?? null, clientW, clientH);
    gl.uniform1f(this.dynamicLocs.u_frontMask ?? null, frontMaskFlag);
    gl.uniform1f(this.dynamicLocs.u_bgContrast ?? null, bgContrast);

    glInst.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.dynamicInstanceCount);
    if (this.dynamicVao) glInst.bindVertexArray(null);
    this.dynamicInstanceCount = 0;
  }

  private emitMoon(u: AtmosphereUniforms, fxProfile: ViewportFxProfile): void {
    const discAlpha = clamp(u.moonlightOpacity * 1.65, 0, 0.96);
    const coronaAlpha = clamp(u.moonlightOpacity * (0.42 + 0.58 * u.moonIllumination), 0, 0.76);
    if (discAlpha < 0.01) return;

    const pxOff = this.parallaxX * 0.008;
    const pyOff = this.parallaxY * 0.006;
    const moonX = clamp(u.moonPosX, 0.14, 0.86) + pxOff;
    const moonY = clamp(u.moonPosY, 0.10, fxProfile.moonY + 0.14) + pyOff;
    const blood = clamp(u.bloodMoon, 0, 1);

    const discR = lerp(0.93, 0.96, blood);
    const discG = lerp(0.96, 0.34, blood);
    const discB = lerp(1.0, 0.24, blood);
    const corR = lerp(0.66, 0.86, blood);
    const corG = lerp(0.8, 0.18, blood);
    const corB = lerp(1.0, 0.16, blood);

    this.pushDynamicInstance(
      moonX,
      moonY,
      fxProfile.moonHalfSizePx,
      fxProfile.moonHalfSizePx,
      0,
      PARTICLE_KIND.MOON,
      blood > 0.5 ? 0.5 : u.moonPhaseFraction,
      discR,
      discG,
      discB,
      discAlpha,
      corR,
      corG,
      corB,
      coronaAlpha,
    );

    // Optional twin fantasy moon rendered smaller and offset along the night sky arc
    if (u.secondMoonEnabled > 0.5) {
      const m2X = clamp(moonX > 0.5 ? moonX - 0.18 : moonX + 0.18, 0.12, 0.88);
      const m2Y = clamp(moonY + 0.08, 0.12, 0.44);
      const m2Half = fxProfile.moonHalfSizePx * 0.58;
      this.pushDynamicInstance(
        m2X,
        m2Y,
        m2Half,
        m2Half,
        0,
        PARTICLE_KIND.MOON,
        u.secondMoonPhaseFraction,
        lerp(0.88, 0.94, blood),
        lerp(0.82, 0.42, blood),
        lerp(0.98, 0.34, blood),
        discAlpha * 0.88,
        lerp(0.72, 0.84, blood),
        lerp(0.58, 0.24, blood),
        lerp(0.96, 0.22, blood),
        coronaAlpha * 0.72,
      );
    }
  }

  private renderWeatherParticles(
    gl: WebGLRenderingContext,
    glInst: GlInstancingApi,
    u: AtmosphereUniforms,
    clientW: number,
    clientH: number,
    dt: number,
    lightningFlicker: number,
    frontMaskFlag: number,
    fxProfile: ViewportFxProfile,
    perf: AtmospherePerformanceProfile,
  ): void {
    if (!this.state) return;
    const condition: WeatherCondition = this.state.condition;
    const activePhenomena = getActivePhenomena(this.state);
    const phenomenon: WeatherPhenomenon = activePhenomena[0] ?? "none";
    const exposure: WeatherExposure = this.state.exposure ?? "outdoor";
    const isBackInBoth = this.kind === "back" && this.prefs?.layerMode === "both";
    const particleBudgetScale = perf.particleScale * (isBackInBoth ? perf.backParticleScaleInBoth : 1);

    if (this.fireworkFlash > 0.002 && dt > 0) {
      this.fireworkFlash = Math.max(0, this.fireworkFlash - dt * 2.4);
      this.atmoFboDirty = true;
    }

    this.spriteInstanceCount = 0;
    this.dynamicInstanceCount = 0;

    // 1. Subtle intermittent progressive wind-gust wisps (only during breezy/windy/storm/sandstorm weather)
    const windMag = Math.abs(u.windVelocityX);
    const showGusts =
      particleBudgetScale > 0 &&
      !this.reducedMotion &&
      exposure !== "underground" &&
      exposure !== "indoor" &&
      (condition === "storm" || phenomenon === "sandstorm" || windMag >= 0.95);
    if (showGusts) {
      const isSand = phenomenon === "sandstorm";
      const isStorm = condition === "storm";
      const gustBoost = isSand ? 1.0 : isStorm ? 0.82 : clamp((windMag - 0.85) * 0.9, 0.35, 0.75);
      const windSign = u.windVelocityX >= 0 ? 1 : -1;
      const cooldownScale = isSand ? 0.55 : isStorm ? 0.75 : 1.15;
      const gustCount = scaledPoolCount(this.windGusts.length, fxProfile.particleCountScale, 1);
      for (let k = 0; k < gustCount; k += 1) {
        const g = this.windGusts[sampledPoolIndex(k, gustCount, this.windGusts.length)];
        if (dt > 0) {
          g.age += dt * (0.85 + windMag * 0.25);
          if (g.age > 0) {
            g.x += windSign * 0.055 * (0.7 + windMag * 0.35) * dt;
          }
          if (g.age >= g.duration) {
            g.age = -(g.cooldown * cooldownScale * (0.65 + Math.random() * 0.7));
            g.x = 0.16 + Math.random() * 0.68;
            g.y = 0.14 + Math.random() * 0.68;
            g.curveFlip = Math.random() < 0.5 ? 1 : -1;
          }
        }
        if (g.age <= 0) continue;
        const prog = clamp(g.age / g.duration, 0, 1);
        const gAlpha = clamp(g.opacity * gustBoost * (1 + 0.35 * u.backdropBoost), 0, 0.22);
        const tilt = windSign * -0.045;
        this.pushDynamicInstance(
          g.x,
          g.y,
          g.widthPx * 0.5 * fxProfile.streakWidthScale,
          g.heightPx * 0.5 * fxProfile.particleSizeScale * g.curveFlip,
          tilt,
          PARTICLE_KIND.WIND_GUST,
          windSign * prog,
          isSand ? 0.95 : 0.92,
          isSand ? 0.8 : 0.96,
          isSand ? 0.58 : 1.0,
          gAlpha,
          isSand ? 0.82 : 0.72,
          isSand ? 0.64 : 0.84,
          isSand ? 0.42 : 0.98,
          gAlpha,
        );
      }
    }

    // 2. GPU-resident raindrops + dynamic ripples & splashes
    if (particleBudgetScale > 0 && u.rainOpacity > 0.01 && u.rainDensity > 0.01 && exposure !== "underground") {
      this.drawRainGpu(
        gl,
        glInst,
        u,
        clientW,
        clientH,
        dt,
        frontMaskFlag,
        fxProfile,
        condition === "storm",
        particleBudgetScale,
      );

      if (!this.reducedMotion && perf.enableImpactParticles) {
        const visibleDensity = u.rainDensity;
        const rippleCount = scaledPoolCount(this.ripples.length, fxProfile.particleCountScale * particleBudgetScale, 4);
        for (let k = 0; k < rippleCount; k += 1) {
          const rp = this.ripples[sampledPoolIndex(k, rippleCount, this.ripples.length)];
          if (rp.threshold > visibleDensity) continue;
          if (dt > 0) {
            rp.age += dt;
            if (rp.age >= rp.duration) {
              rp.age = 0;
              rp.x = 0.03 + Math.random() * 0.94;
              rp.y = 0.85 + Math.random() * 0.14;
            }
          }
          const prog = clamp(rp.age / rp.duration, 0, 1);
          const fade = Math.sin(prog * Math.PI) * (1 - prog * 0.35);
          const rAlpha = clamp(u.rainOpacity * fade * 0.72, 0, 0.85);
          if (rAlpha < 0.01) continue;

          const rx = rp.sizePx * fxProfile.particleSizeScale * (0.45 + prog * 1.55);
          this.pushDynamicInstance(
            rp.x,
            rp.y,
            rx,
            rx * 0.38,
            0,
            PARTICLE_KIND.RIPPLE,
            prog,
            0.78,
            0.9,
            1.0,
            rAlpha,
            0.96,
            0.99,
            1.0,
            rAlpha,
          );
        }

        const splashCount = scaledPoolCount(this.splashes.length, fxProfile.particleCountScale * particleBudgetScale, 4);
        for (let k = 0; k < splashCount; k += 1) {
          const sp = this.splashes[sampledPoolIndex(k, splashCount, this.splashes.length)];
          if (sp.threshold > visibleDensity) continue;
          if (dt > 0) {
            sp.age += dt;
            if (sp.age >= sp.duration) {
              sp.age = 0;
              sp.x = 0.04 + Math.random() * 0.92;
              sp.y = 0.86 + Math.random() * 0.13;
            }
          }
          const prog = clamp(sp.age / sp.duration, 0, 1);
          if (prog > 0.72) continue;
          const fade = Math.sin((prog / 0.72) * Math.PI);
          const sAlpha = clamp(u.rainOpacity * fade * 0.88, 0, 0.95);
          if (sAlpha < 0.01) continue;

          this.pushDynamicInstance(
            sp.x,
            sp.y,
            sp.sizePx * 0.7 * fxProfile.particleSizeScale,
            sp.sizePx * 0.65 * fxProfile.particleSizeScale,
            0,
            PARTICLE_KIND.SPLASH,
            prog,
            0.84,
            0.93,
            1.0,
            sAlpha,
            1.0,
            1.0,
            1.0,
            sAlpha,
          );
        }
      }
    }

    // Flush dynamic SDF shapes (gusts + ripples + splashes)
    if (this.dynamicInstanceCount > 0) {
      this.flushDynamicParticles(gl, glInst, clientW, clientH, frontMaskFlag, u.backdropBoost);
    }

    // 3. Baked corner ice-fern frost sprites + GPU-resident bokeh & crystalline snowflakes
    if (u.snowOpacity > 0.01 && exposure !== "underground") {
      const renderFrostCorners =
        perf.enableFrostCorners && (this.kind === "back" || this.prefs?.layerMode !== "both");
      const frostAlpha = renderFrostCorners
        ? clamp(u.snowOpacity * (this.kind === "front" ? 0.34 : 0.40), 0, 0.46)
        : 0;
      if (frostAlpha > 0.02) {
        const frostScale = perf.preset === "performance" ? 0.78 : 1;
        const cornerW = fxProfile.frostCornerW * frostScale;
        const cornerH = fxProfile.frostCornerH * frostScale;
        // 4 corners using 2 pre-baked ice-fern variants + UV flip flags (zero per-frame noise!)
        this.pushSpriteInstance(0.02, 0.02, cornerW, cornerH, 0, SPRITE_CELL.FROST_CORNER_A, 0, 0, 0.9, 0.96, 1.0, frostAlpha, 0.74, 0.86, 1.0);
        this.pushSpriteInstance(0.98, 0.02, cornerW, cornerH, 0, SPRITE_CELL.FROST_CORNER_B, 1, 0, 0.9, 0.96, 1.0, frostAlpha, 0.74, 0.86, 1.0);
        this.pushSpriteInstance(0.02, 0.98, cornerW, cornerH, 0, SPRITE_CELL.FROST_CORNER_B, 2, 0, 0.9, 0.96, 1.0, frostAlpha, 0.74, 0.86, 1.0);
        this.pushSpriteInstance(0.98, 0.98, cornerW, cornerH, 0, SPRITE_CELL.FROST_CORNER_A, 3, 0, 0.9, 0.96, 1.0, frostAlpha, 0.74, 0.86, 1.0);
        this.flushSprites(gl, glInst, clientW, clientH, frontMaskFlag, u.backdropBoost);
      }

      if (particleBudgetScale > 0) {
        this.drawSnowGpu(
          gl,
          glInst,
          u,
          clientW,
          clientH,
          dt,
          frontMaskFlag,
          fxProfile,
          this.state.palette === "night",
          particleBudgetScale,
        );
      }
    }

    // 4. Sunlit golden bokeh motes / bioluminescent cavern spores
    if (particleBudgetScale > 0 && u.moteOpacity > 0.008 && phenomenon === "none") {
      const moteBaseCount = Math.min(34, this.phenomenonParticles.length);
      const moteCount = scaledPoolCount(moteBaseCount, fxProfile.particleCountScale * particleBudgetScale, 8);
      const isCavern = u.isUnderground > 0.5;
      for (let k = 0; k < moteCount; k += 1) {
        const m = this.phenomenonParticles[sampledPoolIndex(k, moteCount, moteBaseCount)];
        if (dt > 0) {
          m.x = (((m.x + Math.sin(this.elapsedSeconds * 0.42 + m.phase) * 0.01 * dt) % 1) + 1) % 1;
          m.y =
            (((m.y - 0.007 * dt + Math.cos(this.elapsedSeconds * 0.36 + m.phase) * 0.006 * dt) % 1) + 1) % 1;
        }
        const pulse = 0.52 + 0.48 * Math.sin(this.elapsedSeconds * 1.5 + m.phase);
        const mAlpha = clamp(u.moteOpacity * m.opacity * pulse * 2.8, 0, 0.78);
        if (mAlpha < 0.01) continue;

        const rPx = (4.5 + (m.sizePx - 8) * 0.65) * fxProfile.particleSizeScale;
        this.pushSpriteInstance(
          m.x,
          m.y,
          rPx,
          rPx,
          0,
          SPRITE_CELL.MOTE,
          0,
          0,
          isCavern ? 0.72 : 1.0,
          isCavern ? 0.96 : 0.97,
          isCavern ? 1.0 : 0.86,
          mAlpha,
          isCavern ? 0.28 : 1.0,
          isCavern ? 0.76 : 0.84,
          isCavern ? 0.88 : 0.54,
        );
      }
    }

    // 4b. Rising translucent air bubbles + nocturnal bioluminescent plankton when exposure === "underwater"
    if (particleBudgetScale > 0 && exposure === "underwater") {
      const bubbleCount = scaledPoolCount(34, fxProfile.particleCountScale * particleBudgetScale, 8);
      const pxOff = this.parallaxX * 0.015;
      const pyOff = this.parallaxY * 0.012;
      for (let k = 0; k < bubbleCount; k += 1) {
        const b = this.phenomenonParticles[sampledPoolIndex(k, bubbleCount, this.phenomenonParticles.length)];
        if (dt > 0) {
          b.y -= (0.045 + b.speedY * 0.85) * dt;
          b.x += Math.sin(this.elapsedSeconds * 1.9 + b.phase) * 0.018 * dt;
          if (b.y < -0.06) {
            b.y = 1.06;
            b.x = Math.random();
          }
          b.x = ((b.x % 1) + 1) % 1;
        }
        const rPx = (3.5 + (b.sizePx % 7)) * fxProfile.particleSizeScale;
        const alpha = clamp((0.28 + b.opacity * 0.48) * (1 - u.night * 0.25), 0.14, 0.76);
        this.pushSpriteInstance(
          b.x + pxOff,
          b.y + pyOff,
          rPx,
          rPx,
          0,
          SPRITE_CELL.BUBBLE,
          0,
          0,
          0.74,
          0.97,
          1.0,
          alpha,
          0.24,
          0.78,
          0.92,
        );
      }
      // At dusk/night, drifting bioluminescent plankton illuminates the deep current
      if (u.night > 0.22 || u.twilight > 0.45) {
        const bioStrength = clamp(Math.max(u.night, u.twilight * 0.55), 0, 1);
        const bioCount = scaledPoolCount(28, fxProfile.particleCountScale * particleBudgetScale, 8);
        for (let k = 0; k < bioCount; k += 1) {
          const idx = (k * 2 + 1) % this.phenomenonParticles.length;
          const p = this.phenomenonParticles[idx];
          const px = (((p.x + Math.sin(this.elapsedSeconds * 0.45 + p.phase) * 0.03) % 1) + 1) % 1;
          const py = (((p.y + Math.cos(this.elapsedSeconds * 0.38 + p.phase * 1.4) * 0.025) % 1) + 1) % 1;
          const pulse = 0.4 + 0.6 * Math.sin(this.elapsedSeconds * 2.4 + p.phase * 2.1);
          const alpha = clamp(bioStrength * pulse * 0.85, 0, 0.9);
          if (alpha < 0.03) continue;
          const rPx = (2.6 + (p.sizePx % 4.2)) * fxProfile.particleSizeScale;
          const isTeal = k % 3 !== 0;
          this.pushSpriteInstance(
            px + pxOff,
            py + pyOff,
            rPx,
            rPx,
            0,
            SPRITE_CELL.PLANKTON,
            0,
            0,
            isTeal ? 0.24 : 0.48,
            isTeal ? 0.98 : 0.72,
            1.0,
            alpha,
            0.08,
            0.62,
            0.96,
          );
        }
      }
    }

    // 4c. Nocturnal passing streetlamp / station / headlight bokeh sweeps when exposure === "vehicle"
    if (particleBudgetScale > 0 && exposure === "vehicle" && (u.night > 0.25 || u.twilight > 0.4)) {
      const lampStrength = clamp(Math.max(u.night, u.twilight * 0.65), 0, 1);
      const lampCount = scaledPoolCount(14, fxProfile.particleCountScale * particleBudgetScale, 5);
      for (let k = 0; k < lampCount; k += 1) {
        const speed = 0.55 + (k % 5) * 0.22;
        const lx = 1.12 - (((this.elapsedSeconds * speed + k * 0.31) % 1.28));
        const ly = 0.14 + ((k * 0.19) % 0.64);
        const isWarm = k % 4 !== 0;
        const rPx = (16 + (k % 5) * 9) * fxProfile.particleSizeScale;
        const alpha = clamp(lampStrength * (0.16 + (k % 3) * 0.08), 0, 0.36);
        this.pushSpriteInstance(
          lx,
          ly,
          rPx * 1.85,
          rPx * 0.82,
          -0.06,
          SPRITE_CELL.BOKEH_ORB,
          4,
          0,
          isWarm ? 1.0 : 0.82,
          isWarm ? 0.76 : 0.92,
          isWarm ? 0.38 : 1.0,
          alpha,
          isWarm ? 0.96 : 0.52,
          isWarm ? 0.48 : 0.74,
          isWarm ? 0.16 : 1.0,
        );
      }
    }

    // 4d. Canopy overhead swaying komorebi dappled light bokeh when exposure === "canopy"
    if (particleBudgetScale > 0 && exposure === "canopy") {
      const dappleCount = scaledPoolCount(18, fxProfile.particleCountScale * particleBudgetScale, 6);
      const isNight = u.night > 0.45;
      for (let k = 0; k < dappleCount; k += 1) {
        const p = this.phenomenonParticles[sampledPoolIndex(k, dappleCount, this.phenomenonParticles.length)];
        const swayX = Math.sin(this.elapsedSeconds * 0.65 + p.phase) * 0.024;
        const swayY = Math.cos(this.elapsedSeconds * 0.48 + p.phase * 1.2) * 0.016;
        const pulse = 0.55 + 0.45 * Math.sin(this.elapsedSeconds * 1.1 + p.phase);
        const rPx = (18 + (k % 5) * 10) * fxProfile.particleSizeScale;
        const alpha = clamp(pulse * (isNight ? 0.18 : 0.26), 0.04, 0.32);
        this.pushSpriteInstance(
          ((p.x + swayX + 1) % 1),
          clamp(p.y * 0.72 + swayY, 0.04, 0.78),
          rPx,
          rPx * 0.76,
          Math.sin(this.elapsedSeconds * 0.4 + p.phase) * 0.4,
          SPRITE_CELL.LEAF_SHADOW,
          0,
          0,
          isNight ? 0.72 : 1.0,
          isNight ? 0.86 : 0.95,
          isNight ? 1.0 : 0.68,
          alpha,
          isNight ? 0.42 : 0.88,
          isNight ? 0.64 : 0.78,
          isNight ? 0.92 : 0.36,
        );
      }
    }

    // 5. Stacked Phenomena sprites (supports up to 3 simultaneous phenomena + live firework shells)
    const particlePhenomena = activePhenomena.filter((p) => !SHADER_ONLY_PHENOMENA.has(p));
    if (particleBudgetScale > 0 && u.phenomenonOpacity > 0.01 && particlePhenomena.length > 0) {
      const stackScale = particlePhenomena.length > 1 ? 1 / Math.sqrt(particlePhenomena.length) : 1;
      for (let i = 0; i < particlePhenomena.length; i += 1) {
        this.emitPhenomena(
          u,
          particlePhenomena[i]!,
          clientW,
          clientH,
          dt,
          fxProfile,
          particleBudgetScale * stackScale,
          i,
        );
      }
    }
    // Render active manually-triggered or ongoing firework shells/sparks even when phenomenon changes
    if (
      particleBudgetScale > 0 &&
      (this.fireworkShells.length > 0 || this.fireworkSparks.length > 0 || activePhenomena.includes("fireworks"))
    ) {
      this.emitFireworks(u, clientW, clientH, dt, fxProfile, activePhenomena.includes("fireworks"));
    }

    // 6. Refractive indoor / moving vehicle windowpane droplets + trailing wet rivulets
    if (u.windowDropletOpacity > 0.01 && (exposure === "indoor" || exposure === "vehicle")) {
      this.emitWindowpane(u, clientH, dt, fxProfile, exposure === "vehicle", perf.particleScale);
    }

    // 7. Multi-pulse branching plasma lightning bolts
    if (lightningFlicker > 0.015 && this.lightningSegments.length > 0) {
      for (let i = 0; i < this.lightningSegments.length; i += 1) {
        const seg = this.lightningSegments[i];
        const dxPx = (seg.x2 - seg.x1) * clientW;
        const dyPx = (seg.y2 - seg.y1) * clientH;
        const lenPx = Math.hypot(dxPx, dyPx);
        if (lenPx < 0.5) continue;
        const segAlpha = clamp(lightningFlicker * seg.alpha, 0, 1);
        this.pushSpriteInstance(
          (seg.x1 + seg.x2) * 0.5,
          (seg.y1 + seg.y2) * 0.5,
          seg.halfWidthPx,
          lenPx * 0.5 + seg.halfWidthPx * 0.35,
          Math.atan2(-dxPx, dyPx),
          SPRITE_CELL.LIGHTNING,
          0,
          0,
          0.82,
          0.92,
          1.0,
          segAlpha,
          0.46,
          0.66,
          1.0,
        );
      }
    }

    if (this.spriteInstanceCount > 0) {
      this.flushSprites(gl, glInst, clientW, clientH, frontMaskFlag, u.backdropBoost);
    }
  }

  private emitFireworks(
    u: AtmosphereUniforms,
    clientW: number,
    clientH: number,
    dt: number,
    fxProfile: ViewportFxProfile,
    autoSpawn: boolean,
  ): void {
    const isDaytime = u.daylight > 0.68;
    // Only auto-launch on the primary layer (`back` in `both` mode, or active layer otherwise)
    const ownsSpawning = this.kind === "back" || this.prefs?.layerMode !== "both";
    if (autoSpawn && ownsSpawning && !this.reducedMotion && dt > 0) {
      if (this.elapsedSeconds >= this.fireworkNextLaunchAt) {
        const x = 0.14 + Math.random() * 0.72;
        const targetY = 0.12 + Math.random() * 0.28;
        this.launchFireworkShell(x, targetY, isDaytime);
        const cadence = isDaytime ? 2.6 : 1.55;
        this.fireworkNextLaunchAt = this.elapsedSeconds + cadence * (0.65 + Math.random() * 0.85);
      }
    }

    // Update & render ascending mortar shells
    for (let i = this.fireworkShells.length - 1; i >= 0; i -= 1) {
      const shell = this.fireworkShells[i]!;
      if (dt > 0) {
        shell.x += shell.vx * dt;
        shell.y += shell.vy * dt;
        shell.vy += 0.42 * dt;
      }
      if (shell.y <= shell.targetY || shell.vy >= -0.05) {
        this.fireworkShells.splice(i, 1);
        this.detonateFireworkShell(shell);
        continue;
      }
      const angle = Math.atan2(shell.vy * clientH, shell.vx * clientW);
      const lenPx = (shell.daytime ? 26 : 34) * fxProfile.particleSizeScale;
      this.pushSpriteInstance(
        shell.x,
        shell.y,
        lenPx * 0.5,
        3.2 * fxProfile.particleSizeScale,
        angle,
        SPRITE_CELL.FIREWORK_SPARK,
        0,
        0,
        shell.daytime ? 0.94 : 1.0,
        shell.daytime ? 0.94 : 0.92,
        shell.daytime ? 0.96 : 0.74,
        shell.daytime ? 0.65 : 0.92,
        shell.rgb[0],
        shell.rgb[1],
        shell.rgb[2],
      );
    }

    // Update & render starburst sparks
    for (let i = this.fireworkSparks.length - 1; i >= 0; i -= 1) {
      const sp = this.fireworkSparks[i]!;
      if (dt > 0) {
        sp.age += dt;
        const damping = Math.pow(sp.drag, dt * 60);
        sp.vx *= damping;
        sp.vy = sp.vy * damping + sp.gravity * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
      if (sp.age >= sp.life) {
        this.fireworkSparks.splice(i, 1);
        continue;
      }
      const prog = sp.age / sp.life;
      const fade = Math.pow(1 - prog, 1.45);
      const twinkle = sp.twinkle ? 0.55 + 0.45 * Math.sin(this.elapsedSeconds * 28 + i * 1.9) : 1;
      const alpha = clamp(fade * twinkle * (isDaytime ? 0.72 : 0.98), 0, 1);
      if (alpha < 0.02) continue;

      const angle = Math.atan2(sp.vy * clientH, sp.vx * clientW);
      const speedLen = clamp(Math.hypot(sp.vx, sp.vy) * 95, 6, 36) * fxProfile.particleSizeScale;
      const rPx = sp.sizePx * fxProfile.particleSizeScale * (1 - prog * 0.35);
      // In daylight, sparks resemble colorful festive smoke/streamer trails
      const cell = isDaytime ? SPRITE_CELL.CONFETTI : SPRITE_CELL.FIREWORK_SPARK;
      this.pushSpriteInstance(
        sp.x + this.parallaxX * 0.01,
        sp.y + this.parallaxY * 0.008,
        isDaytime ? rPx * 1.5 : speedLen * 0.5,
        isDaytime ? rPx * 0.95 : rPx * 0.75,
        angle,
        cell,
        0,
        0,
        sp.rgb[0],
        sp.rgb[1],
        sp.rgb[2],
        alpha,
        sp.secondaryRgb[0],
        sp.secondaryRgb[1],
        sp.secondaryRgb[2],
      );
    }
  }

  private applyCursorEddy(p: PhenomenonParticle, dt: number): void {
    if (!this.pointerActive || this.prefs?.interactiveFxEnabled === false || dt <= 0) return;
    const dx = p.x - this.pointerNormX;
    const dy = p.y - this.pointerNormY;
    const distSq = dx * dx + dy * dy;
    const radius = 0.14;
    if (distSq > 0.00008 && distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      const force = (1 - dist / radius) * 0.24 * dt;
      // Gentle tangential swirl + slight outward push
      p.x += ((dx / dist) * 0.55 - (dy / dist) * 0.85) * force;
      p.y += ((dy / dist) * 0.55 + (dx / dist) * 0.85) * force;
    }
  }

  private emitPhenomena(
    u: AtmosphereUniforms,
    phenomenon: WeatherPhenomenon,
    clientW: number,
    clientH: number,
    dt: number,
    fxProfile: ViewportFxProfile,
    densityScale: number,
    stackIndex = 0,
  ): void {
    if (phenomenon === "fireworks") return; // Handled by dedicated `emitFireworks` physics system

    const poolLen = this.phenomenonParticles.length;
    const activeCount = scaledPoolCount(poolLen, fxProfile.particleCountScale * densityScale, 8);
    const poolOffset = (stackIndex * 19) % Math.max(1, poolLen);
    const isNight = u.night > 0.5;
    const isDay = u.daylight > 0.62;
    const isDusk = u.twilight > 0.45;

    for (let k = 0; k < activeCount; k += 1) {
      const rawIdx = (sampledPoolIndex(k, activeCount, poolLen) + poolOffset) % poolLen;
      const p = this.phenomenonParticles[rawIdx];

      let vx = 0;
      let vy = 0;

      if (phenomenon === "embers" || phenomenon === "wildfire-haze") {
        vx = u.windVelocityX * 0.038 + Math.sin(this.elapsedSeconds * 2.4 + p.phase) * 0.035;
        vy = -(p.speedY * (phenomenon === "wildfire-haze" ? 1.15 : 1.55) + 0.03);
        if (dt > 0) {
          p.x += vx * dt;
          p.y += vy * dt;
          this.applyCursorEddy(p, dt);
          if (p.y < -0.05) {
            p.y = 1.05;
            p.x = Math.random();
          }
        }
      } else if (phenomenon === "sky-lanterns") {
        vx = u.windVelocityX * 0.018 + Math.sin(this.elapsedSeconds * 0.72 + p.phase) * 0.016;
        vy = -(0.024 + p.speedY * 0.48);
        if (dt > 0) {
          p.x += vx * dt;
          p.y += vy * dt;
          this.applyCursorEddy(p, dt * 0.6);
          if (p.y < -0.08) {
            p.y = 1.08;
            p.x = 0.06 + Math.random() * 0.88;
          }
        }
      } else if (phenomenon === "festival-lights") {
        // Gentle swaying overhead string-light garlands & floating bokeh orbs
        const stringRow = k % 3;
        const tSpan = (k + 0.5) / Math.max(1, activeCount);
        const catenarySag = Math.sin(tSpan * Math.PI) * (0.06 + stringRow * 0.025);
        const baseX = tSpan;
        const baseY = 0.06 + stringRow * 0.095 + catenarySag;
        const sway = Math.sin(this.elapsedSeconds * 1.1 + p.phase) * 0.008;
        const pulse = 0.74 + 0.26 * Math.sin(this.elapsedSeconds * 2.3 + p.phase * 1.7);
        const rPx = (isDay ? 6.5 + (k % 4) * 2.2 : 10.5 + (k % 5) * 4.2) * fxProfile.particleSizeScale;
        // Festival lantern palette: warm amber, vermilion, gold, soft peach, rose
        const colorIdx = k % 4;
        const cA =
          colorIdx === 0
            ? [1.0, 0.84, 0.42]
            : colorIdx === 1
              ? [1.0, 0.44, 0.28]
              : colorIdx === 2
                ? [1.0, 0.94, 0.66]
                : [1.0, 0.58, 0.74];
        const alpha = clamp(u.phenomenonOpacity * pulse * (isDay ? 0.46 : isDusk ? 0.78 : 0.9), 0.08, 0.92);
        this.pushSpriteInstance(
          baseX + sway + this.parallaxX * 0.014,
          baseY + this.parallaxY * 0.01,
          rPx,
          rPx,
          0,
          isDay ? SPRITE_CELL.CONFETTI : SPRITE_CELL.BOKEH_ORB,
          0,
          0,
          cA[0]!,
          cA[1]!,
          cA[2]!,
          alpha,
          cA[0]! * 0.88,
          cA[1]! * 0.52,
          cA[2]! * 0.35,
        );
        continue;
      } else if (phenomenon === "neon-haze") {
        // Floating neon bokeh orbs & wet-air mist glints (subdued by day, vibrant at night)
        vx = u.windVelocityX * 0.015 + Math.sin(this.elapsedSeconds * 0.6 + p.phase) * 0.012;
        vy = -0.008 + Math.cos(this.elapsedSeconds * 0.55 + p.phase) * 0.008;
        if (dt > 0) {
          p.x += vx * dt;
          p.y = (((p.y + vy * dt) % 1) + 1) % 1;
        }
        const nightBoost = clamp(0.28 + 0.72 * Math.max(u.night, u.twilight * 0.7), 0.28, 1);
        const pulse = 0.6 + 0.4 * Math.sin(this.elapsedSeconds * 2.6 + p.phase * 2);
        const alpha = clamp(u.phenomenonOpacity * nightBoost * pulse * 0.52, 0.04, 0.62);
        const rPx = (9 + (k % 6) * 5.5) * fxProfile.particleSizeScale;
        const tone = k % 3;
        const rA = tone === 0 ? 1.0 : tone === 1 ? 0.16 : 0.72;
        const gA = tone === 0 ? 0.24 : tone === 1 ? 0.92 : 0.36;
        const bA = tone === 0 ? 0.76 : tone === 1 ? 1.0 : 1.0;
        this.pushSpriteInstance(
          ((p.x % 1) + 1) % 1,
          p.y,
          rPx,
          rPx,
          0,
          SPRITE_CELL.BOKEH_ORB,
          0,
          0,
          rA,
          gA,
          bA,
          alpha,
          rA * 0.7,
          gA * 0.7,
          bA * 0.9,
        );
        continue;
      } else if (phenomenon === "confetti") {
        vx = u.windVelocityX * 0.052 + Math.sin(this.elapsedSeconds * 2.2 + p.phase) * 0.055;
        vy = p.speedY * 0.78 + 0.032;
        if (dt > 0) {
          p.x += vx * dt;
          p.y += vy * dt;
          this.applyCursorEddy(p, dt);
          if (p.y > 1.06) {
            p.y = -0.06;
            p.x = Math.random();
          }
        }
      } else if (phenomenon === "fireflies" || phenomenon === "will-o-wisps" || phenomenon === "spores" || phenomenon === "pollen") {
        const speedMul = phenomenon === "pollen" ? 0.55 : phenomenon === "will-o-wisps" ? 0.7 : 1;
        vx =
          (phenomenon === "pollen" ? u.windVelocityX * 0.028 : 0) +
          Math.cos(this.elapsedSeconds * 0.75 * speedMul + p.phase) * 0.022;
        vy =
          (phenomenon === "spores" ? -0.012 : 0) +
          Math.sin(this.elapsedSeconds * 0.92 * speedMul + p.phase * 1.3) * 0.016;
        if (dt > 0) {
          p.x += vx * dt;
          p.y = clamp(p.y + vy * dt, 0.14, 0.96);
          this.applyCursorEddy(p, dt);
        }
      } else if (phenomenon === "arcane-aether") {
        vx = Math.sin(this.elapsedSeconds * 1.1 + p.phase) * 0.018;
        vy = -(0.022 + p.speedY * 0.45);
        if (dt > 0) {
          p.x += vx * dt;
          p.y += vy * dt;
          this.applyCursorEddy(p, dt);
          if (p.y < -0.06) {
            p.y = 1.06;
            p.x = Math.random();
          }
        }
      } else if (phenomenon === "diamond-dust" || phenomenon === "god-rays" || phenomenon === "cosmic-nebula") {
        vx = u.windVelocityX * 0.014 + Math.sin(this.elapsedSeconds * 0.8 + p.phase) * 0.01;
        vy = phenomenon === "diamond-dust" ? 0.015 + p.speedY * 0.25 : -0.008 + Math.cos(this.elapsedSeconds * 0.5 + p.phase) * 0.008;
        if (dt > 0) {
          p.x += vx * dt;
          p.y = (((p.y + vy * dt) % 1) + 1) % 1;
          this.applyCursorEddy(p, dt * 0.5);
        }
      } else if (phenomenon === "leaf-canopy") {
        const swayX = Math.sin(this.elapsedSeconds * 0.72 + p.phase) * 0.028;
        const swayY = Math.cos(this.elapsedSeconds * 0.54 + p.phase * 1.3) * 0.018;
        const pulse = 0.52 + 0.48 * Math.sin(this.elapsedSeconds * 1.2 + p.phase);
        const rPx = (16 + (k % 5) * 9) * fxProfile.particleSizeScale;
        const alpha = clamp(u.phenomenonOpacity * pulse * (isNight ? 0.24 : 0.34), 0.04, 0.42);
        this.pushSpriteInstance(
          ((p.x + swayX + 1) % 1),
          clamp(p.y * 0.78 + swayY, 0.04, 0.82),
          rPx,
          rPx * 0.78,
          Math.sin(this.elapsedSeconds * 0.45 + p.phase) * 0.45,
          SPRITE_CELL.LEAF_SHADOW,
          0,
          0,
          isNight ? 0.74 : 1.0,
          isNight ? 0.86 : 0.96,
          isNight ? 1.0 : 0.72,
          alpha,
          isNight ? 0.36 : 0.42,
          isNight ? 0.58 : 0.78,
          isNight ? 0.88 : 0.32,
        );
        continue;
      } else if (phenomenon === "whirlwind") {
        // Spiraling vortex orbit around drifting center
        const cx = 0.5 + Math.sin(this.elapsedSeconds * 0.32) * 0.26;
        const orbitAngle = this.elapsedSeconds * (2.6 + (k % 5) * 0.45) + p.phase * 3.1;
        const radius = 0.08 + ((k * 0.019) % 0.32);
        const wx = clamp(cx + Math.cos(orbitAngle) * radius, 0.02, 0.98);
        const wy = clamp(0.18 + ((p.y + this.elapsedSeconds * 0.14) % 0.78), 0.06, 0.96);
        const rPx = p.sizePx * (k % 2 === 0 ? 1.1 : 3.2) * fxProfile.particleSizeScale;
        const alpha = clamp(u.phenomenonOpacity * p.opacity * 0.84, 0.08, 0.88);
        this.pushSpriteInstance(
          wx,
          wy,
          rPx,
          k % 2 === 0 ? rPx * 0.7 : rPx * 0.22,
          orbitAngle + Math.PI * 0.5,
          k % 2 === 0 ? SPRITE_CELL.AUTUMN_LEAF : SPRITE_CELL.SAND_STREAK,
          0,
          0,
          isNight ? 0.68 : 0.92,
          isNight ? 0.66 : 0.78,
          isNight ? 0.64 : 0.56,
          alpha,
          0.54,
          0.44,
          0.32,
        );
        continue;
      } else if (phenomenon === "sandstorm" || phenomenon === "monsoon" || phenomenon === "acid-rain") {
        const sign = u.windVelocityX >= 0 ? 1 : -1;
        vx = (phenomenon === "monsoon" ? 0.78 : phenomenon === "acid-rain" ? 0.18 : 0.62 + p.speedX * 4.5) * sign;
        vy = phenomenon === "acid-rain" ? 0.68 + p.speedY * 3.2 : phenomenon === "monsoon" ? 0.45 + p.speedY * 2.2 : Math.sin(this.elapsedSeconds * 3.1 + p.phase) * 0.025;
        if (dt > 0) {
          p.x += vx * dt;
          p.y = (((p.y + vy * dt) % 1) + 1) % 1;
        }
      } else if (phenomenon === "autumn-leaves") {
        vx = u.windVelocityX * 0.062 + Math.sin(this.elapsedSeconds * 1.45 + p.phase) * 0.048;
        vy = p.speedY * 0.88 + Math.cos(this.elapsedSeconds * 1.9 + p.phase) * 0.014;
        if (dt > 0) {
          p.x += vx * dt;
          p.y += vy * dt;
          this.applyCursorEddy(p, dt);
          if (p.y > 1.08) {
            p.y = -0.08;
            p.x = Math.random();
          }
        }
      } else if (phenomenon === "meteor-shower") {
        const slotPeriod = 4.5 + (k % 7) * 1.15;
        const localCycle = (this.elapsedSeconds + p.phase * 1.7) % slotPeriod;
        const streakDur = 0.72;
        if (k >= 12 || localCycle > streakDur) continue;
        const prog = localCycle / streakDur;
        const env = Math.sin(prog * Math.PI);
        const startX = 0.14 + ((p.phase * 0.37) % 0.76);
        const startY = 0.04 + ((p.phase * 0.19) % 0.28);
        const dirX = (k % 2 === 0 ? 1 : -1) * 0.24;
        const dirY = 0.16;
        const cx = startX + dirX * prog + this.parallaxX * 0.008;
        const cy = startY + dirY * prog + this.parallaxY * 0.006;
        const angle = Math.atan2(dirY * clientH, dirX * clientW);
        const isBolide = k === 0;
        if (isBolide && prog < 0.12 && this.kind === "back") {
          const cycleSlot = Math.floor((this.elapsedSeconds + p.phase * 1.7) / slotPeriod);
          if (cycleSlot !== this.bolideLastTriggeredSlot) {
            this.bolideLastTriggeredSlot = cycleSlot;
            bolideStreakListener?.(cx);
          }
        }
        const lenPx = ((isBolide ? 92 : 52) + (k % 4) * 20) * fxProfile.particleSizeScale;
        const alpha = clamp(u.phenomenonOpacity * env * (isDay ? 0.56 : 1.12), 0, 0.98);
        this.pushSpriteInstance(
          cx,
          cy,
          lenPx * 0.5,
          (isBolide ? 4.8 : 3.4) * fxProfile.particleSizeScale,
          angle,
          SPRITE_CELL.METEOR,
          0,
          0,
          isDay ? 0.96 : 0.95,
          isDay ? 0.92 : 0.97,
          isDay ? 0.84 : 1.0,
          alpha,
          isDay ? 0.84 : 0.62,
          isDay ? 0.76 : 0.84,
          isDay ? 0.68 : 1.0,
        );
        continue;
      } else if (phenomenon === "hail") {
        vx = u.windVelocityX * 0.14;
        vy = 0.72 + p.speedY * 3.8;
        if (dt > 0) {
          p.x += vx * dt;
          p.y += vy * dt;
          if (p.y > 1.06) {
            p.y = -0.06;
            p.x = Math.random();
          }
        }
      } else {
        vx = u.windVelocityX * 0.048 + Math.sin(this.elapsedSeconds * 1.65 + p.phase) * 0.028;
        vy = p.speedY * (phenomenon === "blossoms" ? 0.95 : 0.72);
        if (dt > 0) {
          p.x += vx * dt;
          p.y += vy * dt;
          this.applyCursorEddy(p, dt);
          if (p.y > 1.06) {
            p.y = -0.06;
            p.x = Math.random();
          }
        }
      }

      p.x = ((p.x % 1) + 1) % 1;

      if (phenomenon === "blossoms") {
        const spin = this.elapsedSeconds * p.spinSpeed + p.phase;
        const pitchScale = 0.36 + 0.64 * Math.abs(Math.cos(spin * 0.85));
        const alpha = clamp(u.phenomenonOpacity * p.opacity, 0.05, 0.95);
        const rPx = p.sizePx * 0.92 * fxProfile.particleSizeScale;
        // Diurnal petal lighting: rosy pink by day, honey-pink at dusk, silver-lilac moonlight at night
        const rA = isNight ? 0.84 : isDusk ? 1.0 : 1.0;
        const gA = isNight ? 0.84 : isDusk ? 0.74 : 0.77;
        const bA = isNight ? 0.96 : isDusk ? 0.74 : 0.87;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx * pitchScale,
          spin * 0.65,
          SPRITE_CELL.BLOSSOM,
          0,
          0,
          rA,
          gA,
          bA,
          alpha,
          isNight ? 0.56 : 0.98,
          isNight ? 0.62 : 0.52,
          isNight ? 0.84 : 0.73,
        );
      } else if (phenomenon === "sky-lanterns") {
        const wobble = Math.sin(this.elapsedSeconds * 1.4 + p.phase) * 0.14;
        const flicker = 0.84 + 0.16 * Math.sin(this.elapsedSeconds * 5.2 + p.phase * 2.3);
        const rPx = (isDay ? 10.5 + (p.sizePx % 7) : 9.5 + (p.sizePx % 8)) * fxProfile.particleSizeScale;
        const alpha = clamp(u.phenomenonOpacity * p.opacity * (isDay ? 0.82 : flicker * 1.08), 0.12, 0.96);
        if (isDay) {
          // Daytime festival kites / colorful paper balloons
          const tone = k % 4;
          const rA = tone === 0 ? 0.98 : tone === 1 ? 0.28 : tone === 2 ? 0.98 : 0.92;
          const gA = tone === 0 ? 0.36 : tone === 1 ? 0.78 : tone === 2 ? 0.76 : 0.42;
          const bA = tone === 0 ? 0.34 : tone === 1 ? 0.96 : tone === 2 ? 0.22 : 0.86;
          this.pushSpriteInstance(
            p.x + this.parallaxX * 0.016,
            p.y + this.parallaxY * 0.012,
            rPx,
            rPx * 1.28,
            wobble,
            SPRITE_CELL.KITE_BALLOON,
            0,
            0,
            rA,
            gA,
            bA,
            alpha,
            rA * 0.65,
            gA * 0.65,
            bA * 0.65,
          );
        } else {
          // Dusk & night candlelit paper sky lanterns
          this.pushSpriteInstance(
            p.x + this.parallaxX * 0.016,
            p.y + this.parallaxY * 0.012,
            rPx,
            rPx * 1.32,
            wobble,
            SPRITE_CELL.LANTERN,
            0,
            0,
            1.0,
            0.84,
            0.46,
            alpha,
            0.96,
            0.42,
            0.14,
          );
        }
      } else if (phenomenon === "confetti") {
        const spin = this.elapsedSeconds * p.spinSpeed * 1.9 + p.phase;
        const flip = 0.25 + 0.75 * Math.abs(Math.cos(spin));
        const rPx = (5.2 + (p.sizePx % 5.5)) * fxProfile.particleSizeScale;
        const alpha = clamp(u.phenomenonOpacity * p.opacity * (isNight ? 0.86 : 0.96), 0.14, 0.96);
        const tone = k % 5;
        const cols: [number, number, number][] = [
          [1.0, 0.28, 0.48],
          [1.0, 0.84, 0.22],
          [0.24, 0.88, 1.0],
          [0.42, 0.96, 0.56],
          [0.84, 0.46, 1.0],
        ];
        const c = cols[tone]!;
        this.pushSpriteInstance(
          p.x + this.parallaxX * 0.018,
          p.y + this.parallaxY * 0.014,
          rPx,
          rPx * flip,
          spin * 0.85,
          SPRITE_CELL.CONFETTI,
          0,
          0,
          c[0],
          c[1],
          c[2],
          alpha,
          c[0] * 0.62,
          c[1] * 0.62,
          c[2] * 0.62,
        );
      } else if (phenomenon === "embers" || phenomenon === "wildfire-haze") {
        const flicker = 0.65 + 0.35 * Math.sin(this.elapsedSeconds * 8.5 + p.phase);
        const alpha = clamp(u.phenomenonOpacity * p.opacity * flicker * (isDay ? 0.74 : 1.18), 0.05, 0.98);
        const angle = Math.atan2(vy * clientH, vx * clientW) - Math.PI * 0.5;
        const rPx = p.sizePx * 0.82 * fxProfile.particleSizeScale;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx * 0.85,
          rPx * 1.45,
          angle,
          isDay && phenomenon === "wildfire-haze" ? SPRITE_CELL.ASH : SPRITE_CELL.EMBER,
          0,
          0,
          isDay ? 0.62 : 1.0,
          isDay ? 0.38 : 0.5,
          isDay ? 0.24 : 0.16,
          alpha,
          isDay ? 0.28 : 0.92,
          isDay ? 0.22 : 0.18,
          isDay ? 0.18 : 0.05,
        );
      } else if (phenomenon === "fireflies") {
        // Diurnal: sunlit golden pollen & drifting butterflies by day, pulsing fireflies at dusk/night!
        const pulse = isDay
          ? 0.58 + 0.42 * Math.sin(this.elapsedSeconds * 3.4 + p.phase)
          : Math.pow(0.5 + 0.5 * Math.sin(this.elapsedSeconds * 2.15 + p.phase), 2.3);
        const alpha = clamp(u.phenomenonOpacity * pulse * (isDay ? 0.76 : 1.15), 0, 0.98);
        if (alpha < 0.02) continue;
        const rPx = p.sizePx * (isDay ? 0.95 : 1.35) * fxProfile.particleSizeScale;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx,
          isDay ? Math.sin(this.elapsedSeconds * 4 + p.phase) * 0.4 : 0,
          isDay ? SPRITE_CELL.POLLEN : SPRITE_CELL.FIREFLY,
          0,
          0,
          isDay ? 1.0 : 0.76,
          isDay ? 0.92 : 1.0,
          isDay ? 0.52 : 0.34,
          alpha,
          isDay ? 0.96 : 0.34,
          isDay ? 0.74 : 0.86,
          isDay ? 0.32 : 0.28,
        );
      } else if (phenomenon === "will-o-wisps") {
        const pulse = 0.45 + 0.55 * Math.sin(this.elapsedSeconds * 1.6 + p.phase);
        const alpha = clamp(u.phenomenonOpacity * pulse * (isDay ? 0.38 : 0.96), 0.04, 0.96);
        const rPx = p.sizePx * (isDay ? 0.9 : 1.65) * fxProfile.particleSizeScale;
        const isViolet = k % 3 === 0;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx,
          0,
          SPRITE_CELL.WISP,
          0,
          0,
          isViolet ? 0.74 : 0.28,
          isViolet ? 0.52 : 0.96,
          1.0,
          alpha,
          isViolet ? 0.46 : 0.12,
          isViolet ? 0.24 : 0.68,
          0.92,
        );
      } else if (phenomenon === "spores") {
        const pulse = 0.52 + 0.48 * Math.sin(this.elapsedSeconds * 1.8 + p.phase);
        const alpha = clamp(u.phenomenonOpacity * pulse * (isDay ? 0.56 : 0.92), 0.05, 0.92);
        const rPx = p.sizePx * 0.95 * fxProfile.particleSizeScale;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx,
          this.elapsedSeconds * 0.5 + p.phase,
          SPRITE_CELL.SPORE,
          0,
          0,
          isDay ? 0.94 : 0.38,
          isDay ? 0.92 : 0.98,
          isDay ? 0.76 : 0.78,
          alpha,
          isDay ? 0.72 : 0.14,
          isDay ? 0.68 : 0.74,
          isDay ? 0.48 : 0.62,
        );
      } else if (phenomenon === "pollen") {
        const shimmer = 0.65 + 0.35 * Math.sin(this.elapsedSeconds * 2.0 + p.phase);
        const alpha = clamp(u.phenomenonOpacity * shimmer * (isNight ? 0.42 : 0.86), 0.06, 0.88);
        const rPx = p.sizePx * 0.88 * fxProfile.particleSizeScale;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx,
          this.elapsedSeconds * 0.7 + p.phase,
          SPRITE_CELL.POLLEN,
          0,
          0,
          isNight ? 0.82 : 1.0,
          isNight ? 0.88 : 0.95,
          isNight ? 0.96 : 0.66,
          alpha,
          isNight ? 0.62 : 0.96,
          isNight ? 0.72 : 0.82,
          isNight ? 0.86 : 0.38,
        );
      } else if (phenomenon === "arcane-aether") {
        const pulse = 0.55 + 0.45 * Math.sin(this.elapsedSeconds * 2.5 + p.phase);
        const alpha = clamp(u.phenomenonOpacity * pulse * (isDay ? 0.62 : 0.96), 0.06, 0.96);
        const rPx = p.sizePx * 1.15 * fxProfile.particleSizeScale;
        const isCyan = k % 2 === 0;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx * 1.25,
          Math.sin(this.elapsedSeconds * 0.9 + p.phase) * 0.35,
          SPRITE_CELL.AETHER_RUNE,
          0,
          0,
          isCyan ? 0.46 : 0.82,
          isCyan ? 0.96 : 0.62,
          1.0,
          alpha,
          isCyan ? 0.22 : 0.54,
          isCyan ? 0.68 : 0.34,
          0.98,
        );
      } else if (phenomenon === "diamond-dust") {
        const glint = Math.pow(0.5 + 0.5 * Math.sin(this.elapsedSeconds * 5.8 + p.phase * 3.1), 4.0);
        const alpha = clamp(u.phenomenonOpacity * (0.18 + glint * 0.92), 0.04, 0.98);
        const rPx = (4.2 + (p.sizePx % 5.8) * (0.7 + glint * 0.6)) * fxProfile.particleSizeScale;
        // Prismatic rainbow sparkle by day, icy blue-white moonlight glint by night
        const prism = k % 3;
        const rA = isDay ? (prism === 0 ? 1.0 : prism === 1 ? 0.76 : 0.94) : 0.86;
        const gA = isDay ? (prism === 0 ? 0.86 : prism === 1 ? 0.98 : 0.84) : 0.94;
        const bA = isDay ? (prism === 0 ? 0.96 : prism === 1 ? 1.0 : 1.0) : 1.0;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx,
          this.elapsedSeconds * 0.6 + p.phase,
          SPRITE_CELL.DIAMOND_GLINT,
          0,
          0,
          rA,
          gA,
          bA,
          alpha,
          0.66,
          0.84,
          1.0,
        );
      } else if (phenomenon === "god-rays" || phenomenon === "cosmic-nebula") {
        const pulse = 0.45 + 0.55 * Math.sin(this.elapsedSeconds * 1.4 + p.phase);
        const alpha = clamp(u.phenomenonOpacity * pulse * 0.58, 0.04, 0.68);
        const rPx = (3.4 + (p.sizePx % 4.5)) * fxProfile.particleSizeScale;
        const isSpaceNeb = phenomenon === "cosmic-nebula";
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx,
          0,
          isSpaceNeb ? SPRITE_CELL.STAR_SPIKE : SPRITE_CELL.MOTE,
          0,
          0,
          isSpaceNeb ? 0.86 : isNight ? 0.78 : 1.0,
          isSpaceNeb ? 0.76 : isNight ? 0.88 : 0.96,
          isSpaceNeb ? 1.0 : isNight ? 1.0 : 0.76,
          alpha,
          isSpaceNeb ? 0.48 : 0.92,
          isSpaceNeb ? 0.36 : 0.84,
          1.0,
        );
      } else if (phenomenon === "ashfall") {
        const alpha = clamp(u.phenomenonOpacity * p.opacity * 0.88, 0.04, 0.86);
        const rPx = p.sizePx * 0.68 * fxProfile.particleSizeScale;
        this.pushSpriteInstance(
          p.x,
          p.y,
          rPx,
          rPx * (0.55 + 0.45 * Math.abs(Math.sin(this.elapsedSeconds * 1.4 + p.phase))),
          this.elapsedSeconds * 0.8 + p.phase,
          SPRITE_CELL.ASH,
          0,
          0,
          isNight ? 0.68 : 0.84,
          isNight ? 0.68 : 0.87,
          isNight ? 0.74 : 0.92,
          alpha,
          0.44,
          0.47,
          0.53,
        );
      } else if (phenomenon === "sandstorm" || phenomenon === "monsoon" || phenomenon === "acid-rain") {
        const isAcid = phenomenon === "acid-rain";
        const isMonsoon = phenomenon === "monsoon";
        const alpha = clamp(u.phenomenonOpacity * p.opacity * (isAcid ? 0.78 : 0.55), 0.04, 0.82);
        const angle = isAcid ? Math.atan2(vy * clientH, vx * clientW) - Math.PI * 0.5 : isMonsoon ? 0.36 : 0.04;
        this.pushSpriteInstance(
          p.x + this.parallaxX * 0.016,
          p.y + this.parallaxY * 0.012,
          isAcid ? 2.4 * fxProfile.particleSizeScale : p.sizePx * 5.2 * fxProfile.streakWidthScale,
          isAcid ? 18 * fxProfile.particleSizeScale : p.sizePx * 0.42 * fxProfile.particleSizeScale,
          angle,
          isAcid ? SPRITE_CELL.RAIN : SPRITE_CELL.SAND_STREAK,
          0,
          0,
          isAcid ? 0.34 : isMonsoon ? 0.78 : isNight ? 0.62 : 0.95,
          isAcid ? 1.0 : isMonsoon ? 0.88 : isNight ? 0.48 : 0.79,
          isAcid ? 0.76 : isMonsoon ? 0.96 : isNight ? 0.34 : 0.55,
          alpha,
          isAcid ? 0.14 : isMonsoon ? 0.48 : 0.78,
          isAcid ? 0.78 : isMonsoon ? 0.64 : 0.56,
          isAcid ? 0.94 : isMonsoon ? 0.82 : 0.33,
        );
      } else if (phenomenon === "autumn-leaves") {
        const spin = this.elapsedSeconds * p.spinSpeed * 1.15 + p.phase;
        const pitchScale = 0.34 + 0.66 * Math.abs(Math.cos(spin * 0.78));
        const alpha = clamp(u.phenomenonOpacity * p.opacity * 0.96, 0.06, 0.95);
        const rPx = p.sizePx * 1.18 * fxProfile.particleSizeScale;
        const tone = k % 3;
        const nightDim = isNight ? 0.68 : 1;
        const rA = (tone === 0 ? 0.92 : tone === 1 ? 0.98 : 0.98) * nightDim;
        const gA = (tone === 0 ? 0.24 : tone === 1 ? 0.46 : 0.72) * nightDim;
        const bA = (tone === 0 ? 0.14 : tone === 1 ? 0.12 : 0.18) * (isNight ? 1.25 : 1);
        const rB = (tone === 0 ? 0.58 : tone === 1 ? 0.74 : 0.82) * nightDim;
        const gB = (tone === 0 ? 0.12 : tone === 1 ? 0.22 : 0.40) * nightDim;
        const bB = (tone === 0 ? 0.08 : tone === 1 ? 0.08 : 0.10) * (isNight ? 1.2 : 1);
        this.pushSpriteInstance(
          p.x + this.parallaxX * 0.018,
          p.y + this.parallaxY * 0.014,
          rPx,
          rPx * pitchScale,
          spin * 0.75,
          SPRITE_CELL.AUTUMN_LEAF,
          0,
          0,
          rA,
          gA,
          bA,
          alpha,
          rB,
          gB,
          bB,
        );
      } else if (phenomenon === "hail") {
        const alpha = clamp(u.phenomenonOpacity * p.opacity * 1.05, 0.14, 0.96);
        const rPx = (3.0 + (p.sizePx % 4.5)) * fxProfile.particleSizeScale;
        this.pushSpriteInstance(
          p.x + this.parallaxX * 0.014,
          p.y + this.parallaxY * 0.01,
          rPx,
          rPx * 1.12,
          this.elapsedSeconds * 5.2 + p.phase,
          SPRITE_CELL.HAIL,
          0,
          0,
          0.94,
          0.98,
          1.0,
          alpha,
          0.62,
          0.78,
          0.94,
        );
      }
    }
  }

  private emitWindowpane(
    u: AtmosphereUniforms,
    clientH: number,
    dt: number,
    fxProfile: ViewportFxProfile,
    isVehicle = false,
    densityScale = 1,
  ): void {
    const activeCount = scaledPoolCount(this.windowDroplets.length, fxProfile.particleCountScale * densityScale, 6);
    const pxOff = this.parallaxX * 0.018;
    const pyOff = this.parallaxY * 0.014;
    for (let k = 0; k < activeCount; k += 1) {
      const drop = this.windowDroplets[sampledPoolIndex(k, activeCount, this.windowDroplets.length)];
      if (dt > 0) {
        if (isVehicle) {
          // Moving vehicle glass: raindrops streak rapidly backward & slightly downward
          const speedX = 0.28 + drop.speed * 3.4;
          const speedY = 0.04 + drop.speed * 0.45;
          drop.x -= speedX * dt;
          drop.y += speedY * dt;
          if (drop.x < -0.06 || drop.y > 1.06) {
            drop.x = 1.04 + Math.random() * 0.06;
            drop.y = Math.random() * 0.92;
          }
        } else if (drop.pauseTimer > 0) {
          drop.pauseTimer -= dt;
        } else {
          drop.y += drop.speed * dt;
          drop.x += Math.sin(drop.y * 22 + drop.phase) * 0.0028 * dt;
          if (Math.random() < 0.012) {
            drop.pauseTimer = 0.25 + Math.random() * 1.1;
          }
          if (drop.y > 1.06) {
            drop.y = -0.05;
            drop.x = 0.03 + Math.random() * 0.94;
          }
        }
      }

      const alpha = clamp(u.windowDropletOpacity * drop.opacity, 0.04, 0.88);
      const dropRadiusPx = drop.radiusPx * fxProfile.particleSizeScale;
      const trailHalfLenPx =
        drop.trailLengthPx * (isVehicle ? 0.85 : 0.5) * fxProfile.particleSizeScale * fxProfile.verticalSpanScale;
      const trailHalfHNorm = trailHalfLenPx / Math.max(1, clientH);

      // Flag bit 2 (`4`) activates higher center readability retention for indoor/vehicle glass droplets
      const trailFlags = 4 | (k % 2);
      const streakAngle = isVehicle ? Math.PI * 0.43 : 0;
      const trailOffsetX = isVehicle ? trailHalfHNorm * 0.55 : 0;
      const trailOffsetY = isVehicle ? -trailHalfHNorm * 0.14 : -trailHalfHNorm;
      this.pushSpriteInstance(
        drop.x + trailOffsetX + pxOff,
        drop.y + trailOffsetY + pyOff,
        dropRadiusPx * (isVehicle ? 0.65 : 0.85),
        trailHalfLenPx,
        streakAngle,
        SPRITE_CELL.WINDOW_TRAIL,
        trailFlags,
        0,
        0.84,
        0.93,
        1.0,
        alpha * 0.5,
        0.68,
        0.82,
        0.96,
      );

      this.pushSpriteInstance(
        drop.x + pxOff,
        drop.y + pyOff,
        dropRadiusPx * (isVehicle ? 1.45 : 1.25),
        dropRadiusPx * (isVehicle ? 1.1 : 1.5),
        streakAngle,
        SPRITE_CELL.WINDOW_DROP,
        4,
        0,
        0.86,
        0.95,
        1.0,
        alpha,
        0.48,
        0.64,
        0.82,
      );
    }
  }

  private renderHeadlessFallback(u: AtmosphereUniforms, clientW: number, clientH: number): void {
    const ctx = this.fallbackCtx2d;
    if (!ctx) return;
    if (this.canvas.width !== clientW || this.canvas.height !== clientH) {
      this.canvas.width = clientW;
      this.canvas.height = clientH;
    }
    ctx.clearRect(0, 0, clientW, clientH);
    if (u.renderAtmosphereShader && u.skyOpacity > 0.01) {
      const grad = ctx.createLinearGradient(0, 0, 0, clientH);
      grad.addColorStop(
        0,
        `rgba(${Math.round(u.bgStart[0] * 255)}, ${Math.round(u.bgStart[1] * 255)}, ${Math.round(u.bgStart[2] * 255)}, ${u.skyOpacity})`,
      );
      grad.addColorStop(
        0.5,
        `rgba(${Math.round(u.bgMid[0] * 255)}, ${Math.round(u.bgMid[1] * 255)}, ${Math.round(u.bgMid[2] * 255)}, ${u.skyOpacity})`,
      );
      grad.addColorStop(
        1,
        `rgba(${Math.round(u.bgEnd[0] * 255)}, ${Math.round(u.bgEnd[1] * 255)}, ${Math.round(u.bgEnd[2] * 255)}, ${u.skyOpacity})`,
      );
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, clientW, clientH);
    }
  }
}

const engines = new WeakMap<HTMLElement, AtmosphereEngine>();
type FireworkBurstListener = (panX01: number, distance01: number, style: "chrysanthemum" | "willow" | "crackle") => void;
type BolideStreakListener = (panX01: number) => void;
let fireworkBurstListener: FireworkBurstListener | null = null;
let bolideStreakListener: BolideStreakListener | null = null;

export function setAtmosphereFireworkListener(listener: FireworkBurstListener | null): void {
  fireworkBurstListener = listener;
}

export function setAtmosphereBolideListener(listener: BolideStreakListener | null): void {
  bolideStreakListener = listener;
}

export function triggerAtmosphereFirework(normX?: number, normY?: number): void {
  for (const engine of activeEngines) {
    engine.triggerFirework(normX, normY);
    break;
  }
}

export function setAtmospherePointer(x01: number, y01: number, active = true): void {
  for (const engine of activeEngines) {
    engine.setPointerNormalized(x01, y01, active);
  }
}

export function updateAtmosphereEngine(
  root: HTMLElement,
  kind: "back" | "front",
  options: AtmosphereUpdateOptions,
): AtmosphereEngine | null {
  let engine = engines.get(root);
  if (!options.visible) {
    if (engine) {
      if (!options.prefs.effectsEnabled || (options.prefs.layerMode !== "both" && options.prefs.layerMode !== kind)) {
        engine.destroy();
        engines.delete(root);
        return null;
      }
      engine.update(options);
    }
    return engine ?? null;
  }
  if (!engine) {
    engine = new AtmosphereEngine(root, kind);
    engines.set(root, engine);
  }
  engine.update(options);
  return engine;
}

export function triggerAtmosphereLightning(root: HTMLElement, boltPositionPercent: number): void {
  engines.get(root)?.triggerLightning(boltPositionPercent);
}

export function setAtmosphereParallax(x: number, y: number): void {
  for (const engine of activeEngines) {
    engine.setParallaxTarget(x, y);
  }
}

export function destroyAtmosphereEngine(root: HTMLElement): void {
  const engine = engines.get(root);
  if (engine) {
    engine.destroy();
    engines.delete(root);
  }
}
