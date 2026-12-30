import * as THREE from 'three';
import type {
  CountertopId,
  FloorFinishId,
} from '../types/design';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

/** Generate a tangent-space normal map canvas from a grayscale height canvas using Sobel sampling. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.0): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [out, outCtx] = makeCanvas(w, h);
  const dstImg = outCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.max(0, Math.min(255, Math.round((-dx * invLen * 0.5 + 0.5) * 255)));
      dst[idx + 1] = Math.max(0, Math.min(255, Math.round((-dy * invLen * 0.5 + 0.5) * 255)));
      dst[idx + 2] = Math.max(0, Math.min(255, Math.round((dz * invLen * 0.5 + 0.5) * 255)));
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(dstImg, 0, 0);
  return out;
}

export interface TexturePair {
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  bumpMap?: THREE.Texture;
  aoMap?: THREE.Texture;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

export class TextureLibrary {
  private readonly anisotropy: number;
  private readonly disposables: THREE.Texture[] = [];
  private readonly texLoader = new THREE.TextureLoader();
  private readonly pendingLoads: Promise<void>[] = [];
  private readonly photoCache = new Map<string, THREE.Texture>();

  constructor(maxAnisotropy: number) {
    this.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  }

  private track<T extends THREE.Texture>(tex: T): T {
    this.disposables.push(tex);
    return tex;
  }

  /** Load a real CC0 photographed PBR map with proper color space, tiling, and anisotropy. */
  loadPhotoTexture(
    url: string,
    repeatX: number,
    repeatY: number,
    isColor: boolean,
    wrapClamp = false,
  ): THREE.Texture {
    const cacheKey = `${url}|${repeatX}|${repeatY}|${isColor ? 's' : 'l'}|${wrapClamp ? 'c' : 'r'}`;
    const existing = this.photoCache.get(cacheKey);
    if (existing) return existing;

    let resolveDone!: () => void;
    const p = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    this.pendingLoads.push(p);

    const tex = this.texLoader.load(
      url,
      (loaded) => {
        loaded.needsUpdate = true;
        resolveDone();
      },
      undefined,
      (err) => {
        console.warn(`Failed to load texture ${url}:`, err);
        resolveDone();
      },
    );
    tex.wrapS = wrapClamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = wrapClamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = this.anisotropy;
    tex.channel = 0;
    this.photoCache.set(cacheKey, tex);
    return this.track(tex);
  }

  /** Resolves once all requested real photo PBR textures have finished loading. */
  async waitForTextures(): Promise<void> {
    if (this.pendingLoads.length === 0) return;
    await Promise.all(this.pendingLoads);
  }

  /** Real CC0 Poly Haven painted limewash plaster PBR set (diffuse, normal, roughness, AO). */
  createPlasterPhotoSet(repeatX = 2.5, repeatY = 1.6): TexturePair {
    return {
      map: this.loadPhotoTexture('/textures/painted_plaster_wall/diffuse.jpg', repeatX, repeatY, true),
      normalMap: this.loadPhotoTexture('/textures/painted_plaster_wall/nor_gl.jpg', repeatX, repeatY, false),
      roughnessMap: this.loadPhotoTexture('/textures/painted_plaster_wall/rough.jpg', repeatX, repeatY, false),
      aoMap: this.loadPhotoTexture('/textures/painted_plaster_wall/ao.jpg', repeatX, repeatY, false),
    };
  }

  /** Real CC0 Poly Haven American walnut veneer wood PBR set (diffuse, normal, roughness, AO). */
  createWalnutPhotoSet(repeatX = 1.4, repeatY = 1.4): TexturePair {
    return {
      map: this.loadPhotoTexture('/textures/american_walnut_veneer/diffuse.jpg', repeatX, repeatY, true),
      normalMap: this.loadPhotoTexture('/textures/american_walnut_veneer/nor_gl.jpg', repeatX, repeatY, false),
      roughnessMap: this.loadPhotoTexture('/textures/american_walnut_veneer/rough.jpg', repeatX, repeatY, false),
      aoMap: this.loadPhotoTexture('/textures/american_walnut_veneer/ao.jpg', repeatX, repeatY, false),
    };
  }

  /** Real CC0 Poly Haven fine woven fabric/wool normal + roughness + AO maps (neutral untinted). */
  createFabricWeavePhotoMaps(repeatX = 5, repeatY = 5): { normalMap: THREE.Texture; roughnessMap: THREE.Texture; aoMap: THREE.Texture } {
    return {
      normalMap: this.loadPhotoTexture('/textures/fabric_pattern_07/nor_gl.jpg', repeatX, repeatY, false),
      roughnessMap: this.loadPhotoTexture('/textures/fabric_pattern_07/rough.jpg', repeatX, repeatY, false),
      aoMap: this.loadPhotoTexture('/textures/fabric_pattern_07/ao.jpg', repeatX, repeatY, false),
    };
  }

  /** Real CC0 cropped sunlit park/trees daylight vista for window exteriors. */
  createWindowVistaTexture(): THREE.Texture {
    return this.loadPhotoTexture('/env/window_vista.jpg', 1, 1, true, true);
  }

  createFloor(finish: FloorFinishId): TexturePair {
    if (finish === 'oak-herringbone') {
      return {
        map: this.loadPhotoTexture('/textures/herringbone_parquet/diffuse.jpg', 6.5, 4.5, true),
        normalMap: this.loadPhotoTexture('/textures/herringbone_parquet/nor_gl.jpg', 6.5, 4.5, false),
        roughnessMap: this.loadPhotoTexture('/textures/herringbone_parquet/rough.jpg', 6.5, 4.5, false),
        aoMap: this.loadPhotoTexture('/textures/herringbone_parquet/ao.jpg', 6.5, 4.5, false),
      };
    }
    if (finish === 'walnut-plank') {
      return {
        map: this.loadPhotoTexture('/textures/american_walnut_veneer/diffuse.jpg', 6, 4.5, true),
        normalMap: this.loadPhotoTexture('/textures/american_walnut_veneer/nor_gl.jpg', 6, 4.5, false),
        roughnessMap: this.loadPhotoTexture('/textures/american_walnut_veneer/rough.jpg', 6, 4.5, false),
        aoMap: this.loadPhotoTexture('/textures/american_walnut_veneer/ao.jpg', 6, 4.5, false),
      };
    }
    if (finish === 'calacatta-tile') {
      return {
        map: this.loadPhotoTexture('/textures/marble_01/diffuse.jpg', 4.5, 3.2, true),
        normalMap: this.loadPhotoTexture('/textures/marble_01/nor_gl.jpg', 4.5, 3.2, false),
        roughnessMap: this.loadPhotoTexture('/textures/marble_01/rough.jpg', 4.5, 3.2, false),
        aoMap: this.loadPhotoTexture('/textures/marble_01/ao.jpg', 4.5, 3.2, false),
      };
    }
    if (finish === 'warm-travertine') {
      return {
        map: this.loadPhotoTexture('/textures/marble_01/diffuse.jpg', 3.8, 2.8, true),
        normalMap: this.loadPhotoTexture('/textures/marble_01/nor_gl.jpg', 3.8, 2.8, false),
        roughnessMap: this.loadPhotoTexture('/textures/marble_01/rough.jpg', 3.8, 2.8, false),
        aoMap: this.loadPhotoTexture('/textures/marble_01/ao.jpg', 3.8, 2.8, false),
      };
    }
    return {
      map: this.loadPhotoTexture('/textures/painted_plaster_wall/diffuse.jpg', 4.5, 3.2, true),
      normalMap: this.loadPhotoTexture('/textures/painted_plaster_wall/nor_gl.jpg', 4.5, 3.2, false),
      roughnessMap: this.loadPhotoTexture('/textures/painted_plaster_wall/rough.jpg', 4.5, 3.2, false),
      aoMap: this.loadPhotoTexture('/textures/painted_plaster_wall/ao.jpg', 4.5, 3.2, false),
    };
  }

  private createWoodFloor(kind: 'oak-herringbone' | 'walnut-plank'): TexturePair {
    const size = 512;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(kind === 'oak-herringbone' ? 101 : 202);

    const baseColors =
      kind === 'oak-herringbone'
        ? ['#b89266', '#ad865a', '#c19c70', '#a47d51', '#ba9669', '#b0895c']
        : ['#5e402c', '#533725', '#684833', '#4b3120', '#62432f'];

    ctx.fillStyle = baseColors[0];
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#c0c0c0';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = kind === 'oak-herringbone' ? '#7a7a7a' : '#6c6c6c';
    rctx.fillRect(0, 0, size, size);

    const drawPlankGrain = (
      px: number,
      py: number,
      pw: number,
      ph: number,
      color: string,
      vertical = false,
    ) => {
      const roughBase = (kind === 'oak-herringbone' ? 104 : 92) + Math.floor((rand() - 0.5) * 34);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(px, py, pw, ph);

      hctx.save();
      hctx.beginPath();
      hctx.rect(px, py, pw, ph);
      hctx.clip();
      const hv = 175 + Math.floor((rand() - 0.5) * 26);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(px, py, pw, ph);

      rctx.save();
      rctx.beginPath();
      rctx.rect(px, py, pw, ph);
      rctx.clip();
      rctx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
      rctx.fillRect(px, py, pw, ph);

      // Soft longitudinal cathedral/linear wood grain lines
      const grainCount = vertical ? Math.floor(pw * 0.7) : Math.floor(ph * 0.7);
      for (let i = 0; i < grainCount; i++) {
        const dark = rand() > 0.4;
        const alpha = 0.05 + rand() * 0.11;
        ctx.strokeStyle = dark
          ? `rgba(38,22,10,${alpha})`
          : `rgba(248,228,198,${alpha * 0.6})`;
        hctx.strokeStyle = dark ? `rgba(80,80,80,${alpha * 1.4})` : `rgba(235,235,235,${alpha})`;
        rctx.strokeStyle = dark ? `rgba(145,145,145,${alpha})` : `rgba(75,75,75,${alpha})`;
        const lw = 0.7 + rand() * 1.6;
        ctx.lineWidth = lw;
        hctx.lineWidth = lw;
        rctx.lineWidth = lw;

        const drawCurve = (target: CanvasRenderingContext2D) => {
          target.beginPath();
          if (vertical) {
            const x = px + (i / grainCount) * pw + (rand() - 0.5) * 2.4;
            const d1 = (rand() - 0.5) * 6;
            const d2 = (rand() - 0.5) * 6;
            target.moveTo(x, py);
            target.bezierCurveTo(x + d1, py + ph * 0.33, x + d2, py + ph * 0.66, x + (rand() - 0.5) * 3, py + ph);
          } else {
            const y = py + (i / grainCount) * ph + (rand() - 0.5) * 2.4;
            const d1 = (rand() - 0.5) * 6;
            const d2 = (rand() - 0.5) * 6;
            target.moveTo(px, y);
            target.bezierCurveTo(px + pw * 0.33, y + d1, px + pw * 0.66, y + d2, px + pw, y + (rand() - 0.5) * 3);
          }
          target.stroke();
        };
        drawCurve(ctx);
        if (i % 2 === 0) {
          drawCurve(hctx);
          drawCurve(rctx);
        }
      }

      // Occasional subtle organic wood knot
      if (rand() > 0.78) {
        const kx = px + (0.2 + rand() * 0.6) * pw;
        const ky = py + (0.2 + rand() * 0.6) * ph;
        ctx.fillStyle = 'rgba(42,24,10,0.22)';
        ctx.beginPath();
        ctx.ellipse(kx, ky, vertical ? 3 : 6, vertical ? 6 : 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      hctx.restore();
      rctx.restore();

      // Micro-beveled plank seam
      ctx.strokeStyle = 'rgba(32, 18, 8, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);

      hctx.strokeStyle = '#202020';
      hctx.lineWidth = 2.4;
      hctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);

      rctx.strokeStyle = '#e0e0e0';
      rctx.lineWidth = 2.0;
      rctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    };

    if (kind === 'oak-herringbone') {
      const step = 64;
      for (let gx = 0; gx < size; gx += step * 2) {
        for (let gy = 0; gy < size; gy += step * 2) {
          drawPlankGrain(gx, gy, step, step * 2, baseColors[Math.floor(rand() * baseColors.length)], true);
          drawPlankGrain(gx + step, gy, step, step, baseColors[Math.floor(rand() * baseColors.length)], false);
          drawPlankGrain(gx + step, gy + step, step, step, baseColors[Math.floor(rand() * baseColors.length)], false);
        }
      }
      for (let gx = 0; gx < size; gx += step * 2) {
        for (let gy = 0; gy < size; gy += step * 2) {
          if ((gx / (step * 2) + gy / (step * 2)) % 2 === 1) {
            drawPlankGrain(gx, gy, step * 2, step, baseColors[Math.floor(rand() * baseColors.length)], false);
            drawPlankGrain(gx, gy + step, step, step, baseColors[Math.floor(rand() * baseColors.length)], true);
            drawPlankGrain(gx + step, gy + step, step, step, baseColors[Math.floor(rand() * baseColors.length)], true);
          }
        }
      }
    } else {
      const rows = 8;
      const rh = size / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 3) * 170;
        for (let x = -offset; x < size; x += 256) {
          drawPlankGrain(x, r * rh, 256, rh, baseColors[Math.floor(rand() * baseColors.length)], false);
        }
      }
    }

    const nc = heightToNormalCanvas(hc, 2.2);
    return {
      map: this.track(configureTexture(c, 6, 4, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, 6, 4, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rc, 6, 4, false, this.anisotropy)),
    };
  }

  private createTravertineFloor(): TexturePair {
    const size = 512;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(409);

    ctx.fillStyle = '#c2ae92';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#d4d4d4';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#929292';
    rctx.fillRect(0, 0, size, size);

    const tile = 256;
    for (let tx = 0; tx < size; tx += tile) {
      for (let ty = 0; ty < size; ty += tile) {
        const shade = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${198 + shade}, ${178 + shade}, ${150 + shade})`;
        ctx.fillRect(tx, ty, tile, tile);

        for (let i = 0; i < 65; i++) {
          const y = ty + rand() * tile;
          const dark = rand() > 0.45;
          ctx.strokeStyle = dark
            ? `rgba(118, 96, 72, ${0.06 + rand() * 0.10})`
            : `rgba(240, 228, 210, ${0.06 + rand() * 0.08})`;
          hctx.strokeStyle = dark ? 'rgba(130,130,130,0.18)' : 'rgba(235,235,235,0.12)';
          rctx.strokeStyle = dark ? 'rgba(185,185,185,0.22)' : 'rgba(115,115,115,0.18)';
          ctx.lineWidth = 1 + rand() * 4.5;
          hctx.lineWidth = 1 + rand() * 2.5;
          rctx.lineWidth = 1 + rand() * 3.5;

          const draw = (t: CanvasRenderingContext2D) => {
            t.beginPath();
            t.moveTo(tx, y);
            t.bezierCurveTo(
              tx + tile * 0.35, y + (rand() - 0.5) * 10,
              tx + tile * 0.7, y + (rand() - 0.5) * 10,
              tx + tile, y + (rand() - 0.5) * 6,
            );
            t.stroke();
          };
          draw(ctx);
          if (i % 2 === 0) {
            draw(hctx);
            draw(rctx);
          }
        }
        ctx.strokeStyle = 'rgba(98, 84, 68, 0.42)';
        ctx.lineWidth = 3;
        ctx.strokeRect(tx + 1.5, ty + 1.5, tile - 3, tile - 3);
        hctx.strokeStyle = '#303030';
        hctx.lineWidth = 3;
        hctx.strokeRect(tx + 1.5, ty + 1.5, tile - 3, tile - 3);
        rctx.strokeStyle = '#dcdcdc';
        rctx.lineWidth = 3;
        rctx.strokeRect(tx + 1.5, ty + 1.5, tile - 3, tile - 3);
      }
    }

    const nc = heightToNormalCanvas(hc, 2.0);
    return {
      map: this.track(configureTexture(c, 5, 3.5, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, 5, 3.5, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rc, 5, 3.5, false, this.anisotropy)),
    };
  }

  private createMicrocementFloor(): TexturePair {
    const size = 512;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(512);

    ctx.fillStyle = '#a6a199';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#b0b0b0';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#b8b8b8';
    rctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 220; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 16 + rand() * 80;
      const v = 138 + Math.floor(rand() * 48);
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, `rgba(${v},${v - 3},${v - 6},0.16)`);
      grad.addColorStop(1, `rgba(${v},${v - 3},${v - 6},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);

      const bv = 115 + Math.floor(rand() * 85);
      const bgrad = hctx.createRadialGradient(x, y, 2, x, y, r);
      bgrad.addColorStop(0, `rgba(${bv},${bv},${bv},0.18)`);
      bgrad.addColorStop(1, `rgba(${bv},${bv},${bv},0)`);
      hctx.fillStyle = bgrad;
      hctx.fillRect(x - r, y - r, r * 2, r * 2);

      const rv = 135 + Math.floor(rand() * 75);
      const rgrad = rctx.createRadialGradient(x, y, 2, x, y, r);
      rgrad.addColorStop(0, `rgba(${rv},${rv},${rv},0.20)`);
      rgrad.addColorStop(1, `rgba(${rv},${rv},${rv},0)`);
      rctx.fillStyle = rgrad;
      rctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const nc = heightToNormalCanvas(hc, 1.4);
    return {
      map: this.track(configureTexture(c, 4, 3, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, 4, 3, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rc, 4, 3, false, this.anisotropy)),
    };
  }

  /** Rich organic architectural marble (Emperador taupe, Calacatta, Nero Marquina, tile marble). */
  createTileMarble(
    base: string,
    vein1: string,
    vein2: string,
    repeatX = 4,
    repeatY = 3,
    groutAlpha = 0.25,
    gridCount = 2,
    baseRough = 0.20,
  ): TexturePair {
    const size = 512;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(base.charCodeAt(1) * 37 + base.charCodeAt(3) * 17 + gridCount * 13);

    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#dcdcdc';
    hctx.fillRect(0, 0, size, size);
    const rByte = Math.round(Math.max(0.05, Math.min(0.95, baseRough)) * 255);
    rctx.fillStyle = `rgb(${rByte},${rByte},${rByte})`;
    rctx.fillRect(0, 0, size, size);

    // Clouded mineral mottling for authentic stone depth
    const [br, bg, bb] = hexToRgb(base);
    for (let i = 0; i < 95; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 24 + rand() * 90;
      const delta = Math.floor((rand() - 0.5) * 32);
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      grad.addColorStop(
        0,
        `rgba(${Math.max(0, Math.min(255, br + delta))},${Math.max(0, Math.min(255, bg + delta))},${Math.max(0, Math.min(255, bb + delta))},0.22)`,
      );
      grad.addColorStop(1, `rgba(${br},${bg},${bb},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

      const rd = Math.max(25, Math.min(220, rByte + Math.floor((rand() - 0.5) * 44)));
      const rg = rctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      rg.addColorStop(0, `rgba(${rd},${rd},${rd},0.24)`);
      rg.addColorStop(1, `rgba(${rd},${rd},${rd},0)`);
      rctx.fillStyle = rg;
      rctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }

    // Organic branching mineral veins
    for (let v = 0; v < 22; v++) {
      let x = rand() * size;
      let y = rand() * size;
      const isSecondary = v % 3 === 0;
      ctx.strokeStyle = isSecondary ? vein2 : vein1;
      ctx.globalAlpha = isSecondary ? 0.22 + rand() * 0.20 : 0.28 + rand() * 0.24;
      ctx.lineWidth = isSecondary ? 0.8 + rand() * 2.2 : 1.1 + rand() * 4.2;

      hctx.strokeStyle = isSecondary ? 'rgba(180,180,180,0.35)' : 'rgba(130,130,130,0.35)';
      hctx.lineWidth = ctx.lineWidth * 0.8;

      rctx.strokeStyle = 'rgba(155,155,155,0.45)';
      rctx.lineWidth = ctx.lineWidth * 1.1;

      const pts: [number, number, number, number][] = [];
      for (let s = 0; s < 8; s++) {
        const cx = x + (rand() - 0.3) * 120;
        const cy = y + (rand() - 0.45) * 110;
        x += 36 + rand() * 78;
        y += (rand() - 0.38) * 90;
        pts.push([cx, cy, x, y]);
      }

      const startX = pts[0][0] - 40;
      const startY = pts[0][1] - 20;
      for (const target of [ctx, hctx, rctx]) {
        target.beginPath();
        target.moveTo(startX, startY);
        for (const [cx, cy, ex, ey] of pts) {
          target.quadraticCurveTo(cx, cy, ex, ey);
        }
        target.stroke();
      }
    }
    ctx.globalAlpha = 1;

    if (gridCount > 0) {
      const step = size / gridCount;
      ctx.strokeStyle = `rgba(75, 70, 64, ${groutAlpha})`;
      ctx.lineWidth = 2.6;
      hctx.strokeStyle = '#303030';
      hctx.lineWidth = 3.2;
      rctx.strokeStyle = '#dcdcdc';
      rctx.lineWidth = 3.2;
      for (let i = 0; i <= gridCount; i++) {
        const p = i * step;
        for (const t of [ctx, hctx, rctx]) {
          t.beginPath();
          t.moveTo(p, 0);
          t.lineTo(p, size);
          t.moveTo(0, p);
          t.lineTo(size, p);
          t.stroke();
        }
      }
    }

    const nc = heightToNormalCanvas(hc, 0.42);
    return {
      map: this.track(configureTexture(c, repeatX, repeatY, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, repeatX, repeatY, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rc, repeatX, repeatY, false, this.anisotropy)),
    };
  }

  /** Rich real honed seamless non-mirrored stone slab (extracted from 4K marble_01). */
  createEmperadorMarbleSet(): TexturePair {
    return {
      map: this.loadPhotoTexture('/textures/marble_slab/diffuse.jpg', 0.9, 0.9, true),
      normalMap: this.loadPhotoTexture('/textures/marble_slab/nor_gl.jpg', 0.9, 0.9, false),
      roughnessMap: this.loadPhotoTexture('/textures/marble_slab/rough.jpg', 0.9, 0.9, false),
      aoMap: this.loadPhotoTexture('/textures/marble_slab/ao.jpg', 0.9, 0.9, false),
    };
  }

  createCountertop(id: CountertopId): TexturePair {
    if (id === 'calacatta' || id === 'white-quartz') {
      return {
        map: this.loadPhotoTexture('/textures/marble_slab/diffuse.jpg', 0.72, 0.45, true),
        normalMap: this.loadPhotoTexture('/textures/marble_slab/nor_gl.jpg', 0.72, 0.45, false),
        roughnessMap: this.loadPhotoTexture('/textures/marble_slab/rough.jpg', 0.72, 0.45, false),
        aoMap: this.loadPhotoTexture('/textures/marble_slab/ao.jpg', 0.72, 0.45, false),
      };
    }
    if (id === 'nero-marquina') {
      return this.createTileMarble('#1c1e22', '#cfcfcb', '#b89a64', 2, 1, 0, 0, 0.14);
    }
    if (id === 'terrazzo') {
      return this.createTerrazzo();
    }
    return {
      map: this.loadPhotoTexture('/textures/marble_01/diffuse.jpg', 1.4, 0.85, true),
      normalMap: this.loadPhotoTexture('/textures/marble_01/nor_gl.jpg', 1.4, 0.85, false),
      roughnessMap: this.loadPhotoTexture('/textures/marble_01/rough.jpg', 1.4, 0.85, false),
      aoMap: this.loadPhotoTexture('/textures/marble_01/ao.jpg', 1.4, 0.85, false),
    };
  }

  private createSpeckledStone(
    base: string,
    speck1: string,
    speck2: string,
    seed: number,
  ): TexturePair {
    const size = 256;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const rand = seededRandom(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#c8c8c8';
    hctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 850; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 0.5 + rand() * 1.8;
      ctx.fillStyle = i % 2 === 0 ? speck1 : speck2;
      ctx.globalAlpha = 0.25 + rand() * 0.38;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      const hv = i % 2 === 0 ? 170 : 215;
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
    const nc = heightToNormalCanvas(hc, 0.8);
    return {
      map: this.track(configureTexture(c, 3, 1.5, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, 3, 1.5, false, this.anisotropy)),
    };
  }

  private createTerrazzo(): TexturePair {
    const size = 512;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const rand = seededRandom(666);
    ctx.fillStyle = '#ded8ce';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#c6c6c6';
    hctx.fillRect(0, 0, size, size);
    const chips = ['#848078', '#bda78a', '#4d5056', '#f2eee7', '#9f7b5e', '#657569'];
    for (let i = 0; i < 460; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 3 + rand() * 11;
      const sides = 3 + Math.floor(rand() * 4);
      ctx.fillStyle = chips[Math.floor(rand() * chips.length)];
      ctx.globalAlpha = 0.82;
      const hv = 165 + Math.floor(rand() * 60);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      for (const target of [ctx, hctx]) {
        target.beginPath();
        for (let s = 0; s < sides; s++) {
          const a = (s / sides) * Math.PI * 2 + rand() * 0.55;
          const rr = r * (0.6 + rand() * 0.48);
          const px = cx + Math.cos(a) * rr;
          const py = cy + Math.sin(a) * rr;
          if (s === 0) target.moveTo(px, py);
          else target.lineTo(px, py);
        }
        target.closePath();
        target.fill();
      }
    }
    ctx.globalAlpha = 1;
    const nc = heightToNormalCanvas(hc, 1.0);
    return {
      map: this.track(configureTexture(c, 3, 1.5, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, 3, 1.5, false, this.anisotropy)),
    };
  }

  /** Rich wood grain albedo + normal map for cabinets, furniture, tables, and slats. */
  createWoodPair(baseHex: string, darkHex: string, repeatX = 1, repeatY = 1): TexturePair {
    const size = 256;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(baseHex.charCodeAt(1) * 19 + darkHex.charCodeAt(2) * 7);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#c8c8c8';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#888888';
    rctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 110; i++) {
      const a = 0.07 + rand() * 0.16;
      const lw = 0.7 + rand() * 2.2;
      const x = (i / 110) * size + (rand() - 0.5) * 3.5;
      const d1 = (rand() - 0.5) * 12;
      const d2 = (rand() - 0.5) * 12;
      const d3 = (rand() - 0.5) * 7;

      ctx.strokeStyle = darkHex;
      ctx.globalAlpha = a;
      ctx.lineWidth = lw;
      hctx.strokeStyle = `rgba(90,90,90,${a * 1.4})`;
      hctx.lineWidth = lw;
      rctx.strokeStyle = `rgba(175,175,175,${a * 1.2})`;
      rctx.lineWidth = lw;

      for (const target of [ctx, hctx, rctx]) {
        target.beginPath();
        target.moveTo(x, 0);
        target.bezierCurveTo(x + d1, size * 0.35, x + d2, size * 0.7, x + d3, size);
        target.stroke();
      }
    }
    ctx.globalAlpha = 1;
    const nc = heightToNormalCanvas(hc, 1.8);
    return {
      map: this.track(configureTexture(c, repeatX, repeatY, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, repeatX, repeatY, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rc, repeatX, repeatY, false, this.anisotropy)),
    };
  }

  createWoodGrain(baseHex: string, darkHex: string, repeatX = 1, repeatY = 1): THREE.Texture {
    return this.createWoodPair(baseHex, darkHex, repeatX, repeatY).map;
  }

  /** Architectural limewash plaster normal & roughness maps (breaks flat clay look). */
  createPlasterSet(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const size = 256;
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(303);

    hctx.fillStyle = '#c8c8c8';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#dedede';
    rctx.fillRect(0, 0, size, size);

    // Broad subtle trowel/limewash clouds
    for (let i = 0; i < 65; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 18 + rand() * 58;
      const v = 175 + Math.floor((rand() - 0.5) * 48);
      const grad = hctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      grad.addColorStop(0, `rgba(${v},${v},${v},0.16)`);
      grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
      hctx.fillStyle = grad;
      hctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

      const rv = 205 + Math.floor((rand() - 0.5) * 42);
      const rg = rctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      rg.addColorStop(0, `rgba(${rv},${rv},${rv},0.22)`);
      rg.addColorStop(1, `rgba(${rv},${rv},${rv},0)`);
      rctx.fillStyle = rg;
      rctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }

    // Fine mineral grit
    for (let i = 0; i < 3800; i++) {
      const v = 165 + Math.floor(rand() * 55);
      hctx.fillStyle = `rgb(${v},${v},${v})`;
      hctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }

    const nc = heightToNormalCanvas(hc, 1.35);
    return {
      normalMap: this.track(configureTexture(nc, 5, 2, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rctx.canvas, 4, 2, false, this.anisotropy)),
      bumpMap: this.track(configureTexture(hc, 5, 2, false, this.anisotropy)),
    };
  }

  createPlasterBump(): THREE.CanvasTexture {
    return this.createPlasterSet().bumpMap;
  }

  /** Rich tactile upholstery fabric maps (boucle nubs, woven linen, velvet nap, pebbled leather). */
  createFabricSet(
    kind: 'boucle' | 'linen' | 'velvet' | 'leather',
    hexColor: string,
    repeatX = 4,
    repeatY = 4,
  ): TexturePair {
    const size = 256;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(kind.charCodeAt(0) * 131 + hexColor.charCodeAt(1) * 17);

    const [r, g, b] = hexToRgb(hexColor);
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);
    const rBase = kind === 'leather' ? 96 : kind === 'velvet' ? 192 : 232;
    rctx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
    rctx.fillRect(0, 0, size, size);

    if (kind === 'boucle') {
      // Refined soft architectural bouclé weave (subtle nubs without harsh pebble noise)
      const cImg = ctx.getImageData(0, 0, size, size);
      const hImg = hctx.getImageData(0, 0, size, size);
      const cd = cImg.data;
      const hd = hImg.data;
      for (let y = 0; y < size; y += 2) {
        for (let x = 0; x < size; x += 2) {
          const n = rand();
          const d = Math.round((n - 0.5) * 14);
          const cr = Math.max(0, Math.min(255, r + d));
          const cg = Math.max(0, Math.min(255, g + d));
          const cb = Math.max(0, Math.min(255, b + d));
          const hv = Math.round(112 + n * 34);
          for (let dy = 0; dy < 2 && y + dy < size; dy++) {
            for (let dx = 0; dx < 2 && x + dx < size; dx++) {
              const p = ((y + dy) * size + (x + dx)) * 4;
              cd[p] = cr;
              cd[p + 1] = cg;
              cd[p + 2] = cb;
              cd[p + 3] = 255;
              hd[p] = hv;
              hd[p + 1] = hv;
              hd[p + 2] = hv;
              hd[p + 3] = 255;
            }
          }
        }
      }
      ctx.putImageData(cImg, 0, 0);
      hctx.putImageData(hImg, 0, 0);
      for (let i = 0; i < 240; i++) {
        const cx = rand() * size;
        const cy = rand() * size;
        const rad = 1.6 + rand() * 2.2;
        const d = Math.round((rand() - 0.5) * 16);
        ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + d))},${Math.max(0, Math.min(255, g + d))},${Math.max(0, Math.min(255, b + d))},0.35)`;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        hctx.fillStyle = d > 0 ? 'rgba(150,150,150,0.35)' : 'rgba(108,108,108,0.35)';
        hctx.beginPath();
        hctx.arc(cx, cy, rad * 0.9, 0, Math.PI * 2);
        hctx.fill();
      }
    } else if (kind === 'linen') {
      // Fine silky architectural linen weave without moiré stripes
      for (let i = 0; i < size; i += 3) {
        const d1 = Math.round((rand() - 0.5) * 9);
        ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + d1))},${Math.max(0, Math.min(255, g + d1))},${Math.max(0, Math.min(255, b + d1))},0.22)`;
        ctx.fillRect(0, i, size, 1.5);
        hctx.fillStyle = i % 6 === 0 ? '#8c8c8c' : '#767676';
        hctx.fillRect(0, i, size, 1.5);

        const d2 = Math.round((rand() - 0.5) * 9);
        ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + d2))},${Math.max(0, Math.min(255, g + d2))},${Math.max(0, Math.min(255, b + d2))},0.18)`;
        ctx.fillRect(i, 0, 1.5, size);
        hctx.fillStyle = i % 6 === 0 ? '#787878' : '#8a8a8a';
        hctx.fillRect(i, 0, 1.5, size);
      }
    } else if (kind === 'velvet') {
      // Smooth plush velvet nap with gentle tonal sheen variation (no blotchy tiling)
      for (let i = 0; i < 65; i++) {
        const cx = rand() * size;
        const cy = rand() * size;
        const rad = 28 + rand() * 58;
        const d = Math.round((rand() - 0.5) * 14);
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
        grad.addColorStop(0, `rgba(${Math.max(0, Math.min(255, r + d))},${Math.max(0, Math.min(255, g + d))},${Math.max(0, Math.min(255, b + d))},0.14)`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

        const rv = Math.max(150, Math.min(225, 192 + d));
        const rg = rctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
        rg.addColorStop(0, `rgba(${rv},${rv},${rv},0.16)`);
        rg.addColorStop(1, `rgba(${rv},${rv},${rv},0)`);
        rctx.fillStyle = rg;
        rctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
    } else {
      // Full-grain pebbled leather with natural sheen mottling
      for (let i = 0; i < 110; i++) {
        const cx = rand() * size;
        const cy = rand() * size;
        const rad = 14 + rand() * 44;
        const d = Math.round((rand() - 0.5) * 26);
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
        grad.addColorStop(0, `rgba(${Math.max(0, Math.min(255, r + d))},${Math.max(0, Math.min(255, g + d))},${Math.max(0, Math.min(255, b + d))},0.22)`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

        const rv = Math.max(55, Math.min(155, 96 + Math.floor((rand() - 0.5) * 48)));
        rctx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
        rctx.beginPath();
        rctx.arc(cx, cy, rad * 0.6, 0, Math.PI * 2);
        rctx.fill();
      }
      for (let i = 0; i < 2400; i++) {
        const px = rand() * size;
        const py = rand() * size;
        const hv = 100 + Math.floor(rand() * 110);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(px, py, 2.2, 2.2);
      }
    }

    const nStrength = kind === 'boucle' ? 2.4 : kind === 'linen' ? 1.8 : kind === 'leather' ? 1.15 : 0.7;
    const nc = heightToNormalCanvas(hc, nStrength);
    return {
      map: this.track(configureTexture(c, repeatX, repeatY, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, repeatX, repeatY, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rctx.canvas, repeatX, repeatY, false, this.anisotropy)),
    };
  }

  createFabricBump(): THREE.CanvasTexture {
    const size = 128;
    const [c, ctx] = makeCanvas(size, size);
    ctx.fillStyle = '#a0a0a0';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const bright = ((x + y) / 4) % 2 === 0;
        ctx.fillStyle = bright ? '#e0e0e0' : '#707070';
        ctx.fillRect(x, y, 2, 2);
        ctx.fillStyle = bright ? '#7d7d7d' : '#d2d2d2';
        ctx.fillRect(x + 2, y + 2, 2, 2);
      }
    }
    return this.track(configureTexture(c, 8, 8, false, this.anisotropy));
  }

  /** Lush mottled stone-gray woven wool bouclé rug inspired by the reference interior. */
  createWoolRugSet(): TexturePair {
    const size = 512;
    const [c, ctx] = makeCanvas(size, size);
    const [hc, hctx] = makeCanvas(size, size);
    const [rc, rctx] = makeCanvas(size, size);
    const rand = seededRandom(8842);

    ctx.fillStyle = '#9f9b95';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#efefef';
    rctx.fillRect(0, 0, size, size);

    // Subtle organic tonal mottling across high-pile wool
    for (let i = 0; i < 160; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 18 + rand() * 72;
      const v = 148 + Math.floor((rand() - 0.5) * 34);
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      grad.addColorStop(0, `rgba(${v},${v - 2},${v - 5},0.18)`);
      grad.addColorStop(1, `rgba(${v},${v - 2},${v - 5},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }

    // Crisp micro-tufted wool pile fibers blended on top of tonal mottling clouds
    const rugImg = ctx.getImageData(0, 0, size, size);
    const rugHImg = hctx.getImageData(0, 0, size, size);
    const rcd = rugImg.data;
    const rhd = rugHImg.data;
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const n = rand();
        const d = Math.round((n - 0.5) * 44);
        const hv = Math.round(45 + n * 195);
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const p = ((y + dy) * size + (x + dx)) * 4;
            rcd[p] = Math.max(0, Math.min(255, rcd[p] + d));
            rcd[p + 1] = Math.max(0, Math.min(255, rcd[p + 1] + d - 1));
            rcd[p + 2] = Math.max(0, Math.min(255, rcd[p + 2] + d - 2));
            rcd[p + 3] = 255;
            rhd[p] = hv;
            rhd[p + 1] = hv;
            rhd[p + 2] = hv;
            rhd[p + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(rugImg, 0, 0);
    hctx.putImageData(rugHImg, 0, 0);

    // Soft woven horizontal ribs
    for (let y = 0; y < size; y += 6) {
      ctx.fillStyle = 'rgba(72,68,62,0.08)';
      ctx.fillRect(0, y, size, 1.5);
    }

    const nc = heightToNormalCanvas(hc, 2.5);
    return {
      map: this.track(configureTexture(c, 3, 4.2, true, this.anisotropy)),
      normalMap: this.track(configureTexture(nc, 3, 4.2, false, this.anisotropy)),
      roughnessMap: this.track(configureTexture(rctx.canvas, 3, 4.2, false, this.anisotropy)),
    };
  }

  createRugTexture(): THREE.Texture {
    return this.createWoolRugSet().map;
  }

  /** Real CC0 Poly Haven honed marble/travertine stone wall tile (diffuse, normal, roughness, AO). */
  createBathroomWallTile(): TexturePair {
    return {
      map: this.loadPhotoTexture('/textures/marble_01/diffuse.jpg', 2.4, 1.9, true),
      normalMap: this.loadPhotoTexture('/textures/marble_01/nor_gl.jpg', 2.4, 1.9, false),
      roughnessMap: this.loadPhotoTexture('/textures/marble_01/rough.jpg', 2.4, 1.9, false),
      aoMap: this.loadPhotoTexture('/textures/marble_01/ao.jpg', 2.4, 1.9, false),
    };
  }

  /** Real CC0 Poly Haven honed marble/travertine stone floor tile (diffuse, normal, roughness, AO). */
  createBathroomFloorTile(): TexturePair {
    return {
      map: this.loadPhotoTexture('/textures/marble_01/diffuse.jpg', 1.6, 2.8, true),
      normalMap: this.loadPhotoTexture('/textures/marble_01/nor_gl.jpg', 1.6, 2.8, false),
      roughnessMap: this.loadPhotoTexture('/textures/marble_01/rough.jpg', 1.6, 2.8, false),
      aoMap: this.loadPhotoTexture('/textures/marble_01/ao.jpg', 1.6, 2.8, false),
    };
  }

  createArtCanvas(variant: 'abstract-warm' | 'botanical' | 'tv-scene' | 'mono-arch'): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 340);
    if (variant === 'mono-arch') {
      // Minimal monochrome architectural gallery print matching reference style
      ctx.fillStyle = '#ddd7ce';
      ctx.fillRect(0, 0, 512, 340);
      ctx.fillStyle = '#cbc3b8';
      ctx.fillRect(28, 28, 456, 284);
      const grad = ctx.createLinearGradient(0, 40, 512, 300);
      grad.addColorStop(0, '#3e3d3a');
      grad.addColorStop(0.5, '#7c7770');
      grad.addColorStop(1, '#262523');
      ctx.fillStyle = grad;
      ctx.fillRect(72, 62, 236, 216);
      ctx.fillStyle = '#e7e2da';
      ctx.beginPath();
      ctx.arc(276, 178, 96, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#242321';
      ctx.fillRect(322, 118, 92, 152);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(86, 86 + i * 24);
        ctx.lineTo(295, 86 + i * 24);
        ctx.stroke();
      }
    } else if (variant === 'abstract-warm') {
      ctx.fillStyle = '#e4dbd0';
      ctx.fillRect(0, 0, 512, 340);
      ctx.fillStyle = '#b99c7c';
      ctx.beginPath();
      ctx.arc(190, 175, 118, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f3b36';
      ctx.beginPath();
      ctx.ellipse(340, 185, 88, 128, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f0ebe2';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(245, 160, 96, 0.4, 2.7);
      ctx.stroke();
    } else if (variant === 'botanical') {
      ctx.fillStyle = '#e4dfd4';
      ctx.fillRect(0, 0, 512, 340);
      ctx.strokeStyle = '#475544';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(256, 315);
      ctx.quadraticCurveTo(230, 180, 270, 55);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const y = 265 - i * 36;
        const side = i % 2 === 0 ? 1 : -1;
        ctx.fillStyle = i % 2 === 0 ? '#50624c' : '#6c7e65';
        ctx.beginPath();
        ctx.ellipse(256 + side * 48, y, 46, 17, side * -0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 340);
      grad.addColorStop(0, '#16212e');
      grad.addColorStop(0.55, '#4c5e6f');
      grad.addColorStop(0.75, '#c7976b');
      grad.addColorStop(1, '#1b1f24');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 340);
      ctx.fillStyle = '#26303b';
      ctx.beginPath();
      ctx.moveTo(0, 260);
      ctx.lineTo(130, 185);
      ctx.lineTo(265, 232);
      ctx.lineTo(390, 170);
      ctx.lineTo(512, 225);
      ctx.lineTo(512, 340);
      ctx.lineTo(0, 340);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(245, 204, 152, 0.78)';
      ctx.beginPath();
      ctx.arc(310, 198, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, Math.min(4, this.anisotropy));
    return this.track(tex);
  }

  createContactShadow(): THREE.CanvasTexture {
    const size = 128;
    const [c, ctx] = makeCanvas(size, size);
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0, 'rgba(18, 14, 10, 0.44)');
    grad.addColorStop(0.52, 'rgba(18, 14, 10, 0.20)');
    grad.addColorStop(1, 'rgba(18, 14, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return this.track(tex);
  }

  /** Soft rounded-rectangle ambient occlusion contact shadow for boxy furniture (sofa, tables, cabinets). */
  createRectContactShadow(): THREE.CanvasTexture {
    const size = 128;
    const [c, ctx] = makeCanvas(size, size);
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(18, 14, 10, 0.36)';
    ctx.filter = 'blur(12px)';
    ctx.beginPath();
    ctx.roundRect(22, 22, 84, 84, 16);
    ctx.fill();
    ctx.filter = 'none';
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return this.track(tex);
  }

  /** Linear soft AO gradient strip to ground walls/baseboards/cabinets against the floor. */
  createWallAOTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(64, 64);
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(18, 14, 10, 0.24)');
    grad.addColorStop(0.45, 'rgba(18, 14, 10, 0.08)');
    grad.addColorStop(1, 'rgba(18, 14, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return this.track(tex);
  }

  createTextLabel(text: string, sub?: string, bg = 'rgba(20, 22, 26, 0.86)'): THREE.CanvasTexture {
    const w = 384;
    const h = sub ? 112 : 80;
    const [c, ctx] = makeCanvas(w, h);
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 18);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#f6f3ee';
    ctx.font = '600 32px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillText(text, w / 2, sub ? h * 0.40 : h * 0.52);

    if (sub) {
      ctx.fillStyle = '#d4b886';
      ctx.font = '500 22px Vazirmatn, sans-serif';
      ctx.direction = 'ltr';
      ctx.fillText(sub, w / 2, h * 0.72);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.track(tex);
  }

  createDimensionBadge(label: string): THREE.CanvasTexture {
    const w = 220;
    const h = 68;
    const [c, ctx] = makeCanvas(w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(24, 26, 30, 0.88)';
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 12);
    ctx.fill();
    ctx.strokeStyle = '#d9b571';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#f7e5bc';
    ctx.font = '700 30px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'ltr';
    ctx.fillText(label, w / 2, h / 2 + 1);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this.track(tex);
  }

  dispose(): void {
    for (const tex of this.disposables) {
      tex.dispose();
    }
    this.disposables.length = 0;
  }
}

export function addContactShadow(
  parent: THREE.Object3D,
  shadowTex: THREE.Texture,
  width: number,
  depth: number,
  x = 0,
  z = 0,
  y = 0.008,
  opacity = 0.75,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.renderOrder = 1;
  mesh.userData.exportSkip = true;
  parent.add(mesh);
  return mesh;
}
