import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/share/bun-global/node_modules/playwright-core');

const EXECUTABLE_PATH =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE_URL = process.env.RENDER_URL || 'http://127.0.0.1:3000/?captureMode=1';
const OUT_DIR = path.resolve('renders');
fs.mkdirSync(OUT_DIR, { recursive: true });

const WIDTH = Number(process.env.RENDER_WIDTH || 1920);
const HEIGHT = Number(process.env.RENDER_HEIGHT || 1080);

// Exact world conversion from src/types/design.ts
const toWX = (x) => x - 6.5;
const toWZ = (y) => 4.25 - y;

const SHOTS = [
  {
    name: 'house_living_editorial_1920x1080',
    opts: {
      position: [toWX(3.16), 1.56, toWZ(0.32)],
      target: [toWX(1.54), 0.72, toWZ(3.48)],
      ceilingVisible: true,
      showDimensions: false,
      mood: 'golden',
      exposure: 0.62,
      envIntensity: 0.42,
      keyIntensity: 2.35,
      hemisphereIntensity: 0.12,
      areaLightScale: 0.42,
      fov: 46,
      shadowRadius: 3.2,
    },
  },
  {
    name: 'house_living_daylight_1920x1080',
    opts: {
      position: [toWX(3.16), 1.56, toWZ(0.32)],
      target: [toWX(1.54), 0.72, toWZ(3.48)],
      ceilingVisible: true,
      showDimensions: false,
      mood: 'daylight',
      exposure: 0.60,
      envIntensity: 0.44,
      keyIntensity: 2.05,
      hemisphereIntensity: 0.13,
      areaLightScale: 0.46,
      fov: 46,
      shadowRadius: 3.0,
    },
  },
  {
    name: 'house_kitchen_1920x1080',
    opts: {
      preset: 'kitchen',
      ceilingVisible: true,
      showDimensions: false,
      mood: 'daylight',
      exposure: 0.60,
      envIntensity: 0.44,
      keyIntensity: 1.9,
      hemisphereIntensity: 0.14,
      areaLightScale: 0.42,
      fov: 48,
      shadowRadius: 3.0,
    },
  },
  {
    name: 'house_bathroom_1920x1080',
    opts: {
      preset: 'bathroom',
      ceilingVisible: true,
      showDimensions: false,
      mood: 'daylight',
      exposure: 0.58,
      envIntensity: 0.48,
      keyIntensity: 1.55,
      hemisphereIntensity: 0.15,
      areaLightScale: 0.35,
      fov: 54,
      shadowRadius: 3.0,
    },
  },
];

const targetNames = process.argv.slice(2);
const selectedShots = targetNames.length
  ? SHOTS.filter((s) => targetNames.includes(s.name))
  : SHOTS;

async function main() {
  const browser = await chromium.launch({
    executablePath: EXECUTABLE_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`CONSOLE ERROR: ${msg.text()}`);
      }
    });
    page.on('pageerror', (err) => {
      errors.push(`PAGE ERROR: ${err.message}`);
    });

    console.log(`Opening ${BASE_URL} at ${WIDTH}x${HEIGHT}...`);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => Boolean(window.__archRenderApi), { timeout: 60000 });

    const startedAt = Date.now();
    while (true) {
      const status = await page.evaluate(() => window.__archRenderApi.getStatus());
      console.log('  Load status:', JSON.stringify(status));
      if (status.allReady) break;
      if (Date.now() - startedAt > 90000) {
        console.warn('WARN: Timed out waiting for allReady; proceeding.');
        break;
      }
      await page.waitForTimeout(1500);
    }

    await page.evaluate(() => window.__archRenderApi.pauseLoop(true));
    await page.waitForTimeout(150);

    for (const shot of selectedShots) {
      const t0 = Date.now();
      console.log(`Rendering ${shot.name} (${WIDTH}x${HEIGHT})...`);
      const dataUrl = await page.evaluate((opts) => {
        window.__archRenderApi.configure(opts);
        return window.__archRenderApi.capturePngDataUrl();
      }, shot.opts);

      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      const buf = Buffer.from(base64, 'base64');
      const outPath = path.join(OUT_DIR, `${shot.name}.png`);
      fs.writeFileSync(outPath, buf);
      console.log(`  Saved ${outPath} (${buf.length} bytes, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }

    console.log(`Console errors: ${errors.length}`);
    for (const e of errors.slice(0, 10)) console.log(' ', e);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
