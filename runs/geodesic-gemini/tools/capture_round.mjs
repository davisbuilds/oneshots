import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../../scripts/browser.mjs';

const outDir = fileURLToPath(new URL('../process/snapshots/', import.meta.url));
mkdirSync(outDir, { recursive: true });

const prefix = process.argv[2] || 'r1';

const shots = [
  { name: `${prefix}_01_act1_cold_open.webp`, time: 2.5, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_02_act1_disk_ignite.webp`, time: 8.2, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_03_act2_probe_flyby.webp`, time: 26.8, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_04_act2_disk_graze.webp`, time: 38.0, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_05_act3_equatorial_spinup.webp`, time: 50.5, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_06_act3_polar_wide.webp`, time: 57.0, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_07_act3_photon_skim.webp`, time: 64.5, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_08_act4_plunge_halo.webp`, time: 75.8, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_09_act4_closing_card.webp`, time: 81.2, width: 1200, height: 502, hud: false, rays: false },
  { name: `${prefix}_10_hud_and_rays.webp`, preset: 'polar', spin: 0.96, width: 1280, height: 720, hud: true, drawer: true, rays: true },
  { name: `${prefix}_11_crop_photon_ring_native.webp`, time: 38.0, width: 1920, height: 804, hud: false, rays: false, crop: '760:520:420:100' },
  { name: `${prefix}_12_crop_probe_native.webp`, time: 26.8, width: 1920, height: 804, hud: false, rays: false, crop: '720:480:920:162' },
];

const browser = await launchBrowser({
  headless: true,
  args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 502 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(`pageerror: ${e.message}`);
    console.error(`pageerror: ${e.message}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(`console.error: ${m.text()}`);
      console.error(`console.error: ${m.text()}`);
    }
  });

  await page.goto(new URL('../index.html?still=1', import.meta.url).href);
  await page.waitForFunction(() => window.GEODESIC && window.GEODESIC.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.GEODESIC.setQuality('cinema'));

  for (const shot of shots) {
    await page.setViewportSize({ width: shot.width, height: shot.height });
    await page.evaluate((s) => {
      const app = window.GEODESIC;
      app.engine.resize(s.width, s.height, 1);
      app.setHudVisible(Boolean(s.hud));
      app.setDrawerOpen(Boolean(s.drawer));
      app.setRaysVisible(Boolean(s.rays));
      if (s.preset) {
        app.applyPreset(s.preset, s.spin ?? null);
      } else {
        app.renderAtTime(s.time);
      }
    }, shot);
    await page.waitForTimeout(50);

    const pngPath = `${outDir}/${shot.name}.png`;
    const cropPath = `${outDir}/${shot.name}.crop.png`;
    const webpPath = `${outDir}/${shot.name}`;
    await page.screenshot({ path: pngPath, type: 'png' });
    let src = pngPath;
    if (shot.crop) {
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-vf', `crop=${shot.crop}`, cropPath]);
      src = cropPath;
    }
    execFileSync('cwebp', ['-quiet', '-q', '88', src, '-o', webpPath]);
    execFileSync('rm', ['-f', pngPath, cropPath]);
    console.log(`Captured ${shot.name}`);
  }

  if (errors.length) {
    throw new Error(errors.join('\n'));
  }
} finally {
  await browser.close();
}
