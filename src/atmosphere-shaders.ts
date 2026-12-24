/**
 * Pure-WebGL2 / WebGL1 shader suite for LumiWeather's Unified Atmosphere Engine.
 *
 * All shaders output premultiplied RGBA (`gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)`),
 * allowing seamless blending of translucent pigments (clouds, fog, petals, rain body)
 * and luminous additive/screen glows (sunbeams, aurora, stars, embers, fireflies,
 * lightning plasma) inside a single GPU pipeline without blend-state thrashing.
 *
 * Performance architecture:
 * - Volumetric fog/sandstorm & aurora sample a 256x256 seamless tileable RGBA noise
 *   texture via hardware bilinear filtering instead of 44 procedural hash21 calls/pixel.
 * - Static particle shapes (13 of 17 kinds including static corner frost) are pre-baked
 *   once into a 512x512 RGBA sprite atlas and drawn with a single-tap branch-free shader.
 * - Clouds, stars, raindrops, and snowflakes run instanced with GPU vertex-shader motion
 *   so per-frame JS work and vertex buffer uploads drop near zero at 60 FPS.
 * - Only 4 genuinely morphing SDF shapes (moon, ripples, splashes, wind gusts) use the
 *   compact 4-branch dynamic particle shader.
 */

export const PARTICLE_KIND = {
  STAR: 0,
  MOON: 1,
  RAIN: 2,
  RIPPLE: 3,
  SPLASH: 4,
  WIND_GUST: 5,
  SNOW: 6,
  MOTE: 7,
  BLOSSOM: 8,
  EMBER: 9,
  FIREFLY: 10,
  ASH: 11,
  SAND_STREAK: 12,
  WINDOW_DROP: 13,
  WINDOW_TRAIL: 14,
  LIGHTNING: 15,
  FROST_CORNER: 16,
  AUTUMN_LEAF: 17,
  METEOR: 18,
  HAIL: 19,
  BUBBLE: 20,
} as const;

/**
 * Cell indices inside the 8x8 (512x512, 64px per cell) pre-baked particle sprite atlas.
 */
export const SPRITE_CELL = {
  STAR_PLAIN: 0,
  STAR_SPIKE: 1,
  RAIN: 2,
  SNOW_BOKEH: 3,
  SNOW_CRYSTAL: 4,
  MOTE: 5,
  BLOSSOM: 6,
  EMBER: 7,
  FIREFLY: 8,
  ASH: 9,
  SAND_STREAK: 10,
  WINDOW_DROP: 11,
  LIGHTNING: 12,
  FROST_CORNER_A: 13,
  FROST_CORNER_B: 14,
  WINDOW_TRAIL: 15,
  AUTUMN_LEAF: 16,
  METEOR: 17,
  HAIL: 18,
  BUBBLE: 19,
  LANTERN: 20,
  CONFETTI: 21,
  FIREWORK_SPARK: 22,
  BOKEH_ORB: 23,
  WISP: 24,
  SPORE: 25,
  AETHER_RUNE: 26,
  POLLEN: 27,
  DIAMOND_GLINT: 28,
  KITE_BALLOON: 29,
  PLANKTON: 30,
  LEAF_SHADOW: 31,
} as const;

