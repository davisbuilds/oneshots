import { launchBrowser } from '../../../scripts/browser.mjs';

export async function openStage({ width, height, quality = 'cinema', titles = false, params = {}, rig = {} }) {
  const browser = await launchBrowser({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const errors = [];
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 1800)); });
  await page.goto(new URL(`../index.html?film=1${titles ? '&titles=1' : ''}`, import.meta.url).href);
  await page.waitForFunction(() => globalThis.CARTOGRAPHY?.ready || globalThis.CARTOGRAPHY?.error, null, { timeout: 180000 });
  const failure = await page.evaluate(() => globalThis.CARTOGRAPHY.error);
  if (failure) {
    await browser.close();
    throw new Error(failure);
  }
  await page.evaluate(({ quality, params, rig }) => {
    const { engine, QUALITY } = globalThis.CARTOGRAPHY;
    engine.quality = QUALITY[quality];
    Object.assign(engine.params, params);
    Object.assign(engine.rig, rig);
  }, { quality, params, rig });
  const cdp = await page.context().newCDPSession(page);

  const shot = async (t, { samples = 16, adaptive = true, frame = Math.round(t * 30) } = {}) => {
    const count = await page.evaluate(({ t, samples, adaptive, frame }) => {
      const c = globalThis.CARTOGRAPHY;
      c.renderAt(t, { samples, adaptive, frame });
      c.titles(t);
      const gl = c.engine.renderer.getContext();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return c.engine.count;
    }, { t, samples, adaptive, frame });
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false });
    return { png: Buffer.from(data, 'base64'), samples: count };
  };
  return { page, errors, shot, close: () => browser.close() };
}
