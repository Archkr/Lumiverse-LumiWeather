import { clamp, getActivePhenomena, hasPhenomenon } from "./shared";
import { resolveDiurnalState, resolveLunarPhase } from "./time-utils";
import type { SceneTokens, WeatherPalette, WeatherState } from "./types";

export function resolveSceneTokens(state: WeatherState, intensity: number): SceneTokens {
  // Guards against a non-finite intensity reaching the token math through a
  // stored state or a malformed preference, which would otherwise propagate NaN
  // into every opacity and blank the scene.
  const baseIntensity = clamp(Number.isFinite(intensity) ? intensity : 0, 0, 1.5);
  const diurnal = resolveDiurnalState(state.palette, state.date, state.time);
  const isDarkPhase = diurnal.night >= 0.55 || state.palette === "night" || state.palette === "noir";

  const paletteMap: Record<
    WeatherPalette,
    {
      start: string;
      mid: string;
      end: string;
      glow: string;
      beam: string;
      horizon: string;
    }
  > = {
    dawn: {
      start: "#20385f",
      mid: "#5a77a9",
      end: "#f0a56e",
      glow: "rgba(255, 203, 145, 0.82)",
      beam: "rgba(255, 218, 165, 0.48)",
      horizon: "rgba(255, 182, 125, 0.44)",
    },
    day: {
      start: "#4d77ad",
      mid: "#7fa8de",
      end: "#d8ebff",
      glow: "rgba(255, 243, 202, 0.78)",
      beam: "rgba(255, 244, 212, 0.44)",
      horizon: "rgba(185, 212, 244, 0.28)",
    },
    dusk: {
      start: "#221f4c",
      mid: "#68487a",
      end: "#f09067",
      glow: "rgba(255, 173, 128, 0.72)",
      beam: "rgba(255, 189, 150, 0.38)",
      horizon: "rgba(224, 149, 114, 0.34)",
    },
    night: {
      start: "#040c18",
      mid: "#0a182b",
      end: "#152b44",
      glow: "rgba(128, 166, 240, 0.42)",
      beam: "rgba(116, 150, 222, 0.18)",
      horizon: "rgba(48, 74, 118, 0.22)",
    },
    storm: {
      start: "#030912",
      mid: "#0a1624",
      end: "#162638",
      glow: "rgba(156, 192, 232, 0.22)",
      beam: "rgba(136, 174, 212, 0.12)",
      horizon: "rgba(56, 80, 108, 0.2)",
    },
    mist: {
      start: "#213141",
      mid: "#586c7d",
      end: "#a7bac2",
      glow: "rgba(226, 240, 255, 0.32)",
      beam: "rgba(228, 239, 248, 0.18)",
      horizon: "rgba(206, 220, 228, 0.36)",
    },
    snow: {
      start: "#415b76",
      mid: "#7d93a8",
      end: "#e0e9f1",
      glow: "rgba(255, 252, 244, 0.66)",
      beam: "rgba(242, 245, 255, 0.32)",
      horizon: "rgba(229, 238, 248, 0.4)",
    },
    festival: diurnal.daylight > 0.62
      ? {
          start: "#385b96",
          mid: "#7c94bf",
          end: "#f5c58c",
          glow: "rgba(255, 220, 148, 0.82)",
          beam: "rgba(255, 224, 168, 0.48)",
          horizon: "rgba(248, 184, 114, 0.42)",
        }
      : {
          start: "#120a24",
          mid: "#2b163b",
          end: "#6b2b34",
          glow: "rgba(255, 174, 86, 0.78)",
          beam: "rgba(255, 196, 118, 0.32)",
          horizon: "rgba(242, 122, 64, 0.46)",
        },
    neon: diurnal.daylight > 0.68
      ? {
          start: "#2f4e74",
          mid: "#5d7ba6",
          end: "#c6d4ea",
          glow: "rgba(182, 234, 255, 0.56)",
          beam: "rgba(218, 236, 255, 0.34)",
          horizon: "rgba(164, 206, 238, 0.32)",
        }
      : {
          start: "#07071a",
          mid: "#17113a",
          end: "#2d144a",
          glow: "rgba(255, 68, 198, 0.64)",
          beam: "rgba(56, 232, 255, 0.38)",
          horizon: "rgba(224, 56, 178, 0.44)",
        },
    "golden-hour": {
      start: "#2b3b64",
      mid: "#9e645c",
      end: "#ffbb6e",
      glow: "rgba(255, 206, 118, 0.88)",
      beam: "rgba(255, 214, 142, 0.56)",
      horizon: "rgba(255, 168, 92, 0.52)",
    },
    twilight: {
      start: "#0d1233",
      mid: "#302863",
      end: "#7d4f82",
      glow: "rgba(188, 144, 245, 0.62)",
      beam: "rgba(164, 148, 238, 0.32)",
      horizon: "rgba(186, 108, 148, 0.42)",
    },
    ethereal: diurnal.daylight > 0.65
      ? {
          start: "#2c5f76",
          mid: "#6da9b8",
          end: "#d8e6f5",
          glow: "rgba(176, 250, 238, 0.72)",
          beam: "rgba(214, 232, 255, 0.44)",
          horizon: "rgba(174, 224, 238, 0.38)",
        }
      : {
          start: "#0a1228",
          mid: "#1b284d",
          end: "#3b2c66",
          glow: "rgba(128, 238, 224, 0.62)",
          beam: "rgba(174, 152, 255, 0.36)",
          horizon: "rgba(96, 196, 212, 0.36)",
        },
    noir: {
      start: "#080b10",
      mid: "#181f28",
      end: "#343e4c",
      glow: "rgba(196, 208, 224, 0.36)",
      beam: "rgba(176, 190, 210, 0.22)",
      horizon: "rgba(110, 124, 142, 0.3)",
    },
  };

  const basePalette = paletteMap[state.palette] ?? paletteMap.day;
  const palette =
    state.condition === "storm"
      ? paletteMap.storm
      : state.condition === "rain" && state.palette !== "neon" && state.palette !== "festival" && state.palette !== "noir"
        ? {
            start: isDarkPhase ? "#050d17" : "#0c1928",
            mid: isDarkPhase ? "#101f32" : "#21364e",
            end: isDarkPhase ? "#1e3046" : "#3f556c",
            glow: isDarkPhase ? "rgba(128, 162, 208, 0.16)" : "rgba(162, 194, 228, 0.2)",
            beam: "rgba(125, 155, 188, 0.1)",
            horizon: isDarkPhase ? "rgba(54, 76, 104, 0.18)" : "rgba(96, 122, 150, 0.2)",
          }
        : state.condition === "cloudy" && (state.palette === "dawn" || state.palette === "dusk")
          ? {
              ...basePalette,
              end: state.palette === "dawn" ? "#9baec3" : "#7f90a6",
              glow: "rgba(214, 224, 238, 0.24)",
              beam: "rgba(176, 191, 209, 0.12)",
              horizon: "rgba(154, 169, 187, 0.24)",
            }
          : basePalette;
  let cloudCore = "rgba(237, 244, 255, 0.34)";
  let cloudEdge = "rgba(255, 255, 255, 0.12)";
  let fogColor = "rgba(236, 241, 255, 0.18)";
  let mistColor = "rgba(228, 238, 248, 0.24)";

  const values = {
    skyOpacity: 0.08,
    glowOpacity: 0.13,
    beamOpacity: 0.14,
    cloudOpacity: 0.1,
    horizonOpacity: 0.06,
    mistOpacity: 0.03,
    fogOpacity: 0,
    rainOpacity: 0,
    snowOpacity: 0,
    moteOpacity: 0.06,
    starOpacity: 0,
    moonlightOpacity: 0,
    flashOpacity: 0.26,
    auroraOpacity: 0,
    windowDropletOpacity: 0,
    phenomenonOpacity: 0,
  };

  const lunar = resolveLunarPhase(state.date, state.time);
  const exposure = state.exposure ?? "outdoor";
  const activePhenomena = getActivePhenomena(state);
  const hasAnyPhenomenon = activePhenomena.length > 0;
  const has = (p: Parameters<typeof hasPhenomenon>[1]) => hasPhenomenon(state, p);

  switch (state.condition) {
    case "cloudy":
      values.skyOpacity = 0.14;
      values.glowOpacity = 0.09;
      values.beamOpacity = 0.04;
      values.cloudOpacity = 0.5;
      values.horizonOpacity = 0.1;
      values.mistOpacity = 0.06;
      values.moteOpacity = 0.02;
      if (isDarkPhase) {
        // Cloud cover hides the stars but leaves a trace of diffused moonlight.
        values.moonlightOpacity = 0.09;
      }
      cloudCore = isDarkPhase ? "rgba(88, 104, 128, 0.42)" : "rgba(205, 216, 231, 0.34)";
      cloudEdge = isDarkPhase ? "rgba(148, 168, 196, 0.14)" : "rgba(238, 244, 255, 0.12)";
      fogColor = isDarkPhase ? "rgba(44, 58, 78, 0.22)" : "rgba(210, 223, 239, 0.18)";
      mistColor = isDarkPhase ? "rgba(54, 70, 92, 0.22)" : "rgba(217, 227, 239, 0.2)";
      break;
    case "rain":
      values.skyOpacity = 0.2;
      values.glowOpacity = 0.06;
      values.beamOpacity = 0;
      values.cloudOpacity = 0.7;
      values.horizonOpacity = 0.14;
      values.mistOpacity = 0.18;
      values.fogOpacity = 0.1;
      values.rainOpacity = 0.82;
      values.moteOpacity = 0;
      cloudCore = isDarkPhase ? "rgba(52, 68, 88, 0.56)" : "rgba(87, 106, 128, 0.48)";
      cloudEdge = isDarkPhase ? "rgba(112, 134, 162, 0.14)" : "rgba(158, 178, 201, 0.12)";
      fogColor = isDarkPhase ? "rgba(38, 52, 70, 0.22)" : "rgba(104, 122, 144, 0.2)";
      mistColor = isDarkPhase ? "rgba(48, 64, 84, 0.22)" : "rgba(118, 136, 156, 0.22)";
      break;
    case "storm":
      values.skyOpacity = 0.24;
      values.glowOpacity = 0.05;
      values.beamOpacity = 0;
      values.cloudOpacity = 0.86;
      values.horizonOpacity = 0.16;
      values.mistOpacity = 0.2;
      values.fogOpacity = 0.14;
      values.rainOpacity = 1.04;
      values.flashOpacity = 0.64;
      values.moteOpacity = 0;
      cloudCore = "rgba(42, 56, 74, 0.66)";
      cloudEdge = "rgba(102, 122, 148, 0.14)";
      fogColor = "rgba(32, 44, 62, 0.26)";
      mistColor = "rgba(44, 58, 78, 0.26)";
      break;
    case "snow":
      values.skyOpacity = 0.15;
      values.glowOpacity = 0.2;
      values.beamOpacity = 0.08;
      values.cloudOpacity = 0.34;
      values.horizonOpacity = 0.2;
      values.mistOpacity = 0.12;
      values.fogOpacity = 0.08;
      values.snowOpacity = 0.84;
      values.moteOpacity = 0.02;
      cloudCore = isDarkPhase ? "rgba(96, 114, 138, 0.38)" : "rgba(232, 238, 247, 0.34)";
      cloudEdge = isDarkPhase ? "rgba(164, 184, 210, 0.16)" : "rgba(255, 255, 255, 0.14)";
      fogColor = isDarkPhase ? "rgba(48, 64, 86, 0.22)" : "rgba(230, 236, 245, 0.22)";
      mistColor = isDarkPhase ? "rgba(58, 76, 98, 0.22)" : "rgba(225, 233, 242, 0.22)";
      break;
    case "fog":
      values.skyOpacity = 0.12;
      values.glowOpacity = 0.08;
      values.beamOpacity = 0.02;
      values.cloudOpacity = 0.18;
      values.horizonOpacity = 0.22;
      values.mistOpacity = 0.38;
      values.fogOpacity = 0.68;
      values.moteOpacity = 0.01;
      cloudCore = isDarkPhase ? "rgba(76, 92, 112, 0.34)" : "rgba(186, 198, 207, 0.28)";
      cloudEdge = isDarkPhase ? "rgba(136, 154, 176, 0.12)" : "rgba(232, 239, 244, 0.1)";
      fogColor = isDarkPhase ? "rgba(52, 66, 84, 0.28)" : "rgba(223, 230, 236, 0.26)";
      mistColor = isDarkPhase ? "rgba(62, 76, 94, 0.28)" : "rgba(217, 224, 231, 0.28)";
      break;
    case "clear":
    default:
      if (isDarkPhase) {
        values.skyOpacity = 0.13;
        values.glowOpacity = 0.08;
        values.beamOpacity = 0.03;
        values.cloudOpacity = 0.02;
        values.moteOpacity = 0;
        values.starOpacity = Number((0.72 - lunar.illumination * 0.08).toFixed(3));
        values.moonlightOpacity = Number((0.45 + lunar.illumination * 0.08).toFixed(3));
      } else if (state.palette === "twilight" || state.palette === "ethereal" || state.palette === "festival") {
        values.skyOpacity = 0.16;
        values.glowOpacity = 0.16;
        values.horizonOpacity = 0.14;
        if (diurnal.night > 0.25) {
          values.starOpacity = Number((0.46 * diurnal.night).toFixed(3));
          values.moonlightOpacity = Number((0.28 * diurnal.night).toFixed(3));
        }
      }
      break;
  }

  // Stacked phenomenon contributions (accumulates across up to 3 active phenomena)
  const openSky = exposure !== "underground" && exposure !== "underwater";
  if (has("aurora") && openSky) {
    values.auroraOpacity = Math.max(values.auroraOpacity, diurnal.daylight > 0.7 ? 0.24 : 0.56);
    values.glowOpacity = Math.max(values.glowOpacity, 0.16);
  }
  if (has("sandstorm")) {
    values.fogOpacity = Math.max(values.fogOpacity, 0.46);
    values.mistOpacity = Math.max(values.mistOpacity, 0.34);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.78);
    fogColor = isDarkPhase ? "rgba(128, 92, 54, 0.34)" : "rgba(214, 168, 112, 0.32)";
    mistColor = isDarkPhase ? "rgba(116, 82, 46, 0.36)" : "rgba(204, 154, 98, 0.34)";
  }
  if (has("wildfire-haze")) {
    values.fogOpacity = Math.max(values.fogOpacity, 0.52);
    values.mistOpacity = Math.max(values.mistOpacity, 0.42);
    values.horizonOpacity = Math.max(values.horizonOpacity, 0.36);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.76);
    fogColor = isDarkPhase ? "rgba(92, 46, 26, 0.36)" : "rgba(186, 116, 62, 0.34)";
    mistColor = isDarkPhase ? "rgba(138, 62, 28, 0.38)" : "rgba(202, 128, 68, 0.34)";
  }
  if (has("eclipse") && openSky) {
    values.skyOpacity = Math.max(values.skyOpacity, 0.34);
    values.glowOpacity = Math.max(values.glowOpacity, 0.38);
    values.starOpacity = Math.max(values.starOpacity, 0.36);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.85);
  }
  if (has("blood-moon") && openSky) {
    values.moonlightOpacity = Math.max(values.moonlightOpacity, 0.58);
    values.starOpacity = Math.max(values.starOpacity, 0.55);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.78);
  }
  if (has("rainbow") && openSky) {
    values.glowOpacity = Math.max(values.glowOpacity, 0.18);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.72);
  }
  if (has("heat-haze") && openSky) {
    values.horizonOpacity = Math.max(values.horizonOpacity, 0.28);
    values.glowOpacity = Math.max(values.glowOpacity, 0.24);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.74);
  }
  if (has("meteor-shower") && openSky) {
    values.starOpacity = Math.max(values.starOpacity, isDarkPhase ? 0.72 : 0.24);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.82);
  }
  if (has("hail")) {
    values.mistOpacity = Math.max(values.mistOpacity, 0.22);
    values.cloudOpacity = Math.max(values.cloudOpacity, 0.62);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.86);
  }
  if (has("monsoon")) {
    values.rainOpacity = Math.max(values.rainOpacity, 1.08);
    values.mistOpacity = Math.max(values.mistOpacity, 0.34);
    values.fogOpacity = Math.max(values.fogOpacity, 0.22);
    values.cloudOpacity = Math.max(values.cloudOpacity, 0.84);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.86);
  }
  if (has("acid-rain")) {
    values.rainOpacity = Math.max(values.rainOpacity, 0.86);
    values.mistOpacity = Math.max(values.mistOpacity, 0.26);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.78);
    mistColor = "rgba(86, 214, 152, 0.24)";
  }
  if (has("god-rays") && openSky) {
    values.beamOpacity = Math.max(values.beamOpacity, isDarkPhase ? 0.34 : 0.56);
    values.glowOpacity = Math.max(values.glowOpacity, isDarkPhase ? 0.16 : 0.24);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.74);
  }
  if (has("cosmic-nebula") && openSky) {
    values.skyOpacity = Math.max(values.skyOpacity, 0.24);
    values.starOpacity = Math.max(values.starOpacity, 0.82);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.85);
  }
  if (has("neon-haze")) {
    values.horizonOpacity = Math.max(values.horizonOpacity, isDarkPhase ? 0.32 : 0.14);
    values.mistOpacity = Math.max(values.mistOpacity, isDarkPhase ? 0.22 : 0.1);
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, isDarkPhase ? 0.84 : 0.42);
  }
  if (has("fireworks") || has("sky-lanterns") || has("festival-lights") || has("confetti")) {
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.84);
    if ((has("sky-lanterns") || has("festival-lights")) && !diurnal.daylight) {
      values.horizonOpacity = Math.max(values.horizonOpacity, 0.22);
    }
  }
  const hasNonAuroraPhenomenon = activePhenomena.some((p) => p !== "aurora");
  if (hasNonAuroraPhenomenon && values.phenomenonOpacity < 0.01) {
    values.phenomenonOpacity = 0.72;
  }

  if (exposure === "sheltered" || exposure === "canopy") {
    values.rainOpacity *= exposure === "canopy" ? 0.48 : 0.62;
    values.snowOpacity *= exposure === "canopy" ? 0.55 : 0.65;
    values.skyOpacity *= exposure === "canopy" ? 0.74 : 0.86;
    values.beamOpacity = exposure === "canopy" ? Math.max(values.beamOpacity * 1.18, isDarkPhase ? 0.16 : 0.34) : values.beamOpacity * 0.78;
    values.phenomenonOpacity *= 0.85;
  } else if (exposure === "indoor" || exposure === "vehicle") {
    const rainLike =
      state.condition === "rain" ||
      state.condition === "storm" ||
      has("hail") ||
      has("monsoon") ||
      has("acid-rain");
    const frostLike = state.condition === "snow" || state.condition === "fog" || has("diamond-dust");
    values.windowDropletOpacity = rainLike ? (exposure === "vehicle" ? 0.78 : 0.68) : frostLike ? 0.28 : 0;
    values.rainOpacity *= exposure === "vehicle" ? 0.34 : 0.22;
    values.snowOpacity *= exposure === "vehicle" ? 0.36 : 0.26;
    values.cloudOpacity *= 0.42;
    values.skyOpacity *= 0.52;
    values.fogOpacity *= 0.32;
    values.mistOpacity *= 0.28;
    values.starOpacity *= 0.45;
    values.moonlightOpacity *= 0.62;
    values.flashOpacity *= 0.45;
    values.auroraOpacity *= 0.5;
    values.moteOpacity = exposure === "indoor" && diurnal.daylight > 0.45 ? Math.max(values.moteOpacity, 0.22) : values.moteOpacity;
    values.phenomenonOpacity *= exposure === "vehicle" ? 0.48 : 0.36;
  } else if (exposure === "underground") {
    values.skyOpacity = 0.04;
    values.glowOpacity = 0.04;
    values.beamOpacity = 0;
    values.cloudOpacity = 0;
    values.horizonOpacity = 0.08;
    values.mistOpacity = Math.max(values.mistOpacity * 0.6, 0.16);
    values.fogOpacity = Math.max(values.fogOpacity * 0.45, 0.12);
    values.rainOpacity = 0;
    values.snowOpacity = 0;
    values.moteOpacity = Math.max(values.moteOpacity, 0.12);
    values.starOpacity = 0;
    values.moonlightOpacity = 0;
    values.flashOpacity = 0;
    values.auroraOpacity = 0;
    values.windowDropletOpacity = 0;
    const subterraneanAllowed = activePhenomena.some(
      (p) =>
        p === "embers" ||
        p === "fireflies" ||
        p === "ashfall" ||
        p === "spores" ||
        p === "will-o-wisps" ||
        p === "arcane-aether" ||
        p === "festival-lights" ||
        p === "neon-haze",
    );
    values.phenomenonOpacity = subterraneanAllowed ? values.phenomenonOpacity * 0.85 : 0;
  } else if (exposure === "underwater") {
    values.skyOpacity = isDarkPhase ? 0.32 : 0.26;
    values.glowOpacity = isDarkPhase ? 0.08 : 0.16;
    values.beamOpacity = isDarkPhase ? 0.05 : 0.18;
    values.cloudOpacity = 0;
    values.horizonOpacity = 0.14;
    values.mistOpacity = 0.22;
    values.fogOpacity = 0.14;
    values.rainOpacity = 0;
    values.snowOpacity = 0;
    values.moteOpacity = isDarkPhase ? 0.42 : 0.32;
    values.starOpacity = 0;
    values.moonlightOpacity = 0;
    values.flashOpacity = 0;
    values.auroraOpacity = 0;
    values.windowDropletOpacity = 0;
    const aquaticAllowed = activePhenomena.some((p) => p === "fireflies" || p === "spores" || p === "arcane-aether");
    values.phenomenonOpacity = aquaticAllowed ? values.phenomenonOpacity * 0.72 : 0;
    fogColor = isDarkPhase ? "rgba(8, 28, 56, 0.36)" : "rgba(22, 118, 146, 0.30)";
    mistColor = isDarkPhase ? "rgba(10, 44, 78, 0.38)" : "rgba(18, 92, 124, 0.34)";
  } else if (exposure === "space") {
    values.skyOpacity = 0.32;
    values.glowOpacity = 0.14;
    values.beamOpacity = 0;
    values.cloudOpacity = 0;
    values.horizonOpacity = 0.08;
    values.mistOpacity = 0;
    values.fogOpacity = 0;
    values.rainOpacity = 0;
    values.snowOpacity = 0;
    values.moteOpacity = 0.18;
    values.starOpacity = 0.94;
    values.moonlightOpacity = 0.22;
    values.flashOpacity = 0;
    values.windowDropletOpacity = 0;
    values.phenomenonOpacity = Math.max(values.phenomenonOpacity, 0.75);
  }

  const detailScale = clamp(0.82 + baseIntensity * 0.28, 0.75, 1.18);
  const atmosphereScale = clamp(0.92 + baseIntensity * 0.24, 0.84, 1.2);

  const resolvedPalette =
    exposure === "underwater"
      ? isDarkPhase
        ? {
            start: "#020b1b",
            mid: "#041a34",
            end: "#083052",
            glow: "rgba(56, 224, 214, 0.56)",
            beam: "rgba(72, 200, 238, 0.28)",
            horizon: "rgba(6, 32, 60, 0.54)",
          }
        : {
            start: "#062a3e",
            mid: "#0a4c68",
            end: "#14758c",
            glow: "rgba(92, 224, 236, 0.62)",
            beam: "rgba(118, 238, 245, 0.46)",
            horizon: "rgba(12, 64, 90, 0.48)",
          }
      : exposure === "space"
        ? {
            start: "#02030a",
            mid: "#070b1d",
            end: "#121330",
            glow: "rgba(146, 178, 255, 0.52)",
            beam: "rgba(124, 156, 244, 0.24)",
            horizon: "rgba(68, 44, 118, 0.34)",
          }
        : has("eclipse") && exposure !== "underground"
          ? {
              start: "#070b18",
              mid: "#151d34",
              end: "#422a38",
              glow: "rgba(255, 206, 134, 0.82)",
              beam: "rgba(255, 198, 138, 0.36)",
              horizon: "rgba(182, 92, 64, 0.42)",
            }
          : palette;

  return {
    bgStart: resolvedPalette.start,
    bgMid: resolvedPalette.mid,
    bgEnd: resolvedPalette.end,
    glow: resolvedPalette.glow,
    beamColor: resolvedPalette.beam,
    horizonColor: resolvedPalette.horizon,
    cloudCore,
    cloudEdge,
    fogColor,
    mistColor,
    skyOpacity: values.skyOpacity * atmosphereScale,
    glowOpacity: values.glowOpacity * atmosphereScale,
    beamOpacity: values.beamOpacity * atmosphereScale,
    cloudOpacity: values.cloudOpacity * detailScale,
    horizonOpacity: values.horizonOpacity * atmosphereScale,
    mistOpacity: values.mistOpacity * detailScale,
    fogOpacity: values.fogOpacity * detailScale,
    rainOpacity: values.rainOpacity * detailScale,
    snowOpacity: values.snowOpacity * detailScale,
    moteOpacity:
      exposure === "underground" || exposure === "underwater" || exposure === "space" || (exposure === "indoor" && diurnal.daylight > 0.45)
        ? values.moteOpacity * detailScale
        : state.condition === "clear" && baseIntensity > 0.48
          ? values.moteOpacity * detailScale
          : values.moteOpacity * 0.4,
    starOpacity: values.starOpacity * detailScale,
    moonlightOpacity: values.moonlightOpacity * atmosphereScale,
    flashOpacity: values.flashOpacity,
    auroraOpacity: clamp(values.auroraOpacity * atmosphereScale, 0, 1.2),
    windowDropletOpacity: clamp(values.windowDropletOpacity * detailScale, 0, 1.2),
    phenomenonOpacity: clamp(values.phenomenonOpacity * detailScale, 0, 1.2),
  };
}