export const ATMOSPHERE_VERTEX_SHADER = `
  attribute vec2 a_pos;
  varying vec2 v_uv;

  void main() {
    // v_uv.y = 0.0 at top (zenith), 1.0 at bottom (horizon)
    v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

export const ATMOSPHERE_FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  varying vec2 v_uv;

  uniform sampler2D u_noiseTex;
  uniform vec2 u_resolution;
  uniform float u_time;

  uniform vec4 u_bgStart;
  uniform vec4 u_bgMid;
  uniform vec4 u_bgEnd;
  uniform vec4 u_glow;
  uniform vec4 u_beamColor;
  uniform vec4 u_horizonColor;
  uniform vec4 u_fogColor;
  uniform vec4 u_mistColor;

  uniform float u_skyOpacity;
  uniform float u_glowOpacity;
  uniform float u_beamOpacity;
  uniform float u_horizonOpacity;
  uniform float u_mistOpacity;
  uniform float u_fogOpacity;
  uniform float u_auroraOpacity;
  uniform float u_moonlightOpacity;
  uniform float u_moonIllumination;
  uniform vec2 u_moonPos;
  uniform vec2 u_sunPos;
  uniform vec2 u_parallax;
  uniform float u_windX;
  uniform float u_isSandstorm;
  uniform float u_isIndoor;
  uniform float u_isUnderwater;
  uniform float u_isVehicle;
  uniform float u_isSpace;
  uniform float u_isCanopy;
  uniform float u_indoorWarmth;
  uniform float u_rainbowOpacity;
  uniform float u_eclipseStrength;
  uniform float u_bloodMoon;
  uniform float u_heatHaze;
  uniform float u_daylight;
  uniform float u_twilight;
  uniform float u_night;
  uniform float u_neonHaze;
  uniform float u_cosmicNebula;
  uniform float u_wildfireHaze;
  uniform float u_frostGlass;
  uniform float u_fireworkFlash;
  uniform vec2 u_fireworkPos;
  uniform vec3 u_fireworkColor;
  uniform float u_lightningFlash;
  uniform float u_lightningX;
  uniform float u_backdropDarken;
  uniform float u_fogQuality;

  float sq(float x) {
    return x * x;
  }

  // Hardware-interpolated smooth value noise via 256x256 seamless RGBA noise LUT:
  // 1 texture fetch evaluates both independent R & G channels with C1-smooth derivatives.
  vec2 sampleNoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return texture2D(u_noiseTex, (i + u + 0.5) / 256.0).rg;
  }

  vec2 fbm2Vec(vec2 p) {
    mat2 m = mat2(0.87274, -0.48818, 0.48818, 0.87274);
    vec2 v = 0.52 * sampleNoise2(p);
    p = m * p * 2.03 + vec2(13.7, 7.9);
    v += 0.26 * sampleNoise2(p);
    return v;
  }

  float fbm3(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 m = mat2(0.87274, -0.48818, 0.48818, 0.87274);
    for (int i = 0; i < 3; i++) {
      v += amp * sampleNoise2(p).x;
      p = m * p * 2.03 + vec2(13.7, 7.9);
      amp *= 0.5;
    }
    return v;
  }

  float fbm4(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 m = mat2(0.87274, -0.48818, 0.48818, 0.87274);
    for (int i = 0; i < 4; i++) {
      v += amp * sampleNoise2(p).y;
      p = m * p * 2.03 + vec2(13.7, 7.9);
      amp *= 0.5;
    }
    return v;
  }

  void composePremul(inout vec3 dstRgb, inout float dstA, vec3 srcRgb, float srcA, float glowFactor) {
    float a = clamp(srcA, 0.0, 1.0);
    float effectiveBlockA = a * (1.0 - clamp(glowFactor, 0.0, 0.85));
    dstRgb = srcRgb * a + dstRgb * (1.0 - effectiveBlockA);
    dstA = effectiveBlockA + dstA * (1.0 - effectiveBlockA);
  }

  void main() {
    vec2 uv = v_uv; // (0,0) top-left, (1,1) bottom-right
    float aspect = u_resolution.x / max(1.0, u_resolution.y);
    // Subtle lower-horizon UV heat shimmer wave when heat-haze phenomenon is active
    if (u_heatHaze > 0.01 && uv.y > 0.35) {
      float heatMask = smoothstep(0.35, 0.96, uv.y) * u_heatHaze;
      vec2 shimmerN = sampleNoise2(vec2(uv.x * 5.5, uv.y * 4.0 - u_time * 0.65)) - 0.5;
      uv += shimmerN * vec2(0.011, 0.008) * heatMask;
    }
    vec2 skyUv = uv + u_parallax * 0.006;
    vec3 outRgb = vec3(0.0);
    float outA = 0.0;

    // 0. Adaptive dark ambient lighting grade for opaque backgrounds (night, storm, rain, dusk, cavern)
    if (u_backdropDarken > 0.003) {
      float flashLift = 1.0 - clamp(u_lightningFlash * 0.58, 0.0, 0.62);
      float edgeDepth = smoothstep(0.15, 0.95, length((uv - vec2(0.5, 0.52)) * vec2(1.15, 1.0)));
      float vertGrade = mix(1.06, 0.92, smoothstep(0.0, 1.0, uv.y));
      float darkAlpha = clamp(u_backdropDarken * vertGrade * (0.94 + 0.12 * edgeDepth) * flashLift, 0.0, 0.78);
      vec3 darkInk = mix(vec3(0.015, 0.028, 0.055), u_bgStart.rgb * 0.42, 0.55);
      composePremul(outRgb, outA, darkInk, darkAlpha, 0.0);
    }

    // 1. Multi-stop vertical + diagonal atmospheric sky gradient
    if (u_skyOpacity > 0.003) {
      float breath = sin(u_time * 0.14) * 0.02;
      float gy = clamp(uv.y + breath + (uv.x - 0.5) * 0.04, 0.0, 1.0);
      vec3 skyCol;
      if (gy < 0.46) {
        float t = smoothstep(0.0, 0.46, gy);
        skyCol = mix(u_bgStart.rgb, u_bgMid.rgb, t);
      } else {
        float t = smoothstep(0.46, 1.0, gy);
        skyCol = mix(u_bgMid.rgb, u_bgEnd.rgb, t);
      }
      skyCol *= 1.04;
      composePremul(outRgb, outA, skyCol, clamp(u_skyOpacity, 0.0, 0.95), 0.0);
    }

    // 2. Ambient moonlight atmospheric sky scatter (or crimson blood-moon aura)
    if (u_moonlightOpacity > 0.004) {
      vec2 moonCenter = u_moonPos + u_parallax * 0.008;
      vec2 m1 = vec2((uv.x - moonCenter.x) * aspect, uv.y - moonCenter.y);
      vec2 m2 = vec2((uv.x - 0.14) * aspect, uv.y - 0.76);
      float g1 = exp(-length(m1) * 2.35) * (0.45 + 0.55 * u_moonIllumination);
      float g2 = exp(-length(m2) * 2.1) * 0.28;
      vec3 coolMoon = mix(vec3(0.42, 0.58, 0.88), vec3(0.74, 0.85, 1.0), g1);
      vec3 crimsonMoon = mix(vec3(0.58, 0.12, 0.14), vec3(0.95, 0.34, 0.24), g1);
      vec3 moonScatter = mix(coolMoon, crimsonMoon, clamp(u_bloodMoon, 0.0, 1.0));
      float mAlpha = clamp((g1 * 0.56 + g2 * 0.32) * u_moonlightOpacity, 0.0, 0.78);
      composePremul(outRgb, outA, moonScatter, mAlpha, 0.65);
    }

    // 3. Multi-curtain geomagnetic Aurora Borealis (night curtains / daylight nacreous shimmer)
    if (u_auroraOpacity > 0.004 && uv.y < 0.78) {
      float yFade = smoothstep(0.01, 0.18, uv.y) * smoothstep(0.78, 0.34, uv.y);
      float auroraAspect = max(aspect, 0.92);
      float xCentered = (uv.x - 0.5) * auroraAspect;
      float dayPearl = smoothstep(0.45, 0.9, u_daylight);

      for (int c = 0; c < 2; c++) {
        float cf = float(c);
        float speed = 0.16 + cf * 0.09;
        float sway = sin(xCentered * (2.6 + cf * 1.1) + u_time * speed) * 0.14
                   + cos(xCentered * 1.4 - u_time * 0.11 + cf * 2.1) * 0.09;
        float localY = (uv.y - (0.08 + cf * 0.09) - sway) / 0.42;
        if (localY > -0.25 && localY < 1.15) {
          float curtainEnv = smoothstep(-0.2, 0.22, localY) * smoothstep(1.15, 0.35, localY);
          float rayCoord = xCentered * (8.5 + cf * 3.5) + sway * 3.2;
          float rays = sampleNoise2(vec2(rayCoord, uv.y * 1.4 - u_time * 0.18)).x;
          float fineRays = sampleNoise2(vec2(rayCoord * 2.4 + 7.3, uv.y * 2.2 - u_time * 0.26)).y;
          float intensity = smoothstep(0.24, 0.88, rays * 0.68 + fineRays * 0.42) * curtainEnv * yFade;

          vec3 emerald = vec3(0.18, 0.98, 0.66);
          vec3 cyan = vec3(0.18, 0.88, 0.96);
          vec3 violet = vec3(0.62, 0.34, 0.98);
          vec3 rose = vec3(0.98, 0.36, 0.66);

          float altT = clamp(1.0 - localY, 0.0, 1.0);
          vec3 aCol = mix(emerald, cyan, smoothstep(0.18, 0.52, altT));
          aCol = mix(aCol, violet, smoothstep(0.48, 0.92, altT));
          aCol = mix(aCol, rose, smoothstep(0.22, 0.0, altT) * 0.42);
          // Daytime polar twilight shifts toward delicate iridescent nacreous pearl
          vec3 pearlCol = mix(vec3(0.92, 0.96, 1.0), mix(vec3(0.98, 0.82, 0.92), vec3(0.74, 0.95, 0.98), altT), 0.55);
          aCol = mix(aCol, pearlCol, dayPearl * 0.72);

          float aAlpha = intensity * u_auroraOpacity * (cf == 0.0 ? 0.78 : 0.55) * mix(1.0, 0.62, dayPearl);
          composePremul(outRgb, outA, aCol, aAlpha, 0.72);
        }
      }
    }

    // 3b. Deep-space Cosmic Nebula bands (cosmic-nebula phenomenon & space exposure)
    if (u_cosmicNebula > 0.01) {
      vec2 np = vec2((uv.x - 0.5) * aspect, uv.y - 0.44) + u_parallax * 0.01;
      float diag = (np.x * 0.62 + np.y * 0.78);
      float bandEnv = exp(-diag * diag * 3.8);
      vec2 warp = sampleNoise2(np * 1.45 + vec2(u_time * 0.018, -u_time * 0.012));
      float nebA = fbm3(np * 2.1 + warp * 1.15);
      float nebB = fbm3(np * 3.4 - warp * 0.85 + vec2(4.2, 2.7));
      float wisps = smoothstep(0.26, 0.84, nebA * 0.68 + nebB * 0.44) * (0.35 + 0.65 * bandEnv);
      vec3 deepIndigo = vec3(0.18, 0.14, 0.48);
      vec3 nebulaMagenta = vec3(0.78, 0.24, 0.68);
      vec3 nebulaTeal = vec3(0.16, 0.78, 0.88);
      vec3 nebCol = mix(deepIndigo, nebulaMagenta, smoothstep(0.32, 0.72, nebA));
      nebCol = mix(nebCol, nebulaTeal, smoothstep(0.42, 0.82, nebB) * 0.65);
      float nebAlpha = clamp(wisps * u_cosmicNebula * 0.58, 0.0, 0.66);
      composePremul(outRgb, outA, nebCol, nebAlpha, 0.62);
    }

    // 4. Dual-lobe dynamic solar arc corona glow (+ total solar eclipse occultation & diamond-ring corona)
    if (u_glowOpacity > 0.003 || u_eclipseStrength > 0.01) {
      vec2 drift = vec2(sin(u_time * 0.18) * 0.012, cos(u_time * 0.15) * 0.008);
      vec2 sunCenter = u_sunPos + drift + u_parallax * 0.008;
      vec2 p1 = vec2((skyUv.x - sunCenter.x) * aspect, skyUv.y - sunCenter.y);
      vec2 p2 = vec2((skyUv.x - (1.0 - sunCenter.x)) * aspect, skyUv.y - (sunCenter.y + 0.06));
      float d1 = length(p1);
      float d2 = length(p2);

      if (u_eclipseStrength > 0.01) {
        float discR = 0.055;
        float occMask = smoothstep(discR * 1.04, discR * 0.90, d1);
        float coronaRing = exp(-abs(d1 - discR * 1.08) * 26.0) * 1.15 + exp(-max(0.0, d1 - discR) * 5.2) * 0.58;
        float ang = atan(p1.y, p1.x);
        float streamer = 0.72 + 0.28 * sin(ang * 4.0 + u_time * 0.22) * cos(ang * 7.0 - u_time * 0.14);
        vec3 coronaCol = mix(vec3(1.0, 0.76, 0.42), vec3(0.95, 0.97, 1.0), smoothstep(0.08, 0.0, abs(d1 - discR)));
        float cAlpha = clamp(coronaRing * streamer * u_eclipseStrength * 0.88, 0.0, 0.92);
        composePremul(outRgb, outA, coronaCol, cAlpha, 0.78);
        composePremul(outRgb, outA, vec3(0.02, 0.03, 0.06), occMask * u_eclipseStrength * 0.96, 0.0);
      } else if (u_glowOpacity > 0.003) {
        float core1 = exp(-d1 * 4.2) * 0.85 + exp(-d1 * 1.75) * 0.42;
        float core2 = exp(-d2 * 3.8) * 0.36;
        vec3 glowCol1 = mix(u_glow.rgb, vec3(1.0, 0.98, 0.92), exp(-d1 * 6.0) * 0.45);
        vec3 glowCol2 = mix(u_glow.rgb, vec3(1.0), 0.18);

        float gA1 = clamp(core1 * u_glowOpacity * u_glow.a * 1.25, 0.0, 0.85);
        float gA2 = clamp(core2 * u_glowOpacity * u_glow.a * 0.82, 0.0, 0.62);
        composePremul(outRgb, outA, glowCol1, gA1, 0.68);
        composePremul(outRgb, outA, glowCol2, gA2, 0.68);
      }
    }

    // 5. Dynamic polar-fanning crepuscular god-rays (warm sunbeams by day / silver moonbeams by night)
    if (u_beamOpacity > 0.003 && uv.y < 0.92) {
      float nightBeam = smoothstep(0.35, 0.8, u_night);
      vec2 raySource = mix(u_sunPos, u_moonPos, nightBeam);
      vec2 sunOrigin = vec2(raySource.x, min(raySource.y - 0.12, 0.06)) + u_parallax * 0.009;
      vec2 rel = vec2((uv.x - sunOrigin.x) * aspect, uv.y - sunOrigin.y);
      float dist = length(rel);
      float angle = atan(rel.x, max(0.02, rel.y));

      float towardCenter = (0.5 - sunOrigin.x) * aspect;
      float beamTargetAngle = clamp(atan(towardCenter, 0.72), -0.62, 0.62);
      float corridor = exp(-sq((angle - beamTargetAngle) * 1.65));
      float shaft1 = sin(angle * 16.0 - u_time * 0.14) * 0.5 + 0.5;
      float shaft2 = sin(angle * 27.0 + u_time * 0.09 + 1.7) * 0.5 + 0.5;
      float shafts = pow(max(0.0001, shaft1 * 0.62 + shaft2 * 0.38), 2.1);

      float distFade = smoothstep(0.02, 0.28, dist) * smoothstep(1.38, 0.25, dist);
      float beamVal = corridor * (0.28 + 0.72 * shafts) * distFade;
      vec3 dayTint = mix(u_beamColor.rgb, vec3(1.0, 0.96, 0.86), 0.28);
      vec3 moonTint = mix(vec3(0.68, 0.80, 0.98), vec3(0.88, 0.93, 1.0), 0.35);
      vec3 beamTint = mix(dayTint, moonTint, nightBeam * 0.85);
      float bAlpha = clamp(beamVal * u_beamOpacity * (0.45 + u_beamColor.a * 0.85), 0.0, 0.72);
      composePremul(outRgb, outA, beamTint, bAlpha, 0.74);
    }

    // 5b. Prismatic Rainbow Arc (solar rainbow by day / ethereal pale-silver moonbow at night)
    if (u_rainbowOpacity > 0.01 && uv.y < 0.85) {
      float moonbowMix = smoothstep(0.45, 0.85, u_night);
      vec2 bowCenter = vec2(0.56, 0.96) + u_parallax * 0.008;
      vec2 bp = vec2((uv.x - bowCenter.x) * aspect, uv.y - bowCenter.y);
      float br = length(bp);
      float primaryBand = (br - 0.68) / 0.078;
      if (abs(primaryBand) < 1.35) {
        float env = exp(-primaryBand * primaryBand * 2.2) * smoothstep(0.84, 0.42, uv.y);
        float t = clamp(primaryBand * 0.5 + 0.5, 0.0, 1.0);
        vec3 prism = 0.54 + 0.46 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + (1.0 - t) * 0.78));
        vec3 lunarSilver = mix(vec3(0.76, 0.84, 0.96), prism, 0.18);
        vec3 bowCol = mix(prism, lunarSilver, moonbowMix);
        float bowScale = mix(0.34, 0.24 * (0.45 + 0.55 * u_moonIllumination), moonbowMix);
        composePremul(outRgb, outA, bowCol, clamp(env * u_rainbowOpacity * bowScale, 0.0, 0.38), 0.65);
      }
      float secondaryBand = (br - 0.84) / 0.065;
      if (abs(secondaryBand) < 1.25 && moonbowMix < 0.75) {
        float env2 = exp(-secondaryBand * secondaryBand * 2.4) * smoothstep(0.76, 0.35, uv.y);
        float t2 = clamp(1.0 - (secondaryBand * 0.5 + 0.5), 0.0, 1.0);
        vec3 prism2 = 0.54 + 0.46 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + (1.0 - t2) * 0.78));
        composePremul(outRgb, outA, prism2, clamp(env2 * u_rainbowOpacity * (1.0 - moonbowMix) * 0.14, 0.0, 0.16), 0.65);
      }
    }

    // 5c. Underwater shimmering caustic light bands (turquoise day / abyssal bioluminescent night)
    if (u_isUnderwater > 0.5) {
      vec2 cp = vec2((uv.x - 0.5) * aspect * 2.4, uv.y * 1.8);
      vec2 caust1 = sampleNoise2(cp * 1.8 + vec2(u_time * 0.14, -u_time * 0.11));
      vec2 caust2 = sampleNoise2(cp * 2.9 - vec2(u_time * 0.10, u_time * 0.15) + caust1 * 0.85);
      float ridge = pow(max(0.0001, 1.0 - abs(caust2.x - 0.5) * 2.0), 3.2);
      float surfaceFade = smoothstep(0.92, 0.04, uv.y);
      float abyssNight = smoothstep(0.35, 0.85, u_night);
      float causticAlpha = clamp(ridge * surfaceFade * mix(0.34, 0.14, abyssNight), 0.0, 0.42);
      vec3 dayCaustic = mix(vec3(0.18, 0.76, 0.88), vec3(0.68, 0.97, 1.0), ridge);
      vec3 nightCaustic = mix(vec3(0.08, 0.38, 0.62), vec3(0.24, 0.88, 0.86), ridge);
      composePremul(outRgb, outA, mix(dayCaustic, nightCaustic, abyssNight), causticAlpha, 0.72);
    }

    // 5d. Neon Haze & Sweeping Entertainment-District Spotlights (diurnal: vibrant night / subtle day)
    if (u_neonHaze > 0.01) {
      float nightWeight = clamp(0.22 + 0.78 * max(u_night, u_twilight * 0.72), 0.22, 1.0);
      float neonAmp = u_neonHaze * nightWeight;
      // Two counter-sweeping volumetric concert/club spotlights rising from lower horizon
      for (int s = 0; s < 2; s++) {
        float sf = float(s);
        vec2 origin = vec2(sf == 0.0 ? 0.22 : 0.78, 1.06);
        vec2 rel = vec2((uv.x - origin.x) * aspect, origin.y - uv.y);
        float ang = atan(rel.x, max(0.05, rel.y));
        float sweep = (sf == 0.0 ? 0.28 : -0.28) + sin(u_time * (0.42 + sf * 0.15) + sf * 2.1) * 0.42;
        float cone = exp(-sq((ang - sweep) * 7.8));
        float beamDist = smoothstep(0.0, 0.25, rel.y) * smoothstep(1.35, 0.15, length(rel));
        vec3 spotCol = sf == 0.0 ? vec3(0.16, 0.92, 1.0) : vec3(1.0, 0.22, 0.76);
        composePremul(outRgb, outA, spotCol, clamp(cone * beamDist * neonAmp * 0.34, 0.0, 0.36), 0.78);
      }
      // Lower wet-pavement neon glow & pulsing city reflection along horizon
      float lowBand = smoothstep(0.56, 1.0, uv.y);
      float pulse = 0.82 + 0.18 * sin(u_time * 1.9 + uv.x * 5.0);
      vec3 leftNeon = vec3(1.0, 0.20, 0.68);
      vec3 rightNeon = vec3(0.14, 0.88, 1.0);
      vec3 neonWash = mix(leftNeon, rightNeon, smoothstep(0.18, 0.82, uv.x + sin(u_time * 0.35) * 0.12));
      composePremul(outRgb, outA, neonWash, clamp(lowBand * neonAmp * pulse * 0.26, 0.0, 0.30), 0.68);
    }

    // 5e. Wildfire Smoke Haze & Smoldering Horizon Glow
    if (u_wildfireHaze > 0.01) {
      float smolderBand = smoothstep(0.42, 1.0, uv.y);
      float flicker = 0.84 + 0.16 * sin(u_time * 2.4 + uv.x * 4.5);
      vec3 daySmoke = vec3(0.84, 0.46, 0.18);
      vec3 nightEmber = vec3(0.95, 0.30, 0.10);
      vec3 fireCol = mix(daySmoke, nightEmber, smoothstep(0.3, 0.85, u_night));
      composePremul(outRgb, outA, fireCol, clamp(smolderBand * u_wildfireHaze * flicker * 0.34, 0.0, 0.38), 0.56);
    }

    // 5f. Canopy Overhead Komorebi Shading Vignette (forest canopy / pergola exposure)
    if (u_isCanopy > 0.5) {
      float topCanopy = smoothstep(0.42, 0.0, uv.y);
      float dap = sampleNoise2(vec2(uv.x * 4.2 + sin(u_time * 0.35) * 0.18, uv.y * 3.4)).x;
      float shade = topCanopy * smoothstep(0.32, 0.78, dap) * 0.28;
      vec3 leafShade = mix(vec3(0.06, 0.16, 0.08), vec3(0.03, 0.07, 0.09), u_night);
      composePremul(outRgb, outA, leafShade, shade, 0.0);
    }

    // 6. Horizon Mie scattering & twilight glow gradient
    if (u_horizonOpacity > 0.003) {
      float hGrad = pow(max(0.0001, smoothstep(0.36, 1.0, uv.y)), 1.45);
      vec3 hCol = mix(u_horizonColor.rgb, u_bgEnd.rgb, 0.28);
      float hAlpha = clamp(hGrad * u_horizonOpacity * (0.48 + u_horizonColor.a * 0.8), 0.0, 0.82);
      composePremul(outRgb, outA, hCol, hAlpha, 0.25);
    }

    // 7. Volumetric domain-warped fog, rolling valley mist & haboob sandstorm
    // Skip multi-octave FBM in clear skies where ambient mist is trace (< 4.5%)
    float fogStrength = max(u_fogOpacity, u_mistOpacity * 0.78);
    if (fogStrength > 0.045) {
      vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
      float speed = (0.036 + u_isSandstorm * 0.085) * u_windX;
      vec2 flow = vec2(speed * u_time, -0.012 * u_time);

      // Adaptive FBM detail based on u_fogQuality:
      // 1.0 (High): 9 taps (fbm2Vec + fbm3 + fbm4)
      // 0.5 (Balanced): 6 taps (sampleNoise2 + fbm2Vec + fbm3)
      // 0.0 (Performance/Eco): 3 taps (sampleNoise2 + dual-channel fbm2Vec)
      float farBank;
      float nearBank;
      if (u_fogQuality > 0.75) {
        vec2 q = fbm2Vec(p * 1.65 - flow * 0.72);
        farBank = fbm3(p * 1.35 + q * 0.85 - flow * 0.55);
        nearBank = fbm4(p * 2.65 + q * 1.25 - flow * 1.15);
      } else if (u_fogQuality > 0.25) {
        vec2 q = sampleNoise2(p * 1.65 - flow * 0.72);
        farBank = fbm2Vec(p * 1.35 + q * 0.85 - flow * 0.55).x;
        nearBank = fbm3(p * 2.65 + q * 1.25 - flow * 1.15);
      } else {
        vec2 q = sampleNoise2(p * 1.65 - flow * 0.72);
        vec2 banks = fbm2Vec(p * 2.15 + q * 1.05 - flow * 0.90);
        farBank = banks.x;
        nearBank = banks.y;
      }

      float fFar = smoothstep(0.30, 0.82, farBank);
      float fNear = smoothstep(0.36, 0.84, nearBank);

      float verticalProfile = mix(
        smoothstep(0.18, 0.98, uv.y),
        smoothstep(-0.05, 0.88, uv.y),
        clamp(u_fogOpacity * 1.35, 0.0, 1.0)
      );
      float density = (fFar * 0.46 + fNear * 0.68) * mix(0.42, 1.28, verticalProfile);

      vec3 fogCol;
      if (u_isSandstorm > 0.5) {
        vec3 deepOchre = vec3(0.74, 0.51, 0.29);
        vec3 brightSand = vec3(0.93, 0.77, 0.54);
        fogCol = mix(deepOchre, brightSand, clamp(fNear * 0.8 + (1.0 - uv.y) * 0.3, 0.0, 1.0));
      } else {
        vec3 baseMist = mix(u_fogColor.rgb, u_mistColor.rgb, smoothstep(0.35, 0.95, uv.y));
        float skyLuma = dot(u_bgMid.rgb, vec3(0.299, 0.587, 0.114));
        float pearlWeight = smoothstep(0.14, 0.48, skyLuma) * 0.32;
        vec3 pearlCrest = mix(baseMist, vec3(0.94, 0.97, 1.0), pearlWeight);
        fogCol = mix(baseMist, pearlCrest, fNear * 0.65);
      }

      float fAlpha = clamp(density * fogStrength * 1.18, 0.0, 0.86);
      composePremul(outRgb, outA, fogCol, fAlpha, 0.08);
    } else if (fogStrength > 0.004) {
      float hazeGrad = smoothstep(0.28, 1.0, uv.y);
      vec3 baseMist = mix(u_fogColor.rgb, u_mistColor.rgb, hazeGrad);
      float fAlpha = clamp(hazeGrad * fogStrength * 0.82, 0.0, 0.12);
      composePremul(outRgb, outA, baseMist, fAlpha, 0.08);
    }

    // 8. Indoor windowpane glass reflection sheen, moving vehicle cabin sheen, reactive frost glass & warm interior hearth glow
    if (u_isIndoor > 0.5 || u_isVehicle > 0.5 || u_isSpace > 0.5) {
      float edgeDist = length((uv - 0.5) * vec2(1.0, 1.0));
      float edgeVignette = smoothstep(0.38, 0.78, edgeDist) * (u_isSpace > 0.5 ? 0.15 : u_isVehicle > 0.5 ? 0.11 : 0.085);
      float sheenSweep = u_isVehicle > 0.5 ? fract(u_time * 0.22) * 0.95 : 0.58;
      float diagSheen = exp(-sq((uv.x * 0.75 + uv.y * 0.65 - sheenSweep) * 5.5)) * 0.045;
      vec3 glassTint = u_isSpace > 0.5 ? vec3(0.38, 0.54, 0.84) : vec3(0.68, 0.80, 0.94);
      composePremul(outRgb, outA, glassTint, edgeVignette + diagSheen, 0.45);
    }
    if (u_frostGlass > 0.01) {
      float edgeDist = length((uv - 0.5) * vec2(1.18, 1.12));
      vec2 fNoise = sampleNoise2(uv * vec2(10.0 * aspect, 10.0));
      float crystal = smoothstep(0.46, 0.86, edgeDist + (fNoise.x - 0.5) * 0.24);
      float frostAlpha = clamp(crystal * u_frostGlass * 0.42, 0.0, 0.46);
      vec3 frostCol = mix(vec3(0.76, 0.89, 1.0), vec3(0.95, 0.98, 1.0), fNoise.y);
      composePremul(outRgb, outA, frostCol, frostAlpha, 0.35);
    }
    if (u_indoorWarmth > 0.01) {
      float hearthPulse = 0.86 + 0.14 * sin(u_time * 2.9) * cos(u_time * 1.7 + 0.8);
      float bottomEdge = smoothstep(0.32, 0.98, uv.y) * (0.65 + 0.35 * smoothstep(0.28, 0.76, abs(uv.x - 0.5) * 2.0));
      vec3 hearthAmber = mix(vec3(0.95, 0.52, 0.18), vec3(1.0, 0.76, 0.42), smoothstep(0.5, 1.0, uv.y));
      composePremul(outRgb, outA, hearthAmber, clamp(bottomEdge * u_indoorWarmth * hearthPulse * 0.24, 0.0, 0.26), 0.68);
    }
    if (u_heatHaze > 0.01) {
      float heatBand = smoothstep(0.45, 0.98, uv.y) * u_heatHaze;
      vec3 heatTint = vec3(1.0, 0.78, 0.44);
      composePremul(outRgb, outA, heatTint, clamp(heatBand * 0.18, 0.0, 0.22), 0.55);
    }

    // 9. Multi-zone lightning atmospheric flash & colored firework sky-bloom illumination
    if (u_lightningFlash > 0.005) {
      vec2 lPos = vec2(u_lightningX, 0.16);
      float lDist = length(vec2((uv.x - lPos.x) * aspect, uv.y - lPos.y));
      float coreGlow = exp(-lDist * 2.8) * 0.68;
      float sheetGlow = exp(-uv.y * 1.6) * 0.28;
      float flashAmt = clamp((coreGlow + sheetGlow) * u_lightningFlash, 0.0, 0.88);
      vec3 boltSkyTint = mix(vec3(0.76, 0.86, 1.0), vec3(0.96, 0.98, 1.0), exp(-lDist * 5.0));
      composePremul(outRgb, outA, boltSkyTint, flashAmt, 0.78);
    }
    if (u_fireworkFlash > 0.005) {
      float fDist = length(vec2((uv.x - u_fireworkPos.x) * aspect, uv.y - u_fireworkPos.y));
      float fGlow = exp(-fDist * 3.4) * 0.62 + exp(-fDist * 1.6) * 0.22;
      float fAmt = clamp(fGlow * u_fireworkFlash, 0.0, 0.68);
      composePremul(outRgb, outA, mix(u_fireworkColor, vec3(1.0, 0.98, 0.94), exp(-fDist * 7.0) * 0.45), fAmt, 0.78);
    }

    if (u_fogQuality > 0.25) {
      float dither = (texture2D(u_noiseTex, gl_FragCoord.xy / 256.0).b - 0.5) / 255.0;
      outRgb = max(vec3(0.0), outRgb + dither * clamp(outA, 0.0, 1.0));
    }
    gl_FragColor = vec4(outRgb, clamp(outA, 0.0, 0.97));
  }
`;

