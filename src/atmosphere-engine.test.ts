import { describe, expect, test } from "bun:test";
import {
  bakeParticleAtlasPixels,
  generateSeamlessNoisePixels,
  NOISE_TEX_SIZE,
  SPRITE_ATLAS_GRID,
  SPRITE_ATLAS_SIZE,
  SPRITE_CELL_COUNT,
} from "./atmosphere-atlases";
import {
  advanceFrameDeadline,
  bakeCloudAtlasPixels,
  hasAtmosphereLayerContent,
  isAtmosphereTimeAnimated,
  parseCssColorToRgba,
  resolveAtmospherePerformanceProfile,
  resolveAtmosphereTargetFps,
  resolveAtmosphereUniformTarget,
  resolveBackdropContrastBoost,
  shouldRefreshOffscreenFbo,
} from "./atmosphere-engine";
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  CLOUD_FRAGMENT_SHADER,
  CLOUD_VERTEX_SHADER,
  GPU_RAIN_VERTEX_SHADER,
  GPU_SNOW_VERTEX_SHADER,
  GPU_STAR_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_KIND,
  RAIN_FRAGMENT_SHADER,
  SPRITE_CELL,
  SPRITE_FRAGMENT_SHADER,
} from "./atmosphere-shaders";
import { DEFAULT_PREFS, makeDefaultWeatherState } from "./shared";
import { resolveSceneTokens } from "./scene-tokens";
import { WEATHER_HUD_CSS } from "./ui/styles";

describe("parseCssColorToRgba", () => {
  test("parses #rgb and #rrggbb hex strings into normalized RGBA tuples", () => {
    const short = parseCssColorToRgba("#0f8");
    expect(short[0]).toBeCloseTo(0, 2);
    expect(short[1]).toBeCloseTo(1, 2);
    expect(short[2]).toBeCloseTo(0.533, 2);
    expect(short[3]).toBe(1);

    const full = parseCssColorToRgba("#10243d");
    expect(full[0]).toBeCloseTo(16 / 255, 3);
    expect(full[1]).toBeCloseTo(36 / 255, 3);
    expect(full[2]).toBeCloseTo(61 / 255, 3);
    expect(full[3]).toBe(1);
  });

  test("parses rgb() and rgba() strings with alpha clamping", () => {
    const rgba = parseCssColorToRgba("rgba(120, 180, 240, 0.42)");
    expect(rgba[0]).toBeCloseTo(120 / 255, 3);
    expect(rgba[1]).toBeCloseTo(180 / 255, 3);
    expect(rgba[2]).toBeCloseTo(240 / 255, 3);
    expect(rgba[3]).toBeCloseTo(0.42, 3);
  });
});

