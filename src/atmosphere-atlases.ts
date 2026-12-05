import { SPRITE_CELL } from "./atmosphere-shaders";
import { clamp } from "./shared";

export const NOISE_TEX_SIZE = 256;
export const SPRITE_ATLAS_SIZE = 512;
export const SPRITE_ATLAS_GRID = 8;
export const SPRITE_CELL_SIZE = SPRITE_ATLAS_SIZE / SPRITE_ATLAS_GRID; // 64
export const SPRITE_CELL_PAD = 4;
export const SPRITE_CELL_INNER = SPRITE_CELL_SIZE - SPRITE_CELL_PAD * 2; // 56
export const SPRITE_CELL_COUNT = Object.keys(SPRITE_CELL).length;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  const t = clamp(Math.abs(denom) < 1e-6 ? 0 : (x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash21Js(px: number, py: number): number {
  let x = (px * 127.1) % 1;
  let y = (py * 311.7) % 1;
  if (x < 0) x += 1;
  if (y < 0) y += 1;
  const d = x * (x + 34.23) + y * (y + 34.23);
  const p = (x + d) * (y + d);
  const r = p - Math.floor(p);
  return r < 0 ? r + 1 : r;
}

function noise2Js(px: number, py: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash21Js(ix, iy);
  const b = hash21Js(ix + 1, iy);
  const c = hash21Js(ix, iy + 1);
  const d = hash21Js(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}

function cellHashByte(x: number, y: number, salt: number): number {
  let h = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) & 0xff;
}

/**
 * Generates a deterministic 256x256 seamless RGBA noise texture used by
 * `ATMOSPHERE_FRAGMENT_SHADER` via `gl.REPEAT` + `gl.LINEAR` hardware bilinear
 * filtering:
 * - R & G: two independent uniform noise fields (so 1 fetch computes vec2 q in FBM)
 * - B: uncorrelated screen-space dither noise
 * - A: opaque 255
 */
export function generateSeamlessNoisePixels(size = NOISE_TEX_SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const rowOff = y * size;
    for (let x = 0; x < size; x += 1) {
      const idx = (rowOff + x) * 4;
      out[idx] = cellHashByte(x, y, 17);
      out[idx + 1] = cellHashByte((x + 37) & (size - 1), (y + 17) & (size - 1), 89);
      out[idx + 2] = cellHashByte(x, y, 241);
      out[idx + 3] = 255;
    }
  }
  return out;
}

interface BakedPixel {
  r: number; // colorA vs colorB mix [0..1]
  g: number; // signed specular (>0.5) / dark contrast rim (<0.5), 0.5 neutral
  b: number; // glowMix [0..1]
  a: number; // base shape alpha [0..1]
}

function evalSpriteCell(cell: number, uvX: number, uvY: number, out: BakedPixel): void {
  const px = uvX * 2 - 1;
  const py = uvY * 2 - 1;
  const r2 = px * px + py * py;

  out.r = 0.5;
  out.g = 0.5;
  out.b = 0;
  out.a = 0;

  switch (cell) {
    case SPRITE_CELL.STAR_PLAIN:
    case SPRITE_CELL.STAR_SPIKE: {
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const spikeWeight = cell === SPRITE_CELL.STAR_SPIKE ? 0.85 : 0;
      const core = Math.exp(-r2 * 28);
      const halo = Math.exp(-r * 3.8) * 0.52;
      const spikes =
        spikeWeight > 0
          ? (Math.exp(-Math.abs(px) * 18) * Math.exp(-Math.abs(py) * 3.2) +
              Math.exp(-Math.abs(py) * 18) * Math.exp(-Math.abs(px) * 3.2)) *
            spikeWeight
          : 0;
      const intensity = clamp(core + halo + spikes * 0.65, 0, 1) * smoothstep(1, 0.78, r);
      out.r = clamp(core * 1.35 + spikes * 0.5, 0, 1);
      out.g = 0.5;
      out.b = 0.72;
      out.a = intensity;
      return;
    }

    case SPRITE_CELL.RAIN: {
      const t = uvY;
      const headDelta = (t - 0.94) * 14;
      const headBulge = 1 + 0.42 * Math.exp(-(headDelta * headDelta));
      const xDist = Math.abs(px) / headBulge;

      const bodyProfile = smoothstep(0.54, 0.08, xDist);
      const outerGlow = Math.exp(-xDist * xDist * 3.4) * 0.34 * smoothstep(0, 0.35, t);
      const rawRim = smoothstep(0.96, 0.44, xDist) * (1 - bodyProfile);

      const longAlpha =
        smoothstep(0, 0.16, t) * Math.pow(Math.max(0.0001, t), 0.85) * smoothstep(1, 0.955, t);
      const headSpec = smoothstep(0.76, 0.96, t);

      const baseA = clamp((bodyProfile + outerGlow) * longAlpha, 0, 1);
      const rimA = clamp(rawRim * longAlpha, 0, 1);

      out.r = smoothstep(0.22, 0.82, t);
      if (rimA > 0.002 && bodyProfile < 0.25) {
        out.g = 0.5 - rimA * 0.5;
      } else {
        out.g = 0.5 + headSpec * 0.88 * 0.5;
      }
      out.b = 0.28 + headSpec * 0.35;
      out.a = baseA;
      return;
    }

    case SPRITE_CELL.SNOW_BOKEH: {
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const core = Math.exp(-r2 * 6.5);
      const halo = Math.exp(-r * 2.6) * 0.55 * smoothstep(1, 0.72, r);
      out.r = clamp(core, 0, 1);
      out.g = 0.5;
      out.b = 0.32;
      out.a = clamp(core + halo, 0, 1);
      return;
    }

    case SPRITE_CELL.SNOW_CRYSTAL: {
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const ang = r > 0.001 ? Math.atan2(py, px) : 0;
      const rays6 = Math.pow(Math.max(0.0001, Math.abs(Math.cos(ang * 3))), 6);
      const sideBranches =
        Math.pow(Math.max(0.0001, Math.abs(Math.cos(ang * 3 + Math.sin(r * 11) * 0.38))), 10) *
        smoothstep(0.18, 0.65, r);
      const crystal = (rays6 * 0.85 + sideBranches * 0.55) * smoothstep(0.92, 0.12, r) + Math.exp(-r2 * 14);
      const frostHalo = Math.exp(-r * 2.8) * 0.44 * smoothstep(1, 0.75, r);
      out.r = clamp(crystal, 0, 1);
      out.g = 0.5;
      out.b = 0.36;
      out.a = clamp(crystal * 0.85 + frostHalo, 0, 1);
      return;
    }

    case SPRITE_CELL.MOTE: {
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const core = Math.exp(-r2 * 12);
      const ringD = (r - 0.52) * 5.5;
      const bokehRing = Math.exp(-(ringD * ringD)) * 0.28;
      const aura = Math.exp(-r * 2.5) * 0.52 * smoothstep(1, 0.75, r);
      out.r = clamp(core + bokehRing * 0.5, 0, 1);
      out.g = 0.5;
      out.b = 0.65;
      out.a = clamp(core + bokehRing + aura, 0, 1);
      return;
    }

    case SPRITE_CELL.BLOSSOM: {
      const spx = px * 1.22;
      const spy = -py * 1.08;
      const widthProfile = 0.68 * (0.55 + 0.45 * smoothstep(-0.85, 0.35, spy));
      const notch = smoothstep(0.28, 0.88, spy) * Math.exp(-Math.abs(spx) * 6.5) * 0.34;
      const qx = spx / Math.max(0.18, widthProfile);
      const qy = (spy + notch) * 1.12;
      const dPetal = Math.sqrt(qx * qx + qy * qy);

      const petalMask = smoothstep(0.86, 0.7, dPetal);
      const softHalo = Math.exp(-dPetal * 2.6) * 0.24 * smoothstep(1.15, 0.75, dPetal);
      const gradT = clamp((spy + 0.75) / 1.5, 0, 1);
      const veinPull = Math.exp(-Math.abs(spx) * 14) * (1 - gradT) * 0.25;

      let mixA: number;
      let tipSpec = 0;
      if (gradT < 0.55) {
        mixA = clamp(gradT / 0.55, 0, 1);
      } else {
        mixA = 1;
        tipSpec = clamp(((gradT - 0.55) / 0.45) * 0.88, 0, 0.92);
      }
      mixA = clamp(mixA * (1 - veinPull), 0, 1);

      out.r = mixA;
      out.g = 0.5 + tipSpec * 0.5;
      out.b = 0.18;
      out.a = clamp(petalMask + softHalo, 0, 1);
      return;
    }

    case SPRITE_CELL.EMBER: {
      const r = Math.sqrt(r2);
      const epx = px * 2.1;
      const epy = (uvY - 0.68) * 2.2;
      const dCore2 = epx * epx + epy * epy;
      const hotCore = Math.exp(-dCore2 * 14);
      const wake = Math.exp(-px * px * 7.5) * smoothstep(0, 0.72, uvY) * smoothstep(0.98, 0.35, uvY) * 0.72;
      const heatAura = Math.exp(-r * 2.7) * 0.48 * smoothstep(1, 0.72, r);
      out.r = clamp(wake + hotCore * 0.6, 0, 1);
      out.g = 0.5 + clamp(hotCore * 1.2, 0, 1) * 0.5;
      out.b = 0.78;
      out.a = clamp(hotCore + wake * 0.65 + heatAura, 0, 1);
      return;
    }

    case SPRITE_CELL.FIREFLY: {
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const core = Math.exp(-r2 * 20);
      const innerGlow = Math.exp(-r * 4.4) * 0.68;
      const outerAura = Math.exp(-r * 2.1) * 0.38 * smoothstep(1, 0.72, r);
      out.r = clamp(core + innerGlow * 0.45, 0, 1);
      out.g = 0.5 + clamp(core * 1.15, 0, 1) * 0.5;
      out.b = 0.8;
      out.a = clamp(core + innerGlow + outerAura, 0, 1);
      return;
    }

    case SPRITE_CELL.ASH: {
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const ang = r > 0.001 ? Math.atan2(py, px) : 0;
      const lobeR = r * (1 + 0.2 * Math.sin(ang * 3) + 0.12 * Math.cos(ang * 5 + 1.3));
      const flake = smoothstep(0.76, 0.52, lobeR);
      const diagGrad = clamp((px * 0.6 + py * 0.8) * 0.5 + 0.5, 0, 1);
      out.r = diagGrad;
      out.g = 0.5;
      out.b = 0.06;
      out.a = flake;
      return;
    }

    case SPRITE_CELL.SAND_STREAK: {
      const lat = Math.exp(-py * py * 6.5);
      const lon = smoothstep(0, 0.28, uvX) * smoothstep(1, 0.68, uvX);
      out.r = clamp(uvX * 0.65 + lat * 0.35, 0, 1);
      out.g = 0.5;
      out.b = 0.12;
      out.a = clamp(lat * lon, 0, 1);
      return;
    }

    case SPRITE_CELL.WINDOW_DROP: {
      if (r2 >= 1) return;
      const dpx = px * (1.12 - py * 0.18);
      const dpy = py * 0.94;
      const dr = Math.sqrt(dpx * dpx + dpy * dpy);
      const beadMask = smoothstep(0.86, 0.7, dr);
      if (beadMask <= 0.004) return;

      const nx = dpx / 0.82;
      const ny = dpy / 0.82;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
      const rimShadow = smoothstep(0.32, 0.82, dr) * smoothstep(0.2, -0.6, dpy + dpx * 0.5);
      const caustic = smoothstep(-0.1, 0.68, dpy * 0.78 + dpx * 0.45) * smoothstep(0.84, 0.32, dr);
      const sdx = dpx + 0.26;
      const sdy = dpy + 0.3;
      const specDot = Math.exp(-(sdx * sdx + sdy * sdy) * 34);

      const bodyAlpha = 0.28 + rimShadow * 0.38 + caustic * 0.52 + specDot * 0.92 + (1 - nz) * 0.18;
      out.r = clamp(caustic * 0.85, 0, 1);
      out.g = specDot > 0.03 ? 0.5 + clamp(specDot * 0.96, 0, 1) * 0.5 : 0.5 - clamp(rimShadow, 0, 1) * 0.5;
      out.b = clamp(specDot * 0.45 + caustic * 0.22, 0, 1);
      out.a = clamp(beadMask * clamp(bodyAlpha, 0, 1), 0, 1);
      return;
    }

    case SPRITE_CELL.LIGHTNING: {
      const xAbs = Math.abs(px);
      const endCap = smoothstep(0, 0.06, uvY) * smoothstep(1, 0.94, uvY);
      const plasmaCore = Math.exp(-xAbs * xAbs * 52);
      const electricSheath = Math.exp(-xAbs * xAbs * 8.5) * 0.72;
      const outerBloom = Math.exp(-xAbs * 2.6) * 0.38 * smoothstep(1, 0.78, xAbs);
      out.r = clamp(electricSheath + plasmaCore, 0, 1);
      out.g = 0.5 + clamp(plasmaCore * 1.25, 0, 1) * 0.5;
      out.b = 0.82;
      out.a = clamp(plasmaCore + electricSheath + outerBloom, 0, 1) * endCap;
      return;
    }

    case SPRITE_CELL.FROST_CORNER_A:
    case SPRITE_CELL.FROST_CORNER_B: {
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const seed = cell === SPRITE_CELL.FROST_CORNER_A ? 1.1 : 4.3;
      const fern =
        noise2Js(px * 6.5 + seed, py * 6.5 + 2.3) * 0.58 +
        noise2Js(px * 14 - 1.4, py * 14 - seed) * 0.42;
      const radial = Math.exp(-r * 2.15) * smoothstep(1, 0.42, r);
      const frostMask = radial * (0.58 + 0.62 * smoothstep(0.28, 0.82, fern));
      out.r = clamp(fern, 0, 1);
      out.g = 0.5;
      out.b = 0.48;
      out.a = clamp(frostMask, 0, 1);
      return;
    }

    case SPRITE_CELL.WINDOW_TRAIL: {
      const pinch = 0.45 + 0.55 * Math.pow(Math.max(0.0001, uvY), 1.4) * (0.78 + 0.22 * Math.sin(uvY * 18 + 1.1));
      const xProfile = smoothstep(pinch, pinch * 0.15, Math.abs(px));
      const xRatio = px / Math.max(0.15, pinch);
      const specCenter = Math.exp(-(xRatio * xRatio) * 6) * 0.55;
      const vertFade = smoothstep(0, 0.35, uvY) * smoothstep(1, 0.9, uvY) * Math.pow(Math.max(0.0001, uvY), 0.85);
      out.r = clamp(specCenter, 0, 1);
      out.g = 0.5 + clamp(specCenter * 0.92, 0, 1) * 0.5;
      out.b = 0.25;
      out.a = clamp(xProfile * vertFade, 0, 1);
      return;
    }

    case SPRITE_CELL.AUTUMN_LEAF: {
      // Stylized 5-lobed maple leaf silhouette + slender stem + midrib vein shading
      const ly = -py;
      const r = Math.sqrt(px * px + (ly - 0.08) * (ly - 0.08));
      const ang = Math.atan2(ly - 0.08, px);
      // 5 radiating lobes peaked upward and outward
      const lobeWave =
        0.58 +
        0.24 * Math.pow(Math.max(0, Math.sin(ang * 2.5 - 0.35)), 2) +
        0.16 * Math.cos(ang * 5 - 1.57) * smoothstep(-0.35, 0.3, ly);
      const leafBody = smoothstep(lobeWave, lobeWave - 0.14, r) * smoothstep(-0.62, -0.3, ly);
      const stem =
        smoothstep(0.075, 0.02, Math.abs(px)) *
        smoothstep(-0.92, -0.78, ly) *
        smoothstep(-0.22, -0.45, ly);
      const shape = clamp(Math.max(leafBody, stem), 0, 1);
      if (shape <= 0.005) return;
      const vein = Math.exp(-Math.abs(px) * 14) * smoothstep(-0.5, 0.55, ly) * 0.4;
      const gradT = clamp((ly + 0.55) / 1.35, 0, 1);
      out.r = clamp(gradT * (1 - vein * 0.45), 0, 1);
      out.g = 0.5 + clamp((1 - r) * 0.35, 0, 0.35);
      out.b = 0.14;
      out.a = shape;
      return;
    }

    case SPRITE_CELL.METEOR: {
      // Long tapering incandescent shooting-star streak with blazing head at uvX -> 1
      const headX = (uvX - 0.88) * 9.5;
      const headY = py * 2.4;
      const headCore = Math.exp(-(headX * headX + headY * headY) * 2.6);
      const tailWidth = 0.14 + 0.38 * smoothstep(0.05, 0.9, uvX);
      const tailLat = Math.exp(-(py * py) / Math.max(0.004, tailWidth * tailWidth * 0.42));
      const tailLon = smoothstep(0.0, 0.78, uvX) * Math.pow(Math.max(0.0001, uvX), 1.45) * smoothstep(1.0, 0.88, uvX);
      const alpha = clamp(headCore + tailLat * tailLon * 0.92, 0, 1);
      if (alpha <= 0.004) return;
      out.r = clamp(uvX * 0.65 + headCore * 0.55, 0, 1);
      out.g = 0.5 + clamp(headCore * 0.95, 0, 1) * 0.5;
      out.b = 0.84;
      out.a = alpha;
      return;
    }

    case SPRITE_CELL.HAIL: {
      // Faceted crystalline ice pellet with bright specular facet
      if (r2 >= 1) return;
      const hex = Math.max(Math.abs(px) * 0.866 + Math.abs(py) * 0.5, Math.abs(py));
      const pellet = smoothstep(0.76, 0.56, hex);
      if (pellet <= 0.004) return;
      const facet = smoothstep(-0.35, 0.45, -px * 0.6 - py * 0.8);
      const glint = Math.exp(-((px + 0.22) * (px + 0.22) + (py + 0.24) * (py + 0.24)) * 24);
      out.r = clamp(facet * 0.75 + glint * 0.35, 0, 1);
      out.g = 0.5 + clamp(glint * 0.9, 0, 1) * 0.5;
      out.b = 0.36;
      out.a = clamp(pellet, 0, 1);
      return;
    }

    case SPRITE_CELL.BUBBLE: {
      // Translucent rim-lit underwater air bubble with crescent highlight
      if (r2 >= 1) return;
      const r = Math.sqrt(r2);
      const outerMask = smoothstep(0.92, 0.78, r);
      const rim = smoothstep(0.42, 0.84, r) * outerMask;
      const innerFill = smoothstep(0.84, 0.1, r) * 0.26;
      const specDx = px + 0.32;
      const specDy = py + 0.34;
      const spec = Math.exp(-(specDx * specDx + specDy * specDy) * 28);
      const alpha = clamp(rim * 0.85 + innerFill + spec * 0.9, 0, 1) * outerMask;
      if (alpha <= 0.004) return;
      out.r = clamp(rim * 0.7 + spec * 0.4, 0, 1);
      out.g = 0.5 + clamp(spec * 0.95, 0, 1) * 0.5;
      out.b = 0.48;
      out.a = alpha;
      return;
    }
  }
}

/**
 * Pre-bakes all static particle shapes into a 512x512 (8x8 grid, 64px/cell with
 * 4px neutral transparent border) straight-alpha RGBA pixel buffer once at startup.
 *
 * Channel layout:
 * - R: colorA vs colorB blend [0..255]
 * - G: signed specular (>128) or dark contrast rim (<128); neutral 128 prevents dark fringes
 * - B: luminous glowMix [0..255]
 * - A: base shape alpha [0..255]
 */
export function bakeParticleAtlasPixels(size = SPRITE_ATLAS_SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  // Initialize entire atlas to neutral transparent padding so mipmaps never bleed dark halos.
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 128;
    out[i + 1] = 128;
    out[i + 2] = 0;
    out[i + 3] = 0;
  }

  const cellSize = Math.floor(size / SPRITE_ATLAS_GRID);
  const pad = Math.max(1, Math.round((SPRITE_CELL_PAD / SPRITE_CELL_SIZE) * cellSize));
  const inner = Math.max(1, cellSize - pad * 2);
  const sample: BakedPixel = { r: 0.5, g: 0.5, b: 0, a: 0 };

  for (let cell = 0; cell < SPRITE_CELL_COUNT; cell += 1) {
    const col = cell % SPRITE_ATLAS_GRID;
    const row = Math.floor(cell / SPRITE_ATLAS_GRID);
    const originX = col * cellSize + pad;
    const originY = row * cellSize + pad;

    for (let ly = 0; ly < inner; ly += 1) {
      const uvY = (ly + 0.5) / inner;
      const y = originY + ly;
      const rowOff = y * size;
      for (let lx = 0; lx < inner; lx += 1) {
        const uvX = (lx + 0.5) / inner;
        evalSpriteCell(cell, uvX, uvY, sample);
        if (sample.a <= 0.001 && Math.abs(sample.g - 0.5) <= 0.002) {
          continue;
        }
        const idx = (rowOff + originX + lx) * 4;
        out[idx] = Math.round(clamp(sample.r, 0, 1) * 255);
        out[idx + 1] = Math.round(clamp(sample.g, 0, 1) * 255);
        out[idx + 2] = Math.round(clamp(sample.b, 0, 1) * 255);
        out[idx + 3] = Math.round(clamp(sample.a, 0, 1) * 255);
      }
    }
  }

  return out;
}