/**
 * Fullscreen or top-band FBO blit shader (`u_ySpan` = 1.0 for atmosphere, ~0.68 for clouds).
 */
export const BLIT_VERTEX_SHADER = `
  attribute vec2 a_pos;
  varying vec2 v_texCoord;
  uniform float u_ySpan;

  void main() {
    v_texCoord = a_pos * 0.5 + 0.5;
    // Map a_pos.y from [-1..1] into [1.0 - 2.0 * u_ySpan .. 1.0] (top band of viewport)
    float clipY = mix(1.0 - 2.0 * u_ySpan, 1.0, a_pos.y * 0.5 + 0.5);
    gl_Position = vec4(a_pos.x, clipY, 0.0, 1.0);
  }
`;

export const BLIT_FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_texCoord;
  uniform sampler2D u_tex;

  void main() {
    gl_FragColor = texture2D(u_tex, v_texCoord);
  }
`;

/**
 * Instanced GPU-Animated Cloud Sprite Atlas Shader:
 * Evaluates cloud drift, sinusoidal bobbing, gentle billowing swell, and viewport scaling
 * directly in the vertex shader from a static instance buffer uploaded once per resize.
 */
export const CLOUD_VERTEX_SHADER = `
  attribute vec2 a_quad;        // [0..1, 0..1] unit quad corner
  attribute vec4 a_cloudGeom;   // x: baseX, y: baseY, z: widthPx, w: aspect
  attribute vec4 a_cloudMotion; // x: depth, y: speedFactor, z: bobAmp, w: bobPhase
  attribute vec4 a_cloudUv;     // x: u0, y: v0, z: u1, w: v1
  attribute float a_cloudOp;    // per-cloud opacityScale

  uniform vec2 u_clientSize;
  uniform float u_time;
  uniform float u_cloudWindAccum;
  uniform float u_cloudSizeScale;
  uniform float u_cloudMaxW;
  uniform float u_cloudMaxH;
  uniform float u_cloudBaseAlpha;
  uniform float u_ySpan;

  varying vec2 v_atlasUv;
  varying vec2 v_localUv;
  varying vec2 v_screenUv;
  varying float v_alpha;
  varying float v_depth;

  void main() {
    float baseX = a_cloudGeom.x;
    float baseY = a_cloudGeom.y;
    float widthPx = a_cloudGeom.z;
    float aspect = a_cloudGeom.w;

    float depth = a_cloudMotion.x;
    float speedFactor = a_cloudMotion.y;
    float bobAmp = a_cloudMotion.z;
    float bobPhase = a_cloudMotion.w;

    float cloudAlpha = clamp(u_cloudBaseAlpha * a_cloudOp, 0.0, 0.92);
    if (cloudAlpha <= 0.004) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      v_atlasUv = vec2(0.0);
      v_localUv = vec2(0.0);
      v_screenUv = vec2(0.0);
      v_alpha = 0.0;
      v_depth = depth;
      return;
    }

    float safeW = max(1.0, u_clientSize.x);
    float safeH = max(1.0, u_clientSize.y);

    float driftedX = mod(baseX + u_cloudWindAccum * speedFactor + 0.4, 1.68) - 0.4;
    float wNorm = clamp((widthPx * u_cloudSizeScale) / safeW, 0.22, u_cloudMaxW);
    float hNorm = (wNorm * safeW * aspect) / safeH;
    if (hNorm > u_cloudMaxH) {
      hNorm = u_cloudMaxH;
      wNorm = (hNorm * safeH) / max(1.0, safeW * aspect);
    }

    float bobY = sin(u_time * 0.28 + bobPhase) * bobAmp;
    float swell = 1.0 + sin(u_time * 0.22 + bobPhase * 0.7) * 0.025;

    float halfW = wNorm * 0.5 * swell;
    float halfH = hNorm * 0.5 * swell;
    float cx = driftedX + wNorm * 0.35;
    float cy = baseY + hNorm * 0.42 + bobY;

    vec2 screenPos = vec2(
      mix(cx - halfW, cx + halfW, a_quad.x),
      mix(cy - halfH, cy + halfH, a_quad.y)
    );

    v_atlasUv = vec2(
      mix(a_cloudUv.x, a_cloudUv.z, a_quad.x),
      mix(a_cloudUv.y, a_cloudUv.w, a_quad.y)
    );
    v_localUv = a_quad;
    v_screenUv = screenPos;
    v_alpha = cloudAlpha;
    v_depth = depth;

    // Map y in [0..u_ySpan] onto [-1..1] clip space of the cloud FBO (or full canvas when u_ySpan = 1.0)
    float clipX = screenPos.x * 2.0 - 1.0;
    float clipY = 1.0 - (screenPos.y / max(0.01, u_ySpan)) * 2.0;
    gl_Position = vec4(clipX, clipY, 0.0, 1.0);
  }
