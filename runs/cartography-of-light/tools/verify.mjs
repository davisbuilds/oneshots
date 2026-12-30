import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { launchBrowser } from '../../../scripts/browser.mjs';
import { PHASES, TRANSITIONS } from '../src/timeline.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'output/verify');
mkdirSync(out, { recursive: true });
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `, ${detail}` : ''}`);
};

const browser = await launchBrowser({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const problems = [];
  const outside = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 600)); });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) outside.push(r.url()); });
  await page.goto(new URL('../index.html', import.meta.url).href);
  await page.waitForFunction(() => globalThis.CARTOGRAPHY?.ready || globalThis.CARTOGRAPHY?.error, null, { timeout: 180000 });
  const failure = await page.evaluate(() => CARTOGRAPHY.error ?? null);
  check('engine boots from file://', !failure, failure ?? '');
  if (failure) throw new Error(failure);
  const gpu = await page.evaluate(() => {
    const gl = CARTOGRAPHY.engine.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return { two: gl instanceof WebGL2RenderingContext, name: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown', fonts: ['Instrument Serif', 'IBM Plex Sans Condensed', 'IBM Plex Mono'].every((f) => document.fonts.check(`16px "${f}"`)) };
  });
  check('WebGL2', gpu.two, gpu.name);
  check('bundled fonts load offline', gpu.fonts);

  await page.click('#silent');
  await page.waitForTimeout(600);
  check('journey plays', await page.evaluate(() => CARTOGRAPHY.playing() && CARTOGRAPHY.time() > 0.2));
  await page.keyboard.press('Space');
  const held = await page.evaluate(() => CARTOGRAPHY.time());
  await page.waitForTimeout(400);
  check('Space pauses', await page.evaluate((h) => !CARTOGRAPHY.playing() && CARTOGRAPHY.time() === h, held));

  const grab = () => page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 36;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(document.getElementById('view'), 0, 0, 64, 36);
    return Array.from(g.getImageData(0, 0, 64, 36).data).filter((_, i) => i % 4 !== 3);
  });
  const settle = async (t) => {
    await page.evaluate((x) => CARTOGRAPHY.seek(x), t);
    await page.waitForFunction((x) => Math.abs(CARTOGRAPHY.state.t - x) < 0.01 && CARTOGRAPHY.engine.count > 5, t, { timeout: 30000 });
  };
  const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  const points = [...PHASES.map((p) => [p.name, p.id === 'lens' ? 42 : (p.start + p.end) / 2]), ...TRANSITIONS.map((p) => [p.name, (p.start + p.end) / 2])];
  const frames = [];
  for (const [name, t] of points) {
    await settle(t);
    const f = await grab();
    const mean = f.reduce((a, b) => a + b, 0) / f.length;
    const spread = Math.sqrt(f.reduce((a, b) => a + (b - mean) ** 2, 0) / f.length);
    const nearest = Math.min(Infinity, ...frames.map((q) => apart(q, f)));
    check(`${name} at ${t.toFixed(1)} s`, mean > 2 && spread > 4 && nearest > 4, `mean ${mean.toFixed(0)}, spread ${spread.toFixed(0)}, nearest frame differs by ${Number.isFinite(nearest) ? nearest.toFixed(0) : 'n/a'}`);
    frames.push(f);
    writeFileSync(path.join(out, `${String(frames.length).padStart(2, '0')}.png`), await page.screenshot());
  }

  await settle(24);
  const before = await grab();
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.mouse.move(820, 360, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  const rig = await page.evaluate(() => ({ ...CARTOGRAPHY.engine.rig }));
  check('drag takes the camera', Math.abs(rig.yaw) > 10 && apart(before, await grab()) > 3, `yaw ${rig.yaw.toFixed(1)} degrees`);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(500);
  check('scroll moves the camera', await page.evaluate(() => CARTOGRAPHY.engine.rig.zoom < 0.9));
  await page.keyboard.press('r');
  await page.waitForTimeout(700);

  await page.keyboard.press('h');
  await page.waitForTimeout(600);
  const hidden = await page.evaluate(() => getComputedStyle(document.getElementById('hud')).visibility);
  await page.keyboard.press('h');
  await page.waitForTimeout(600);
  check('H toggles the HUD', hidden === 'hidden' && (await page.evaluate(() => getComputedStyle(document.getElementById('hud')).visibility)) === 'visible');

  const bar = await page.locator('.scrub').boundingBox();
  await page.mouse.click(bar.x + 46 + (bar.width - 58) * 0.75, bar.y + bar.height / 2);
  await page.waitForTimeout(200);
  check('timeline scrubs', await page.evaluate(() => Math.abs(CARTOGRAPHY.time() - 78) < 0.6));

  const segments = await page.evaluate(() => [...CARTOGRAPHY.timeline.PHASES, ...CARTOGRAPHY.timeline.TRANSITIONS].map(({ name, start, end }) => ({ name, start, end })));
  const missed = [];
  for (const { name, start, end } of segments) {
    await page.mouse.click(bar.x + 46 + (bar.width - 58) * ((start + end) / 208), bar.y + bar.height - 8);
    await page.waitForTimeout(80);
    if (!(await page.evaluate((s) => Math.abs(CARTOGRAPHY.time() - s) < 0.1, start))) missed.push(name);
  }
  check('all 11 phase and transition markers jump to their start', segments.length === 11 && missed.length === 0, missed.join(', '));
  await page.keyboard.press('Shift+Digit3');
  await page.waitForTimeout(80);
  check('Shift+3 opens the third transition', await page.evaluate(() => Math.abs(CARTOGRAPHY.time() - 49.5) < 0.1));

  const values = () => page.evaluate(() => [...document.querySelectorAll('.reading dd')].map((d) => d.textContent).join('|'));
  const cases = [
    [24, 'dustLoad', 2], [24, 'scatteringG', -0.2], [24, 'hardness', 1.4], [24, 'extinctionRv', 5.5], [42, 'lensMass', 2.4], [42, 'lensShift', 14], [58, 'dustBeta', 0.15], [58, 'windAngle', 15],
    [82, 'sunElevation', 30], [82, 'turbidity', 5], [97, 'incidence', -8], [97, 'apex', 45], [5, 'coreDensity', 2],
  ];
  for (const [t, key, value] of cases) {
    await settle(t);
    await page.waitForTimeout(500);
    const picture = await grab();
    const text = await values();
    await page.locator(`[data-param="${key}"]`).evaluate((n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); }, value);
    await page.waitForTimeout(900);
    const moved = apart(picture, await grab());
    const told = (await values()) !== text;
    check(`control ${key}`, moved > 0.25 && (told || ['dustLoad', 'hardness'].includes(key)), `picture ${moved.toFixed(1)}, telemetry ${told ? 'updates' : 'unchanged'}`);
    await page.evaluate(() => CARTOGRAPHY.resetParams());
  }
  await settle(97);
  for (const glass of ['N-BK7', 'Fused Silica', 'Diamond', 'N-SF11']) {
    const picture = await grab();
    await page.locator(`[data-value="${glass}"]`).click();
    await page.waitForTimeout(900);
    const shown = await page.evaluate(() => CARTOGRAPHY.state.room.bench.glass);
    check(`glass ${glass}`, shown === glass && apart(picture, await grab()) > 0.2);
  }

  await settle(42);
  await page.waitForFunction(() => CARTOGRAPHY.engine.count >= 64, null, { timeout: 60000 });
  await page.setViewportSize({ width: 900, height: 900 });
  await page.waitForTimeout(900);
  const refit = await page.evaluate(() => {
    const { engine } = CARTOGRAPHY;
    const view = document.getElementById('view');
    return { size: [view.width, view.height], aspect: engine.state.tan[0] / engine.state.tan[1], count: engine.count };
  });
  check('a held frame redraws when the window changes shape', refit.size[0] === 900 && refit.size[1] === 900 && Math.abs(refit.aspect - 1) < 0.01 && refit.count > 0, `${refit.size.join('x')}, aspect ${refit.aspect.toFixed(2)}`);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(600);

  await page.evaluate(() => { CARTOGRAPHY.seek(80); CARTOGRAPHY.toggleSound(); });
  await page.waitForFunction(() => CARTOGRAPHY.player.state === 'ready', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const drone = await page.evaluate(() => CARTOGRAPHY.player.level());
  await page.keyboard.press('Space');
  await page.waitForTimeout(1800);
  const sound = await page.evaluate(() => ({ level: CARTOGRAPHY.player.level(), drift: Math.abs(CARTOGRAPHY.player.time() - CARTOGRAPHY.time()) }));
  check('live score sounds while playing', sound.level > 0.005, `level ${sound.level.toFixed(3)}, ${(sound.drift * 1000).toFixed(0)} ms from picture`);
  check('live score stays within 80 ms of the picture', sound.drift < 0.08);
  check('the held frame hums', drone > 0.002, `level ${drone.toFixed(3)}`);
  check('no console errors or warnings', problems.length === 0, [...new Set(problems)].join(' / '));
  check('no network requests', outside.length === 0, outside.join(' '));
} finally {
  await browser.close();
}
const failed = checks.filter((c) => !c).length;
console.log(`${checks.length - failed} of ${checks.length} checks passed`);
if (failed) process.exitCode = 1;