describe("resolveAtmosphereUniformTarget", () => {
  test("renders shader pass on back layer only when layerMode is both, and on front when layerMode is front", () => {
    const state = {
      ...makeDefaultWeatherState(),
      condition: "storm" as const,
      palette: "night" as const,
      date: "2026-10-14",
      time: "23:15",
      intensity: 0.9,
      wind: "gale",
      windDirection: "west" as const,
      exposure: "outdoor" as const,
      phenomenon: "aurora" as const,
    };
    const tokens = resolveSceneTokens(state, 0.9);

    const backInBoth = resolveAtmosphereUniformTarget(
      state,
      tokens,
      { ...DEFAULT_PREFS, layerMode: "both" },
      "back",
    );
    const frontInBoth = resolveAtmosphereUniformTarget(
      state,
      tokens,
      { ...DEFAULT_PREFS, layerMode: "both" },
      "front",
    );
    const frontInFrontOnly = resolveAtmosphereUniformTarget(
      state,
      tokens,
      { ...DEFAULT_PREFS, layerMode: "front" },
      "front",
    );

    expect(backInBoth.renderAtmosphereShader).toBe(true);
    expect(frontInBoth.renderAtmosphereShader).toBe(false);
    expect(frontInFrontOnly.renderAtmosphereShader).toBe(true);
    expect(backInBoth.auroraOpacity).toBeGreaterThan(0);
    expect(frontInBoth.auroraOpacity).toBe(0);
    expect(Math.abs(backInBoth.windVelocityX)).toBeGreaterThan(1.4);
  });

  test("computes warm coral-amber cloud underglow at dusk and deep slate shadows in storms", () => {
    const duskState = {
      ...makeDefaultWeatherState(),
      condition: "cloudy" as const,
      palette: "dusk" as const,
      intensity: 0.85,
    };
    const duskUniforms = resolveAtmosphereUniformTarget(
      duskState,
      resolveSceneTokens(duskState, 0.85),
      DEFAULT_PREFS,
      "back",
    );
    expect(duskUniforms.cloudUnderGlowStrength).toBeGreaterThan(0.4);
    expect(duskUniforms.cloudUnderGlow[0]).toBeGreaterThan(duskUniforms.cloudUnderGlow[2]);

    const stormState = {
      ...makeDefaultWeatherState(),
      condition: "storm" as const,
      palette: "storm" as const,
      intensity: 1,
    };
    const stormUniforms = resolveAtmosphereUniformTarget(
      stormState,
      resolveSceneTokens(stormState, 1),
      DEFAULT_PREFS,
      "back",
    );
    expect(stormUniforms.cloudShadowTint[0]).toBeLessThan(0.15);
    expect(stormUniforms.cloudCore[0]).toBeLessThan(0.35);
  });

  test("maps sandstorm phenomenon and underground exposure into shader uniform flags", () => {
    const sandstormState = {
      ...makeDefaultWeatherState(),
      condition: "clear" as const,
      palette: "dusk" as const,
      intensity: 0.85,
      exposure: "outdoor" as const,
      phenomenon: "sandstorm" as const,
    };
    const sandstormTokens = resolveSceneTokens(sandstormState, 0.85);
    const sandUniforms = resolveAtmosphereUniformTarget(
      sandstormState,
      sandstormTokens,
      DEFAULT_PREFS,
      "back",
    );
    expect(sandUniforms.isSandstorm).toBe(1);
    expect(sandUniforms.fogOpacity).toBeGreaterThan(0.2);

    const undergroundState = {
      ...makeDefaultWeatherState(),
      condition: "storm" as const,
      palette: "night" as const,
      intensity: 1,
      exposure: "underground" as const,
      phenomenon: "aurora" as const,
    };
    const undergroundTokens = resolveSceneTokens(undergroundState, 1);
    const undergroundUniforms = resolveAtmosphereUniformTarget(
      undergroundState,
      undergroundTokens,
      DEFAULT_PREFS,
      "back",
    );
    expect(undergroundUniforms.isUnderground).toBe(1);
    expect(undergroundUniforms.auroraOpacity).toBe(0);
    expect(undergroundUniforms.starOpacity).toBe(0);
    expect(undergroundUniforms.rainOpacity).toBe(0);
  });

  test("exposes complete WebGL shader sources, noise-LUT FBM, baked sprite shader, and all 21 particle kinds", () => {
    expect(Object.keys(PARTICLE_KIND).length).toBe(21);
    expect(Object.keys(SPRITE_CELL).length).toBe(20);
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("fbm4");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform sampler2D u_noiseTex;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform vec2 u_sunPos;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform vec2 u_parallax;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_indoorWarmth;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_isUnderwater;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_isVehicle;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_rainbowOpacity;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_eclipseStrength;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_bloodMoon;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_heatHaze;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("sampleNoise2");
    expect(CLOUD_VERTEX_SHADER).toContain("u_cloudWindAccum");
    expect(CLOUD_FRAGMENT_SHADER).toContain("u_rimLight");
    expect(CLOUD_FRAGMENT_SHADER).toContain("u_underGlow");
    expect(GPU_STAR_VERTEX_SHADER).toContain("a_starAnim");
    expect(GPU_RAIN_VERTEX_SHADER).toContain("u_rainFallAccum");
    expect(RAIN_FRAGMENT_SHADER).toContain("headBulge");
    expect(RAIN_FRAGMENT_SHADER).toContain("u_bgContrast");
    expect(GPU_SNOW_VERTEX_SHADER).toContain("u_snowWindAccum");
    // Baked sprite fragment shader performs a single texture fetch with zero kind branches
    const spriteFetches = SPRITE_FRAGMENT_SHADER.match(/texture2D\s*\(\s*u_spriteAtlas/g) ?? [];
    expect(spriteFetches.length).toBe(1);
    expect(SPRITE_FRAGMENT_SHADER).not.toContain("v_kind");
    // Dynamic SDF fragment shader only retains the 4 morphing shapes (moon, ripple, splash, progressive wind gust)
    expect(PARTICLE_FRAGMENT_SHADER).toContain("kind == 1");
    expect(PARTICLE_FRAGMENT_SHADER).toContain("kind == 3");
    expect(PARTICLE_FRAGMENT_SHADER).toContain("kind == 4");
    expect(PARTICLE_FRAGMENT_SHADER).toContain("kind == 5");
    expect(PARTICLE_FRAGMENT_SHADER).toContain("spanMask");
    expect(PARTICLE_FRAGMENT_SHADER).not.toContain("kind == 16");
  });

  test("resolves rain tilt angle from wind text when windDirection is none and from cardinal direction when set", () => {
    const rainPresetState = {
      ...makeDefaultWeatherState(),
      condition: "rain" as const,
      wind: "steady rainwind",
      windDirection: "none" as const,
      intensity: 0.74,
    };
    const rainPresetUniforms = resolveAtmosphereUniformTarget(
      rainPresetState,
      resolveSceneTokens(rainPresetState, 0.74),
      DEFAULT_PREFS,
      "back",
    );
    expect(rainPresetUniforms.windAngleDeg).toBe(14);

    const westGaleState = {
      ...rainPresetState,
      condition: "storm" as const,
      wind: "hard gusts",
      windDirection: "west" as const,
    };
    const westGaleUniforms = resolveAtmosphereUniformTarget(
      westGaleState,
      resolveSceneTokens(westGaleState, 0.94),
      DEFAULT_PREFS,
      "back",
    );
    expect(westGaleUniforms.windAngleDeg).toBe(-20);

    const calmState = {
      ...rainPresetState,
      wind: "still",
      windDirection: "none" as const,
    };
    const calmUniforms = resolveAtmosphereUniformTarget(
      calmState,
      resolveSceneTokens(calmState, 0.74),
      DEFAULT_PREFS,
      "back",
    );
    expect(calmUniforms.windAngleDeg).toBe(0);
  });

  test("guards mobile highp precision and adapts sky shaders to portrait aspect ratios", () => {
    for (const shader of [
      ATMOSPHERE_FRAGMENT_SHADER,
      CLOUD_FRAGMENT_SHADER,
      RAIN_FRAGMENT_SHADER,
      SPRITE_FRAGMENT_SHADER,
      PARTICLE_FRAGMENT_SHADER,
    ]) {
      expect(shader).toContain("#ifdef GL_FRAGMENT_PRECISION_HIGH");
      expect(shader).toContain("precision mediump float;");
    }

    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform vec2 u_moonPos;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("auroraAspect");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("beamTargetAngle");
  });

  test("adapts split-rate target FPS by preset, layer, scene motion, and explicit FPS cap", () => {
    const clearNight = {
      ...makeDefaultWeatherState(),
      condition: "clear" as const,
      palette: "night" as const,
      intensity: 0.5,
    };
    const clearBack = resolveAtmosphereUniformTarget(
      clearNight,
      resolveSceneTokens(clearNight, 0.5),
      DEFAULT_PREFS,
      "back",
    );
    // Balanced default throttles slow back layers to 15 FPS to prevent glass backdrop re-blur storms
    expect(
      resolveAtmosphereTargetFps(clearBack, clearNight, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "balanced",
      }),
    ).toBe(15);
    expect(
      resolveAtmosphereTargetFps(clearBack, clearNight, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "performance",
      }),
    ).toBe(10);
    expect(
      resolveAtmosphereTargetFps(clearBack, clearNight, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "eco",
      }),
    ).toBe(6);
    expect(
      resolveAtmosphereTargetFps(clearBack, clearNight, {
        windowFocused: false,
        lightningActive: false,
        transitioning: false,
      }),
    ).toBe(4);
    expect(
      resolveAtmosphereTargetFps(clearBack, clearNight, {
        windowFocused: false,
        lightningActive: false,
        transitioning: true,
      }),
    ).toBe(15);

    const storm = {
      ...makeDefaultWeatherState(),
      condition: "storm" as const,
      palette: "storm" as const,
      intensity: 0.9,
    };
    const stormBack = resolveAtmosphereUniformTarget(
      storm,
      resolveSceneTokens(storm, 0.9),
      DEFAULT_PREFS,
      "back",
    );
    const stormFront = resolveAtmosphereUniformTarget(
      storm,
      resolveSceneTokens(storm, 0.9),
      DEFAULT_PREFS,
      "front",
    );
    // High preset sustains 60 FPS on fast scenes; Balanced/Performance split-rate back vs front
    expect(
      resolveAtmosphereTargetFps(stormBack, storm, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "high",
      }),
    ).toBe(60);
    expect(
      resolveAtmosphereTargetFps(stormFront, storm, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "front",
        layerMode: "both",
        performancePreset: "balanced",
      }),
    ).toBe(30);
    expect(
      resolveAtmosphereTargetFps(stormBack, storm, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "balanced",
      }),
    ).toBe(20);
    // Lightning boosts up to 60 FPS (30 in eco) unless capped lower
    expect(
      resolveAtmosphereTargetFps(stormBack, storm, {
        windowFocused: true,
        lightningActive: true,
        transitioning: false,
        performancePreset: "balanced",
      }),
    ).toBe(60);
    expect(
      resolveAtmosphereTargetFps(stormBack, storm, {
        windowFocused: true,
        lightningActive: true,
        transitioning: false,
        performancePreset: "eco",
      }),
    ).toBe(30);
    // Explicit FPS cap limits target cleanly and never raises `back` above its preset ceiling in `both` mode
    expect(
      resolveAtmosphereTargetFps(stormFront, storm, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "front",
        layerMode: "both",
        performancePreset: "high",
        fpsCap: 20,
      }),
    ).toBe(20);
    expect(
      resolveAtmosphereTargetFps(stormBack, storm, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "eco",
        fpsCap: 60,
      }),
    ).toBe(6);
    expect(
      resolveAtmosphereTargetFps(stormBack, storm, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "performance",
        fpsCap: 60,
      }),
    ).toBe(15);
    expect(
      resolveAtmosphereTargetFps(clearBack, clearNight, {
        windowFocused: true,
        lightningActive: false,
        transitioning: false,
        kind: "back",
        layerMode: "both",
        performancePreset: "balanced",
        fpsCap: 60,
      }),
    ).toBe(15);
  });

  test("caches offscreen FBOs between throttled refreshes and scales quality presets monotonically", () => {
    expect(shouldRefreshOffscreenFbo(1000, Number.NEGATIVE_INFINITY, 12, false)).toBe(true);
    expect(shouldRefreshOffscreenFbo(1020, 1000, 12, false)).toBe(false);
    expect(shouldRefreshOffscreenFbo(1085, 1000, 12, false)).toBe(true);
    expect(shouldRefreshOffscreenFbo(1010, 1000, 12, true)).toBe(true);

    const clearDay = { ...makeDefaultWeatherState(), condition: "clear" as const, palette: "day" as const, intensity: 0.4 };
    const clearU = resolveAtmosphereUniformTarget(clearDay, resolveSceneTokens(clearDay, 0.4), DEFAULT_PREFS, "back");
    expect(isAtmosphereTimeAnimated(clearU)).toBe(true); // daytime god-rays active

    const calmNight = { ...makeDefaultWeatherState(), condition: "cloudy" as const, palette: "night" as const, intensity: 0.4 };
    const calmNightU = resolveAtmosphereUniformTarget(calmNight, resolveSceneTokens(calmNight, 0.4), DEFAULT_PREFS, "back");
    expect(isAtmosphereTimeAnimated(calmNightU)).toBe(false);

    const high = resolveAtmospherePerformanceProfile("high");
    const balanced = resolveAtmospherePerformanceProfile("balanced");
    const perf = resolveAtmospherePerformanceProfile("performance");
    const eco = resolveAtmospherePerformanceProfile("eco");
    expect(high.maxFrontPixels).toBeGreaterThan(balanced.maxFrontPixels);
    expect(balanced.maxFrontPixels).toBeGreaterThan(perf.maxFrontPixels);
    expect(perf.maxFrontPixels).toBeGreaterThan(eco.maxFrontPixels);
    expect(high.fogQuality).toBeGreaterThan(balanced.fogQuality);
    expect(balanced.fogQuality).toBeGreaterThan(perf.fogQuality);
    expect(eco.backParticleScaleInBoth).toBe(0);
  });

  test("deduplicates front clouds & calm motes in both mode and removes costly shader/CSS hotspots", () => {
    const cloudy = { ...makeDefaultWeatherState(), condition: "cloudy" as const, palette: "day" as const, intensity: 0.7 };
    const cloudyFront = resolveAtmosphereUniformTarget(
      cloudy,
      resolveSceneTokens(cloudy, 0.7),
      { ...DEFAULT_PREFS, layerMode: "both", performancePreset: "balanced" },
      "front",
    );
    expect(cloudyFront.cloudOpacity).toBe(0);
    expect(cloudyFront.moteOpacity).toBe(0);
    expect(hasAtmosphereLayerContent(cloudyFront, cloudy, false)).toBe(false);

    // Eco disables back particles in `both` mode, including motes
    const clearDay = { ...makeDefaultWeatherState(), condition: "clear" as const, palette: "day" as const, intensity: 0.7 };
    const ecoBack = resolveAtmosphereUniformTarget(
      clearDay,
      resolveSceneTokens(clearDay, 0.7),
      { ...DEFAULT_PREFS, layerMode: "both", performancePreset: "eco" },
      "back",
    );
    expect(ecoBack.moteOpacity).toBe(0);

    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_fogQuality;");
    expect(RAIN_FRAGMENT_SHADER).not.toContain("exp(");
    expect(RAIN_FRAGMENT_SHADER).not.toContain("pow(");
    expect(PARTICLE_FRAGMENT_SHADER).toContain("u_noiseTex");
    expect(PARTICLE_FRAGMENT_SHADER).not.toContain("hash21");
    expect(WEATHER_HUD_CSS).not.toContain("backdrop-filter: blur(18px)");
  });

  test("phase-aligned deadline pacer sustains ~60 FPS on 60Hz, 120Hz, and 144Hz displays", () => {
    for (const displayHz of [60, 120, 144]) {
      const vsyncMs = 1000 / displayHz;
      let deadline = 0;
      let rendered = 0;
      for (let tick = 0; tick < displayHz; tick += 1) {
        const res = advanceFrameDeadline(tick * vsyncMs, deadline, 60, false);
        deadline = res.nextDeadlineMs;
        if (res.due) rendered += 1;
      }
      expect(rendered).toBeGreaterThanOrEqual(59);
      expect(rendered).toBeLessThanOrEqual(61);
    }
  });

  test("generates seamless RGBA noise LUT and pre-baked 20-cell particle sprite atlas", () => {
    const noise = generateSeamlessNoisePixels(NOISE_TEX_SIZE);
    expect(noise.length).toBe(NOISE_TEX_SIZE * NOISE_TEX_SIZE * 4);
    expect(noise[3]).toBe(255);
    // R and G channels are independent noise fields
    let diffCount = 0;
    for (let i = 0; i < 400; i += 4) {
      if (noise[i] !== noise[i + 1]) diffCount += 1;
    }
    expect(diffCount).toBeGreaterThan(80);

    const atlas = bakeParticleAtlasPixels(SPRITE_ATLAS_SIZE);
    expect(atlas.length).toBe(SPRITE_ATLAS_SIZE * SPRITE_ATLAS_SIZE * 4);
    // Transparent border padding stays neutral (G = 128, A = 0) so mipmaps never bleed dark halos
    expect(atlas[1]).toBe(128);
    expect(atlas[3]).toBe(0);

    // Every baked sprite cell contains non-transparent interior pixels
    const cellSize = SPRITE_ATLAS_SIZE / SPRITE_ATLAS_GRID;
    for (let cell = 0; cell < SPRITE_CELL_COUNT; cell += 1) {
      const col = cell % SPRITE_ATLAS_GRID;
      const row = Math.floor(cell / SPRITE_ATLAS_GRID);
      const cx = col * cellSize + Math.floor(cellSize / 2);
      const cy = row * cellSize + Math.floor(cellSize / 2);
      const centerIdx = (cy * SPRITE_ATLAS_SIZE + cx) * 4;
      expect(atlas[centerIdx + 3]).toBeGreaterThan(10);
    }
  });

  test("sweeps solar/lunar sky positions across the day and maps v1.8 exposures and phenomena", () => {
    const morning = { ...makeDefaultWeatherState(), date: "2026-06-21", time: "7:00 AM", condition: "clear" as const, palette: "dawn" as const };
    const noon = { ...morning, time: "12:30 PM", palette: "day" as const };
    const evening = { ...morning, time: "7:00 PM", palette: "dusk" as const };

    const uMorning = resolveAtmosphereUniformTarget(morning, resolveSceneTokens(morning, 0.5), DEFAULT_PREFS, "back");
    const uNoon = resolveAtmosphereUniformTarget(noon, resolveSceneTokens(noon, 0.5), DEFAULT_PREFS, "back");
    const uEvening = resolveAtmosphereUniformTarget(evening, resolveSceneTokens(evening, 0.5), DEFAULT_PREFS, "back");

    expect(uMorning.sunPosX).toBeLessThan(uNoon.sunPosX);
    expect(uNoon.sunPosX).toBeLessThan(uEvening.sunPosX);
    expect(uNoon.sunPosY).toBeLessThan(uMorning.sunPosY);

    const underwater = { ...noon, exposure: "underwater" as const };
    const uWater = resolveAtmosphereUniformTarget(underwater, resolveSceneTokens(underwater, 0.6), DEFAULT_PREFS, "back");
    expect(uWater.isUnderwater).toBe(1);
    expect(uWater.cloudOpacity).toBe(0);

    const vehicle = { ...evening, condition: "rain" as const, exposure: "vehicle" as const };
    const uVehicle = resolveAtmosphereUniformTarget(vehicle, resolveSceneTokens(vehicle, 0.8), DEFAULT_PREFS, "back");
    expect(uVehicle.isVehicle).toBe(1);
    expect(uVehicle.windowDropletOpacity).toBeGreaterThan(0.5);

    const cozyIndoor = { ...evening, condition: "rain" as const, exposure: "indoor" as const };
    const uWarm = resolveAtmosphereUniformTarget(cozyIndoor, resolveSceneTokens(cozyIndoor, 0.7), DEFAULT_PREFS, "back");
    const uCold = resolveAtmosphereUniformTarget(cozyIndoor, resolveSceneTokens(cozyIndoor, 0.7), { ...DEFAULT_PREFS, indoorWarmthEnabled: false }, "back");
    expect(uWarm.indoorWarmth).toBe(1);
    expect(uCold.indoorWarmth).toBe(0);

    const eclipse = { ...noon, phenomenon: "eclipse" as const };
    expect(resolveAtmosphereUniformTarget(eclipse, resolveSceneTokens(eclipse, 0.8), DEFAULT_PREFS, "back").eclipseStrength).toBe(1);
    const bloodMoon = { ...noon, palette: "night" as const, phenomenon: "blood-moon" as const };
    expect(resolveAtmosphereUniformTarget(bloodMoon, resolveSceneTokens(bloodMoon, 0.8), DEFAULT_PREFS, "back").bloodMoon).toBe(1);
    const rainbow = { ...noon, phenomenon: "rainbow" as const };
    expect(resolveAtmosphereUniformTarget(rainbow, resolveSceneTokens(rainbow, 0.8), DEFAULT_PREFS, "back").rainbowOpacity).toBeGreaterThan(0.5);
    const heatHaze = { ...noon, phenomenon: "heat-haze" as const };
    expect(resolveAtmosphereUniformTarget(heatHaze, resolveSceneTokens(heatHaze, 0.8), DEFAULT_PREFS, "back").heatHaze).toBeGreaterThan(0.4);
  });

  test("detects empty front layers on clear nights so idle canvases stop animating", () => {
    const clearNight = {
      ...makeDefaultWeatherState(),
      condition: "clear" as const,
      palette: "night" as const,
      intensity: 0.6,
    };
    const tokens = resolveSceneTokens(clearNight, 0.6);
    const frontUniforms = resolveAtmosphereUniformTarget(
      clearNight,
      tokens,
      { ...DEFAULT_PREFS, layerMode: "both" },
      "front",
    );
    const backUniforms = resolveAtmosphereUniformTarget(
      clearNight,
      tokens,
      { ...DEFAULT_PREFS, layerMode: "both" },
      "back",
    );

    expect(hasAtmosphereLayerContent(frontUniforms, clearNight, false)).toBe(false);
    expect(hasAtmosphereLayerContent(backUniforms, clearNight, false)).toBe(true);

    const rain = {
      ...makeDefaultWeatherState(),
      condition: "rain" as const,
      palette: "day" as const,
      intensity: 0.8,
    };
    const rainFront = resolveAtmosphereUniformTarget(
      rain,
      resolveSceneTokens(rain, 0.8),
      { ...DEFAULT_PREFS, layerMode: "both" },
      "front",
    );
    expect(hasAtmosphereLayerContent(rainFront, rain, false)).toBe(true);
  });

  test("pre-bakes cloud atlas feathering and rim channels for single-tap shader reads", () => {
    const w = 32;
    const h = 32;
    const src = new Uint8ClampedArray(w * h * 4);
    // Draw a solid white cloud rectangle in the middle of a 1x1 cell
    for (let y = 10; y <= 20; y += 1) {
      for (let x = 8; x <= 23; x += 1) {
        const idx = (y * w + x) * 4;
        src[idx] = 240;
        src[idx + 1] = 240;
        src[idx + 2] = 240;
        src[idx + 3] = 255;
      }
    }

    const baked = bakeCloudAtlasPixels(src, w, h, 1, 1);

    // Transparent corner gets neutral mipmap padding
    expect(baked[0]).toBe(168);
    expect(baked[1]).toBe(128);
    expect(baked[2]).toBe(0);
    expect(baked[3]).toBe(0);

    // Top cloud edge encodes positive top-rim delta (G > 128)
    const topEdgeIdx = (10 * w + 15) * 4;
    expect(baked[topEdgeIdx + 1]).toBeGreaterThan(128);
    expect(baked[topEdgeIdx + 3]).toBeGreaterThan(100);

    // Bottom cloud edge encodes positive bottom-rim (B > 0)
    const bottomEdgeIdx = (20 * w + 15) * 4;
    expect(baked[bottomEdgeIdx + 2]).toBeGreaterThan(0);

    // Cloud fragment shader uses a single atlas texture fetch instead of 5 live taps
    const atlasFetches = CLOUD_FRAGMENT_SHADER.match(/texture2D\s*\(\s*u_atlas/g) ?? [];
    expect(atlasFetches.length).toBe(1);
    // Guard prevents zeroed/premultiplied transparent pixels from decoding a phantom drop-shadow box
    expect(CLOUD_FRAGMENT_SHADER).toContain("baked.g < 0.25");
  });

  test("adapts atmosphere lighting and particle contrast for opaque Lumiverse backgrounds", () => {
    expect(resolveBackdropContrastBoost(0)).toBe(0);
    expect(resolveBackdropContrastBoost(0.35)).toBe(0);
    expect(resolveBackdropContrastBoost(0.675)).toBeCloseTo(0.5, 2);
    expect(resolveBackdropContrastBoost(1)).toBe(1);

    const stormState = {
      ...makeDefaultWeatherState(),
      condition: "storm" as const,
      palette: "night" as const,
      intensity: 0.9,
    };
    const tokens = resolveSceneTokens(stormState, 0.9);
    const subtleBg = resolveAtmosphereUniformTarget(stormState, tokens, DEFAULT_PREFS, "back", 0);
    const opaqueBg = resolveAtmosphereUniformTarget(stormState, tokens, DEFAULT_PREFS, "back", 1);

    expect(subtleBg.backdropBoost).toBe(0);
    expect(subtleBg.backdropDarken).toBe(0);
    expect(opaqueBg.backdropBoost).toBe(1);
    expect(opaqueBg.backdropDarken).toBeGreaterThanOrEqual(0.6);
    expect(opaqueBg.skyOpacity).toBeGreaterThan(subtleBg.skyOpacity + 0.14);
    expect(opaqueBg.cloudOpacity).toBeGreaterThan(subtleBg.cloudOpacity);
    expect(opaqueBg.rainOpacity).toBeGreaterThan(subtleBg.rainOpacity);

    const clearNight = {
      ...makeDefaultWeatherState(),
      condition: "clear" as const,
      palette: "night" as const,
      intensity: 0.6,
    };
    const nightTokens = resolveSceneTokens(clearNight, 0.6);
    const subtleNight = resolveAtmosphereUniformTarget(clearNight, nightTokens, DEFAULT_PREFS, "back", 0);
    const opaqueNight = resolveAtmosphereUniformTarget(clearNight, nightTokens, DEFAULT_PREFS, "back", 1);
    expect(opaqueNight.backdropDarken).toBeGreaterThanOrEqual(0.55);
    expect(opaqueNight.skyOpacity).toBeGreaterThan(subtleNight.skyOpacity + 0.18);

    const clearDay = {
      ...makeDefaultWeatherState(),
      condition: "clear" as const,
      palette: "day" as const,
      intensity: 0.6,
    };
    const opaqueDay = resolveAtmosphereUniformTarget(
      clearDay,
      resolveSceneTokens(clearDay, 0.6),
      DEFAULT_PREFS,
      "back",
      1,
    );
    expect(opaqueDay.backdropDarken).toBeLessThan(0.1);

    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("uniform float u_backdropDarken;");
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("pearlWeight");
    expect(PARTICLE_FRAGMENT_SHADER).toContain("uniform float u_bgContrast;");
    expect(WEATHER_HUD_CSS).toContain('.weather-fx-root[data-kind="back"] {\n  z-index: 2;\n}');
  });

  test("gates FBM fog in clear skies and strips legacy HUD blur animations and @property rules", () => {
    expect(ATMOSPHERE_FRAGMENT_SHADER).toContain("if (fogStrength > 0.045)");
    expect(WEATHER_HUD_CSS).not.toContain("@property --weather-");
    expect(WEATHER_HUD_CSS).not.toContain("weather-hud-drift");
    expect(WEATHER_HUD_CSS).not.toContain("filter: blur(30px)");
    expect(WEATHER_HUD_CSS).toContain(".weather-hud-botw-track");
  });

  test("keeps rain clouds cool overcast slate without orange dawn/dusk rims", () => {
    for (const palette of ["dawn", "dusk", "day", "night"] as const) {
      const rainState = {
        ...makeDefaultWeatherState(),
        condition: "rain" as const,
        palette,
        intensity: 0.74,
      };
      const uniforms = resolveAtmosphereUniformTarget(
        rainState,
        resolveSceneTokens(rainState, 0.74),
        DEFAULT_PREFS,
        "back",
      );
      expect(uniforms.cloudRimLight[2]).toBeGreaterThan(uniforms.cloudRimLight[0]);
      expect(uniforms.cloudEdge[2]).toBeGreaterThan(uniforms.cloudEdge[0]);
      expect(uniforms.cloudUnderGlow[2]).toBeGreaterThan(uniforms.cloudUnderGlow[0]);
      expect(uniforms.cloudUnderGlowStrength).toBeLessThanOrEqual(0.1);
    }
  });
});