`;

export const CLOUD_FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  varying vec2 v_atlasUv;
  varying vec2 v_localUv;
  varying vec2 v_screenUv;
  varying float v_alpha;
  varying float v_depth;

  uniform sampler2D u_atlas;
  uniform float u_aspect;
  uniform vec4 u_cloudCore;
  uniform vec4 u_cloudEdge;
  uniform vec4 u_rimLight;
  uniform vec4 u_underGlow;
  uniform vec4 u_shadowTint;
  uniform float u_underGlowStrength;
  uniform float u_detailStrength;
  uniform float u_lightningFlash;
  uniform float u_lightningX;
  uniform float u_frontMask;

  void main() {
    // Single texture tap: feathering, puff relief, and contour rims are pre-baked
    // once into RGBA during atlas construction (R=relief, G=topRim/shadow, B=bottomRim, A=softAlpha).
    vec4 baked = texture2D(u_atlas, v_atlasUv);
    float softAlpha = baked.a;
    float diffUp = (baked.g - 0.5) * 2.0;
    float aUp = clamp(softAlpha - diffUp, 0.0, 1.0);
    float dropShadow = clamp(aUp * 0.65 - softAlpha, 0.0, 1.0) * 0.22;

    if (softAlpha < 0.008 && (dropShadow < 0.008 || baked.g < 0.25)) {
      discard;
    }

    float topRim = clamp(diffUp * 2.35, 0.0, 1.0) * smoothstep(0.72, 0.12, v_localUv.y);
    float bottomRim = baked.b * smoothstep(0.35, 0.92, v_localUv.y);
    float puffRelief = 0.55 + baked.r * 0.53;
    float interiorMask = smoothstep(0.32, 0.88, softAlpha);

    vec3 crownCol = mix(u_cloudCore.rgb, u_cloudEdge.rgb, 0.72);
    vec3 midCol = u_cloudCore.rgb;
    vec3 baseCol = mix(u_cloudCore.rgb * 0.72, u_shadowTint.rgb, 0.52);

    float vy = clamp(v_localUv.y, 0.0, 1.0);
    vec3 bodyCol = vy < 0.54
      ? mix(crownCol, midCol, smoothstep(0.08, 0.54, vy))
      : mix(midCol, baseCol, smoothstep(0.54, 0.96, vy));

    bodyCol *= mix(1.0, puffRelief, u_detailStrength);
    bodyCol = mix(bodyCol, u_rimLight.rgb, topRim * 0.62);
    bodyCol = mix(bodyCol, u_underGlow.rgb, bottomRim * u_underGlowStrength);
    bodyCol = mix(u_shadowTint.rgb * 1.12, bodyCol, 0.68 + 0.32 * v_depth);

    if (u_lightningFlash > 0.008) {
      float distToBolt = length(vec2((v_screenUv.x - u_lightningX) * u_aspect, (v_screenUv.y - 0.18) * 1.15));
      float scatterField = exp(-distToBolt * 2.85) * u_lightningFlash;
      float silverLining = 0.45 + 0.85 * (1.0 - interiorMask * 0.65) + topRim * 0.6;
      bodyCol += vec3(0.78, 0.89, 1.0) * scatterField * silverLining * 1.15;
    }

    float maskScale = 1.0;
    if (u_frontMask > 0.5) {
      float centerDist = length((v_screenUv - 0.5) * vec2(2.0, 2.0));
      maskScale = mix(0.30, 1.0, smoothstep(0.0, 0.82, centerDist));
    }

    float finalAlpha = clamp(softAlpha * v_alpha * maskScale, 0.0, 0.95);
    float shadowAlpha = clamp(dropShadow * v_alpha * maskScale, 0.0, 0.35);

    vec3 premul = bodyCol * finalAlpha + (u_shadowTint.rgb * 0.25) * shadowAlpha;
    float totalA = clamp(finalAlpha + shadowAlpha, 0.0, 0.96);
    gl_FragColor = vec4(premul, totalA);
  }
`;

