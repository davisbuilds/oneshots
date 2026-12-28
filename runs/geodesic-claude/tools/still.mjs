import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { openPage } from './session.mjs';

/** Renders stills from shot overrides: node tools/still.mjs --out a.png '{"r":20}' */
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'still.png' },
    width: { type: 'string', default: '1920' },
    height: { type: 'string', default: '804' },
    samples: { type: 'string', default: '4' },
    at: { type: 'string' },
    galaxy: { type: 'string', default: '1024' },
  },
});
const width = Number(values.width);
const height = Number(values.height);
const { browser, page, problems } = await openPage({ width: 640, height: 360, query: `?still&galaxy=${values.galaxy}` });
try {
  await page.waitForFunction(() => window.geodesic?.ready, null, { timeout: 180000 });
  const list = positionals.length ? positionals : ['{}'];
  for (const [i, text] of list.entries()) {
    const result = await page.evaluate(
      async ({ width, height, samples, override, at }) => {
        const { engine, BASE_SHOT, filmShot, aimAtMoon } = window.geodesic;
        engine.setSize(width, height, 1);
        const base = at === null ? BASE_SHOT : filmShot(at);
        const shot = { ...base, ...override };
        if (override.aim) {
          const { yaw, pitch } = aimAtMoon(shot);
          shot.yaw = yaw + override.aim[0];
          shot.pitch = pitch + override.aim[1];
        }
        const quality = { samples, step: 0.8, maxSteps: 220, diskSampling: 1, ...override.quality };
        const t0 = performance.now();
        engine.renderFrame(() => shot, quality, 0);
        engine.gl.finish();
        const url = engine.renderer.domElement.toDataURL('image/png');
        return { url, ms: performance.now() - t0 };
      },
      { width, height, samples: Number(values.samples), override: JSON.parse(text), at: values.at ? Number(values.at) : null },
    );
    const name = list.length > 1 ? values.out.replace(/(\.\w+)$/, `-${i}$1`) : values.out;
    writeFileSync(name, Buffer.from(result.url.split(',')[1], 'base64'));
    console.log(`${name} ${result.ms.toFixed(0)} ms`);
  }
  const notable = problems.filter((p) => !p.includes('GPU stall due to ReadPixels'));
  if (notable.length) console.log(notable.join('\n').slice(0, 6000));
} finally {
  await browser.close();
}
