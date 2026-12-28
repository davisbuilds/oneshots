import assert from 'node:assert/strict';
import { launchBrowser } from '../../scripts/browser.mjs';

function meanAbsDiff(a, b) {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) sum += Math.abs(a[i] - b[i]);
  return sum / Math.max(1, len);
}

const chromeArgs =
  process.platform === 'linux'
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'];

const browser = await launchBrowser({
  headless: true,
  args: chromeArgs,
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  const externalRequests = [];

  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('file://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  await page.goto(new URL('./index.html?still=1', import.meta.url).href);
  await page.waitForFunction(() => window.GEODESIC && window.GEODESIC.ready, null, { timeout: 60000 });

  const webglInfo = await page.evaluate(() => {
    const canvas = document.getElementById('stage');
    const gl = canvas.getContext('webgl2');
    return {
      hasWebGL2: Boolean(gl),
      width: canvas.width,
      height: canvas.height,
      renderer: gl ? gl.getParameter(gl.RENDERER) : 'none',
    };
  });
  assert.equal(webglInfo.hasWebGL2, true, 'WebGL2 context must initialize');
  assert.ok(webglInfo.width >= 640 && webglInfo.height >= 360, 'Canvas must be non-zero');
  assert.equal(externalRequests.length, 0, `Offline portability violated; external requests: ${externalRequests.join(', ')}`);

  const actTimes = [2.5, 26.8, 50.5, 76.4];
  const actBuffers = [];
  for (const t of actTimes) {
    await page.evaluate((sec) => {
      window.GEODESIC.setHudVisible(false);
      window.GEODESIC.setRaysVisible(false);
      window.GEODESIC.renderAtTime(sec);
    }, t);
    const stats = await page.evaluate(() => {
      const c = document.getElementById('stage');
      const gl = c.getContext('webgl2');
      const px = new Uint8Array(64 * 64 * 4);
      gl.readPixels(Math.floor(c.width / 2 - 32), Math.floor(c.height / 2 - 32), 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let mean = 0;
      let maxVal = 0;
      for (let i = 0; i < px.length; i += 4) {
        const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        mean += lum;
        if (lum > maxVal) maxVal = lum;
      }
      return { mean: mean / (64 * 64), maxVal };
    });
    const png = await page.screenshot({ type: 'png' });
    assert.ok(png.length > 20000, `Act at t=${t}s appears blank (${png.length} bytes)`);
    assert.ok(stats.maxVal > 12 || t === 2.5, `Act at t=${t}s center patch unexpectedly dark`);
    actBuffers.push(png);
  }

  for (let i = 0; i < actBuffers.length - 1; i++) {
    const diff = meanAbsDiff(actBuffers[i], actBuffers[i + 1]);
    assert.ok(diff > 1.0, `Acts ${i + 1} and ${i + 2} rendered identically (diff=${diff})`);
  }

  await page.evaluate(() => {
    window.GEODESIC.setHudVisible(true);
    window.GEODESIC.applyPreset('disk-plane', 0.0);
  });
  await page.click('#btn-controls');
  await page.waitForSelector('#control-drawer.open');

  const spinBefore = await page.textContent('#tel-spin');
  const beforeSpinShot = await page.screenshot({ type: 'png' });

  await page.evaluate(() => {
    const el = document.getElementById('ctrl-spin');
    el.value = '0.996';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const spinAfter = await page.textContent('#tel-spin');
  const afterSpinShot = await page.screenshot({ type: 'png' });
  assert.notEqual(spinBefore, spinAfter, 'Spin slider must update live telemetry');
  assert.ok(meanAbsDiff(beforeSpinShot, afterSpinShot) > 0.5, 'Spin slider must change rendered shadow/disk');

  await page.click('#btn-rays');
  const raysActive = await page.evaluate(() => document.getElementById('btn-rays').classList.contains('active'));
  const legendVisible = await page.evaluate(() => document.getElementById('rays-legend').classList.contains('visible'));
  assert.equal(raysActive, true, '3D Rays button should activate');
  assert.equal(legendVisible, true, '3D Rays legend should appear');
  const withRaysShot = await page.screenshot({ type: 'png' });
  assert.ok(meanAbsDiff(afterSpinShot, withRaysShot) > 0.5, '3D Rays toggle must render visible trajectories');
  await page.click('#btn-rays');

  await page.evaluate(() => {
    const scrubber = document.getElementById('timeline-scrubber');
    scrubber.value = '48.0';
    scrubber.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const scrubbedTime = await page.evaluate(() => window.GEODESIC.appState.filmTime);
  assert.ok(Math.abs(scrubbedTime - 48.0) < 0.2, `Scrubber failed: got ${scrubbedTime}`);

  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(740, 330, { steps: 4 });
  await page.mouse.up();
  const modeAfterDrag = await page.evaluate(() => window.GEODESIC.appState.mode);
  assert.equal(modeAfterDrag, 'explore', 'Dragging canvas must switch to interactive explore mode');

  const perf = await page.evaluate(() => {
    window.GEODESIC.setQuality('high');
    window.GEODESIC.setHudVisible(false);
    const gl = document.getElementById('stage').getContext('webgl2');
    const px = new Uint8Array(4);
    window.GEODESIC.renderAtTime(10.0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    const frames = 20;
    for (let i = 0; i < frames; i++) {
      window.GEODESIC.renderAtTime(10.0 + i * 0.15);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    const elapsed = performance.now() - t0;
    return { msPerFrame: elapsed / frames, fps: (frames * 1000) / elapsed };
  });

  assert.equal(errors.length, 0, `Browser errors encountered:\n${errors.join('\n')}`);
  console.log(
    `Browser verification passed: WebGL2 (${webglInfo.renderer}), 4 distinct acts, spin/rays/scrub/drag OK, measured ${perf.msPerFrame.toFixed(1)} ms/frame (${perf.fps.toFixed(1)} FPS) at 1280x720 high`,
  );
} finally {
  await browser.close();
}