/**
 * Shared single-tap branch-free fragment shader for ALL 16 pre-baked particle sprites.
 * Replaces 13 heavy transcendental SDF branches with 1 hardware texture fetch and
 * minimal register pressure for maximum GPU wave occupancy at 60 FPS.
 */
export const SPRITE_FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  varying vec2 v_atlasUv;
  varying vec2 v_screenUv;
  varying vec4 v_colorA;
  varying vec4 v_colorB;
  varying float v_extraRimAlpha;
  varying float v_minCenter;

  uniform sampler2D u_spriteAtlas;
  uniform float u_frontMask;
  uniform float u_bgContrast;

  void main() {
    vec4 s = texture2D(u_spriteAtlas, v_atlasUv);
    float spec = clamp((s.g - 0.5) * 2.0, 0.0, 1.0);
    float dark = clamp((0.5 - s.g) * 2.0, 0.0, 1.0);

    float baseA = s.a;
    float addRimA = dark * v_extraRimAlpha;
    float shapeA = baseA + addRimA;
    if (shapeA < 0.003) {
      discard;
    }

    vec3 col = mix(v_colorB.rgb, v_colorA.rgb, s.r);
    if (dark > 0.001) {
      float rimMix = v_extraRimAlpha > 0.001
        ? clamp(addRimA / max(0.0001, shapeA), 0.0, 1.0)
        : dark * 0.65;
      col = mix(col, vec3(0.09, 0.16, 0.28), rimMix);
    }
    col = mix(col, vec3(1.0), spec);

    float alpha = clamp(shapeA * v_colorA.a, 0.0, 1.0);
    if (u_frontMask > 0.5) {
      float centerDist = length((v_screenUv - 0.5) * vec2(2.0, 2.0));
      alpha *= mix(v_minCenter, 1.0, smoothstep(0.0, 0.80, centerDist));
    }

    float glowMix = s.b * (baseA / max(0.0001, shapeA));
    float effectiveGlow = clamp(glowMix * (1.0 - u_bgContrast * 0.52), 0.0, 0.84);
    float blockA = alpha * (1.0 - effectiveGlow);
    gl_FragColor = vec4(col * alpha, blockA);
  }
`;

/**
 * Helper GLSL snippet embedded in instanced sprite vertex shaders to map an 8x8 atlas
 * cell index (with 4px transparent padding on each side of a 64px cell in a 512x512 atlas)
 * into UV space.
 */
const ATLAS_CELL_UV_GLSL = `
  vec2 computeSpriteAtlasUv(float cellIdx, vec2 localUv, vec2 flipMask) {
    float c = floor(cellIdx + 0.5);
    float col = mod(c, 8.0);
    float row = floor(c * 0.125);
    vec2 uv = mix(localUv, 1.0 - localUv, flipMask);
    float u0 = (col * 64.0 + 4.0) / 512.0;
    float v0 = (row * 64.0 + 4.0) / 512.0;
    float span = 56.0 / 512.0;
    return vec2(u0 + uv.x * span, v0 + uv.y * span);
  }
`;

/**
 * GPU-Animated Instanced Starfield Vertex Shader (0 per-frame CPU updates or uploads).
 */
export const GPU_STAR_VERTEX_SHADER = `
  attribute vec2 a_quad;
  attribute vec4 a_starPos;    // x, y, sizePx, opacity
  attribute vec4 a_starAnim;   // twinkleFreq, phase, cellIdx (0 or 1), unused
  attribute vec4 a_starCore;   // r, g, b, 1
  attribute vec4 a_starHalo;   // r, g, b, 1

  uniform vec2 u_clientSize;
  uniform float u_time;
  uniform float u_starOpacity;
  uniform float u_sizeScale;

  varying vec2 v_atlasUv;
  varying vec2 v_screenUv;
  varying vec4 v_colorA;
  varying vec4 v_colorB;
  varying float v_extraRimAlpha;
  varying float v_minCenter;

  ${ATLAS_CELL_UV_GLSL}

  void main() {
    float twinkle = 0.58 + 0.42 * sin(u_time * a_starAnim.x + a_starAnim.y);
    float alpha = clamp(u_starOpacity * a_starPos.w * twinkle, 0.0, 0.98);
    if (alpha < 0.01) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      v_atlasUv = vec2(0.0);
      v_screenUv = vec2(0.0);
      v_colorA = vec4(0.0);
      v_colorB = vec4(0.0);
      v_extraRimAlpha = 0.0;
      v_minCenter = 0.30;
      return;
    }

    float rPx = a_starPos.z * u_sizeScale;
    vec2 local = a_quad * 2.0 - 1.0;
    vec2 screenPos = a_starPos.xy + local * vec2(rPx / max(1.0, u_clientSize.x), rPx / max(1.0, u_clientSize.y));

    v_atlasUv = computeSpriteAtlasUv(a_starAnim.z, a_quad, vec2(0.0));
    v_screenUv = screenPos;
    v_colorA = vec4(a_starCore.rgb, alpha);
    v_colorB = vec4(a_starHalo.rgb, alpha);
    v_extraRimAlpha = 0.0;
    v_minCenter = 0.30;

    gl_Position = vec4(screenPos.x * 2.0 - 1.0, 1.0 - screenPos.y * 2.0, 0.0, 1.0);
  }
`;

/**
 * GPU-Animated Instanced Raindrop Vertex Shader (0 per-frame CPU updates or uploads).
 * Pairs with dedicated branch-free `RAIN_FRAGMENT_SHADER` so ultra-thin 2-4px streaks
 * render with exact subpixel crispness and zero mipmap dilution.
 */
export const GPU_RAIN_VERTEX_SHADER = `
  attribute vec2 a_quad;
  attribute vec4 a_rainSeed;  // seedX, seedY, lengthPx, widthPx
  attribute vec3 a_rainMeta;  // speed, depth, threshold

  uniform vec2 u_clientSize;
  uniform float u_rainFallAccum;
  uniform float u_rainDriftAccum;
  uniform float u_visibleDensity;
  uniform float u_rainOpacity;
  uniform float u_sizeScale;
  uniform float u_verticalSpanScale;
  uniform vec2 u_angleCosSin; // cos(quadAngle), sin(quadAngle)
  uniform vec3 u_colorA;
  uniform vec3 u_colorB;

  varying vec2 v_uv;
  varying vec2 v_screenUv;
  varying vec4 v_colorA;
  varying vec4 v_colorB;

  void main() {
    float densityScale = clamp((u_visibleDensity - a_rainMeta.z) / 0.09, 0.0, 1.0);
    if (densityScale <= 0.01) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      v_uv = vec2(0.0);
      v_screenUv = vec2(0.0);
      v_colorA = vec4(0.0);
      v_colorB = vec4(0.0);
      return;
    }

    float speed = a_rainMeta.x;
    float depth = a_rainMeta.y;

    float rawY = a_rainSeed.y + u_rainFallAccum * speed;
    float wrapCount = floor((rawY + 0.09) / 1.18);
    float y = rawY - wrapCount * 1.18;
    float x = mod(a_rainSeed.x + u_rainDriftAccum * speed + wrapCount * 0.373 + 0.12, 1.24) - 0.12;

    float halfW = a_rainSeed.w * 0.5 * u_sizeScale;
    float halfH = a_rainSeed.z * 0.5 * u_sizeScale * u_verticalSpanScale;
    vec2 local = a_quad * 2.0 - 1.0;

    float invW = 1.0 / max(1.0, u_clientSize.x);
    float invH = 1.0 / max(1.0, u_clientSize.y);
    float cosA = u_angleCosSin.x;
    float sinA = u_angleCosSin.y;

    vec2 offset = vec2(
      (local.x * cosA * halfW - local.y * sinA * halfH) * invW,
      (local.x * sinA * halfW + local.y * cosA * halfH) * invH
    );
    vec2 screenPos = vec2(x, y) + offset;

    float alpha = clamp(u_rainOpacity * densityScale * (0.38 + depth * 0.58), 0.02, 0.95);

    v_uv = a_quad;
    v_screenUv = screenPos;
    v_colorA = vec4(u_colorA, alpha);
    v_colorB = vec4(u_colorB, alpha);

    gl_Position = vec4(screenPos.x * 2.0 - 1.0, 1.0 - screenPos.y * 2.0, 0.0, 1.0);
  }
`;

/**
 * Dedicated branch-free analytical raindrop fragment shader: renders crisp 5-stop
 * longitudinal silver streaks, bulbous specular heads, and adaptive contrast rims
 * with zero texture-mipmap blurring on narrow 2-4px quads.
 */
export const RAIN_FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  varying vec2 v_uv;
  varying vec2 v_screenUv;
  varying vec4 v_colorA;
  varying vec4 v_colorB;

  uniform float u_frontMask;
  uniform float u_bgContrast;

  float sq(float x) {
    return x * x;
  }

  void main() {
    float px = v_uv.x * 2.0 - 1.0;
    float t = v_uv.y;
    float headBell = max(0.0, 1.0 - sq((t - 0.94) * 9.5));
    float headBulge = 1.0 + 0.42 * headBell * headBell;
    float xDist = abs(px) / headBulge;

    float bodyProfile = smoothstep(0.54, 0.08, xDist);
    float glowBell = max(0.0, 1.0 - xDist * xDist * 1.15);
    float outerGlow = glowBell * glowBell * 0.34 * smoothstep(0.0, 0.35, t);
    float contrastRim = smoothstep(0.96, 0.44, xDist) * (1.0 - bodyProfile) * u_bgContrast * 0.42;

    float longAlpha = smoothstep(0.0, 0.16, t) * (t * (1.14 - 0.14 * t)) * smoothstep(1.0, 0.955, t);
    float headSpec = smoothstep(0.76, 0.96, t);

    vec3 streakCol = mix(v_colorA.rgb, v_colorB.rgb, smoothstep(0.22, 0.82, t));
    streakCol = mix(streakCol, vec3(1.0), headSpec * 0.88);
    vec3 rimCol = vec3(0.11, 0.19, 0.30);

    float brightWeight = bodyProfile + outerGlow;
    float totalWeight = brightWeight + contrastRim;
    float alpha = totalWeight * longAlpha * v_colorA.a;
    if (alpha < 0.003) {
      discard;
    }

    vec3 col = totalWeight > 0.0001
      ? mix(rimCol, streakCol, clamp(brightWeight / totalWeight, 0.0, 1.0))
      : streakCol;

    if (u_frontMask > 0.5) {
      float centerDist = length((v_screenUv - 0.5) * vec2(2.0, 2.0));
      alpha *= mix(0.30, 1.0, smoothstep(0.0, 0.80, centerDist));
    }

    alpha = clamp(alpha, 0.0, 1.0);
    float glowMix = (0.28 + headSpec * 0.35) * clamp(brightWeight / max(0.0001, totalWeight), 0.0, 1.0);
    float effectiveGlow = clamp(glowMix * (1.0 - u_bgContrast * 0.52), 0.0, 0.84);
    float blockA = alpha * (1.0 - effectiveGlow);
    gl_FragColor = vec4(col * alpha, blockA);
  }
`;

/**
 * GPU-Animated Instanced Snowflake Vertex Shader (0 per-frame CPU updates or uploads).
 */
export const GPU_SNOW_VERTEX_SHADER = `
  attribute vec2 a_quad;
  attribute vec4 a_snowSeed;   // seedX, seedY, sizePx, speedY
  attribute vec4 a_snowSway;   // swayAmp, swayFreq, phase, crystalParam
  attribute float a_snowOp;    // opacity

  uniform vec2 u_clientSize;
  uniform float u_time;
  uniform float u_snowWindAccum;
  uniform float u_snowOpacity;
  uniform float u_sizeScale;
  uniform vec3 u_colorA;
  uniform vec3 u_colorB;

  varying vec2 v_atlasUv;
  varying vec2 v_screenUv;
  varying vec4 v_colorA;
  varying vec4 v_colorB;
  varying float v_extraRimAlpha;
  varying float v_minCenter;

  ${ATLAS_CELL_UV_GLSL}

  void main() {
    float rawY = a_snowSeed.y + u_time * a_snowSeed.w;
    float wrapCount = floor((rawY + 0.05) / 1.10);
    float y = rawY - wrapCount * 1.10;
    float swayOffset = -cos(u_time * a_snowSway.y + a_snowSway.z) * (a_snowSway.x / max(0.2, a_snowSway.y));
    float x = mod(a_snowSeed.x + u_snowWindAccum + wrapCount * 0.618034 + swayOffset + 0.05, 1.10) - 0.05;

    float shimmer = 0.76 + 0.24 * sin(u_time * 2.3 + a_snowSway.z);
    float alpha = clamp(u_snowOpacity * a_snowOp * shimmer, 0.02, 0.95);
    float rPx = a_snowSeed.z * u_sizeScale;

    float isCrystal = step(0.55, a_snowSway.w);
    float angle = isCrystal * (a_snowSway.w * 6.2831853 + u_time * 0.45);
    float cosA = cos(angle);
    float sinA = sin(angle);

    vec2 local = a_quad * 2.0 - 1.0;
    float invW = 1.0 / max(1.0, u_clientSize.x);
    float invH = 1.0 / max(1.0, u_clientSize.y);
    vec2 offset = vec2(
      (local.x * cosA - local.y * sinA) * rPx * invW,
      (local.x * sinA + local.y * cosA) * rPx * invH
    );
    vec2 screenPos = vec2(x, y) + offset;

    float cellIdx = mix(3.0, 4.0, isCrystal);
    v_atlasUv = computeSpriteAtlasUv(cellIdx, a_quad, vec2(0.0));
    v_screenUv = screenPos;
    v_colorA = vec4(u_colorA, alpha);
    v_colorB = vec4(u_colorB, alpha);
    v_extraRimAlpha = 0.0;
    v_minCenter = 0.30;

    gl_Position = vec4(screenPos.x * 2.0 - 1.0, 1.0 - screenPos.y * 2.0, 0.0, 1.0);
  }
`;

/**
 * Compact Instanced Sprite Vertex Shader for lightweight streamed pools
 * (motes, blossoms, embers, fireflies, ashfall, sand streaks, frost corners,
 * indoor window droplets + trails, and lightning segments).
 * Uses 14 floats per instance (6x smaller than 6-vertex CPU quad expansion).
 */
export const INSTANCED_SPRITE_VERTEX_SHADER = `
  attribute vec2 a_quad;
  attribute vec4 a_instPosSize;  // cxNorm, cyNorm, halfWidthPx, halfHeightPx
  attribute vec4 a_instMeta;     // angleRad, cellIdx, flags (bit0:flipX, bit1:flipY, bit2:windowMinCenter), extraRimAlpha
  attribute vec4 a_instColorA;   // r, g, b, alpha
  attribute vec4 a_instColorB;   // r, g, b, unused

  uniform vec2 u_clientSize;

  varying vec2 v_atlasUv;
  varying vec2 v_screenUv;
  varying vec4 v_colorA;
  varying vec4 v_colorB;
  varying float v_extraRimAlpha;
  varying float v_minCenter;

  ${ATLAS_CELL_UV_GLSL}

  void main() {
    vec2 local = a_quad * 2.0 - 1.0;
    float cosA = cos(a_instMeta.x);
    float sinA = sin(a_instMeta.x);
    float hw = a_instPosSize.z;
    float hh = a_instPosSize.w;
    float invW = 1.0 / max(1.0, u_clientSize.x);
    float invH = 1.0 / max(1.0, u_clientSize.y);

    vec2 offset = vec2(
      (local.x * cosA * hw - local.y * sinA * hh) * invW,
      (local.x * sinA * hw + local.y * cosA * hh) * invH
    );
    vec2 screenPos = a_instPosSize.xy + offset;

    float flags = floor(a_instMeta.z + 0.5);
    float flipX = mod(flags, 2.0);
    float flipY = mod(floor(flags * 0.5), 2.0);
    float isWindow = mod(floor(flags * 0.25), 2.0);

    v_atlasUv = computeSpriteAtlasUv(a_instMeta.y, a_quad, vec2(flipX, flipY));
    v_screenUv = screenPos;
    v_colorA = a_instColorA;
    v_colorB = a_instColorB;
    v_extraRimAlpha = a_instMeta.w;
    v_minCenter = mix(0.30, 0.52, isWindow);

    gl_Position = vec4(screenPos.x * 2.0 - 1.0, 1.0 - screenPos.y * 2.0, 0.0, 1.0);
  }
`;

/**
 * Compact Instanced Vertex Shader for the 4 dynamically-morphing SDF particle kinds
 * (MOON phase disc, expanding RIPPLE, leaping SPLASH crown, undulating WIND_GUST).
 */
export const PARTICLE_VERTEX_SHADER = `
  attribute vec2 a_quad;
  attribute vec4 a_instPosSize;  // cxNorm, cyNorm, halfWidthPx, halfHeightPx
  attribute vec4 a_instMeta;     // angleRad, kind, param, unused
  attribute vec4 a_instColorA;   // r, g, b, alpha
  attribute vec4 a_instColorB;   // r, g, b, alpha

  uniform vec2 u_clientSize;

  varying vec2 v_uv;
  varying vec2 v_screenUv;
  varying float v_kind;
  varying float v_param;
  varying vec4 v_colorA;
  varying vec4 v_colorB;

  void main() {
    vec2 local = a_quad * 2.0 - 1.0;
    float cosA = cos(a_instMeta.x);
    float sinA = sin(a_instMeta.x);
    float hw = a_instPosSize.z;
    float hh = a_instPosSize.w;
    float invW = 1.0 / max(1.0, u_clientSize.x);
    float invH = 1.0 / max(1.0, u_clientSize.y);

    vec2 offset = vec2(
      (local.x * cosA * hw - local.y * sinA * hh) * invW,
      (local.x * sinA * hw + local.y * cosA * hh) * invH
    );
    vec2 screenPos = a_instPosSize.xy + offset;

    v_uv = a_quad;
    v_screenUv = screenPos;
    v_kind = a_instMeta.y;
    v_param = a_instMeta.z;
    v_colorA = a_instColorA;
    v_colorB = a_instColorB;

    gl_Position = vec4(screenPos.x * 2.0 - 1.0, 1.0 - screenPos.y * 2.0, 0.0, 1.0);
  }
`;

/**
 * Lean 4-branch SDF Fragment Shader for genuinely dynamic animated shapes:
 * - kind 1: MOON (3D spherical phase-lit lunar disc with maria & corona)
 * - kind 3: RIPPLE (expanding perspective elliptical dual-ring water gradient)
 * - kind 4: SPLASH (parabolic crown arc + 3 leaping specular droplets)
 * - kind 5: WIND_GUST (undulating sinusoidal wind-stream ribbon)
 */
export const PARTICLE_FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  varying vec2 v_uv;
  varying vec2 v_screenUv;
  varying float v_kind;
  varying float v_param;
  varying vec4 v_colorA;
  varying vec4 v_colorB;

  uniform sampler2D u_noiseTex;
  uniform float u_frontMask;
  uniform float u_bgContrast;

  float sq(float x) {
    return x * x;
  }

  float fastExpNeg(float x) {
    float t = max(0.0, 1.0 - x * 0.25);
    t *= t;
    return t * t;
  }

  float sampleMariaNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return texture2D(u_noiseTex, (i + u + 0.5) / 256.0).r;
  }

  void main() {
    vec2 p = v_uv * 2.0 - 1.0;
    int kind = int(v_kind + 0.5);

    vec3 col = vec3(0.0);
    float alpha = 0.0;
    float glowMix = 0.0;

    if (kind == 1) {
      // MOON: Multi-stop atmospheric corona + crisp 3D spherical phase-lit lunar disc with maria
      float r = length(p);
      if (r >= 1.0) discard;
      float discR = 0.30;
      float corona = (exp(-r * 3.6) * 0.52 + exp(-r * 7.5) * 0.35) * smoothstep(1.0, 0.25, r);
      vec3 coronaCol = v_colorB.rgb;
      float coronaA = corona * v_colorB.a;

      if (r < discR * 1.06) {
        float discMask = smoothstep(discR * 1.03, discR * 0.94, r);
        vec2 np = p / discR;
        float z = sqrt(max(0.0, 1.0 - dot(np, np)));
        float phaseAngle = v_param * 6.2831853;
        vec3 lightDir = normalize(vec3(sin(phaseAngle), -0.08, -cos(phaseAngle)));
        float ndotl = dot(vec3(np.x, -np.y, z), lightDir);
        float lit = smoothstep(-0.07, 0.14, ndotl);

        float maria1 = sampleMariaNoise(np * 2.4 + vec2(1.7, 3.1));
        float maria2 = sampleMariaNoise(np * 5.2 - vec2(0.8, 2.4));
        float surfaceAlbedo = 0.84 + 0.16 * smoothstep(0.32, 0.74, maria1 * 0.68 + maria2 * 0.32);
        float limb = 0.86 + 0.14 * z;

        vec3 litMoon = v_colorA.rgb * surfaceAlbedo * limb;
        vec3 earthshine = vec3(0.16, 0.23, 0.36) * surfaceAlbedo;
        vec3 moonRgb = mix(earthshine, litMoon, lit);

        float mA = discMask * v_colorA.a;
        col = mix(coronaCol, moonRgb, clamp(mA / max(0.001, mA + coronaA * (1.0 - discMask)), 0.0, 1.0));
        alpha = max(mA, coronaA);
        glowMix = mix(0.68, 0.12, discMask);
      } else {
        col = coronaCol;
        alpha = coronaA;
        glowMix = 0.72;
      }
    } else if (kind == 3) {
      // RIPPLE: Expanding perspective elliptical dual-ring water gradient + soft glow
      float r = length(p);
      if (r >= 1.0) discard;
      float ringR = 0.42 + v_param * 0.46;
      float ring1 = fastExpNeg(sq((r - ringR) * 11.5));
      float ring2 = fastExpNeg(sq((r - ringR * 0.64) * 13.0)) * 0.42;
      float glow = fastExpNeg(sq((r - ringR) * 4.5)) * 0.26;
      float specArc = 0.72 + 0.28 * abs(p.y / max(0.05, r));
      col = mix(v_colorA.rgb, v_colorB.rgb, clamp(ring1 + specArc * 0.3, 0.0, 1.0));
      alpha = clamp((ring1 + ring2 + glow) * smoothstep(1.0, 0.84, r), 0.0, 1.0) * v_colorA.a;
      glowMix = 0.38;
    } else if (kind == 4) {
      // SPLASH: Parabolic water crown rim + 3 leaping specular micro-droplets
      float lift = sin(clamp(v_param / 0.65, 0.0, 1.0) * 3.14159);
      vec2 arcP = vec2(p.x * 1.15, (p.y - 0.42) * 2.2);
      float arcR = length(arcP);
      float crownArc = fastExpNeg(sq((arcR - (0.45 + v_param * 0.35)) * 8.5)) * smoothstep(0.45, 0.05, p.y);

      float spread = 0.25 + v_param * 0.48;
      vec2 dLeft = p - vec2(-spread, 0.35 - lift * 0.78);
      vec2 dMid = p - vec2(0.0, 0.22 - lift * 1.05);
      vec2 dRight = p - vec2(spread, 0.38 - lift * 0.72);
      float drops = fastExpNeg(dot(dLeft, dLeft) * 46.0)
                  + fastExpNeg(dot(dMid, dMid) * 42.0)
                  + fastExpNeg(dot(dRight, dRight) * 46.0);

      float total = clamp(crownArc * 0.78 + drops, 0.0, 1.0);
      col = mix(v_colorA.rgb, vec3(1.0), clamp(drops, 0.0, 1.0));
      alpha = total * v_colorA.a;
      glowMix = 0.42;
    } else if (kind == 5) {
      // WIND GUST: Delicate progressive air-current filament that traces itself across an arc and dissolves
      // v_param sign encodes wind travel direction (+1 left->right, -1 right->left); magnitude is progress [0..1]
      float dir = v_param >= 0.0 ? 1.0 : -1.0;
      float prog = clamp(abs(v_param), 0.0, 1.0);
      float xAlong = dir > 0.0 ? v_uv.x : (1.0 - v_uv.x);

      // Leading tip draws ahead while trailing tail catches up and dissolves
      float head = smoothstep(0.0, 0.66, prog);
      float tail = smoothstep(0.24, 1.0, prog);
      float spanMask = smoothstep(tail - 0.16, tail + 0.08, xAlong)
                     * smoothstep(head + 0.05, head - 0.16, xAlong);

      // Gentle sweeping breeze arch with subtle organic lift (not a repeating sine sticker)
      float arc = sin(xAlong * 3.14159) * 0.30 + sin(xAlong * 5.4 - prog * 1.6) * 0.06;
      float distY = abs(p.y - arc);

      // Razor-fine filament that tapers to zero at both tip and tail
      float taper = smoothstep(0.0, 0.22, xAlong) * smoothstep(1.0, 0.78, xAlong);
      float filament = fastExpNeg(distY * distY * mix(64.0, 34.0, taper));
      float wisp = fastExpNeg(distY * distY * 10.0) * 0.20;

      float env = sin(prog * 3.14159);
      col = mix(v_colorB.rgb, v_colorA.rgb, filament);
      alpha = (filament * 0.72 + wisp) * spanMask * taper * env * v_colorA.a;
      glowMix = 0.26;
    }

    if (alpha < 0.003) {
      discard;
    }

    if (u_frontMask > 0.5) {
      float centerDist = length((v_screenUv - 0.5) * vec2(2.0, 2.0));
      alpha *= mix(0.30, 1.0, smoothstep(0.0, 0.80, centerDist));
    }

    alpha = clamp(alpha, 0.0, 1.0);
    float effectiveGlow = clamp(glowMix * (1.0 - u_bgContrast * 0.52), 0.0, 0.84);
    float blockA = alpha * (1.0 - effectiveGlow);
    gl_FragColor = vec4(col * alpha, blockA);
  }
`;
