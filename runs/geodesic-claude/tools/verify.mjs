import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CHAPTERS, CUES, DURATION } from '../src/film/timeline.js';
import { gpuParity } from './gpu-parity.mjs';
import { openPage, outputRoot, run } from './session.mjs';

/**
 * End-to-end checks. With no options everything runs.
 *   --browser  the page from disk: acts, controls, console, network
 *   --physics  every sampled GPU ray against the CPU integrator
 *   --film     the finished film and score in output/
 */
const { values: options } = parseArgs({
  options: {
    browser: { type: 'boolean' },
    physics: { type: 'boolean' },
    film: { type: 'boolean' },
    file: { type: 'string', default: join(outputRoot, 'geodesic.mp4') },
    wav: { type: 'string', default: join(outputRoot, 'geodesic_score.wav') },
    width: { type: 'string', default: '1920' },
    height: { type: 'string', default: '804' },
    fps: { type: 'string', default: '30' },
  },
});
const all = !options.browser && !options.physics && !options.film;
let failures = 0;

const WINDOWS = [[960, 540], [1024, 600], [1280, 640], [1280, 720], [1440, 810], [1600, 900]];

async function check(name, body) {
  try {
    const note = await body();
    console.log(`ok    ${name}${note ? ` (${note})` : ''}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

/** Drivers report a slow synchronous readback as a warning; only these tools read pixels that way. */
const real = (problems) => problems.filter((p) => !/GPU stall due to ReadPixels/.test(p));

async function verifyBrowser() {
  const { browser, page, problems, requests } = await openPage({ width: WINDOWS[0][0], height: WINDOWS[0][1], query: '?galaxy=256' });
  const state = () =>
    page.evaluate(() => {
      const o = window.geodesic.observatory;
      const shot = o.current();
      return { mode: o.mode, playing: o.film.playing, t: o.film.t, r: shot.r, theta: shot.theta, spin: shot.spin, motion: o.motion, rays: o.rays.visible, tally: { ...o.rays.tally } };
    });
  const until = (body, arg, timeout = 30000) => page.waitForFunction(body, arg, { timeout });
  /** Reads what is on the canvas as a small grey picture. */
  const look = () =>
    page.evaluate(
      () =>
        new Promise((ok) => {
          requestAnimationFrame(() => {
            const o = window.geodesic.observatory;
            if (o && !o.stopped) o.tick(performance.now());
            const small = Object.assign(document.createElement('canvas'), { width: 64, height: 36 });
            const c = small.getContext('2d', { willReadFrequently: true });
            c.drawImage(document.getElementById('view'), 0, 0, 64, 36);
            const { data } = c.getImageData(0, 0, 64, 36);
            const grey = [];
            for (let i = 0; i < data.length; i += 4) grey.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
            ok(grey);
          });
        }),
    );
  const spread = (g) => Math.sqrt(g.reduce((s, v) => s + (v - g.reduce((p, q) => p + q, 0) / g.length) ** 2, 0) / g.length);
  const difference = (p, q) => p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / p.length;

  /** Opens a folded section of the instruments the way a visitor would. */
  const unfold = async (id) => {
    const button = page.locator(`#${id} legend button`);
    if ((await button.getAttribute('aria-expanded')) === 'false') await button.click();
  };

  try {
    await check('the page opens from disk with a WebGL 2 context', async () => {
      await until(() => window.geodesic?.ready, null, 90000);
      const { webgl2, mode } = await page.evaluate(() => ({
        webgl2: window.geodesic.engine.gl instanceof WebGL2RenderingContext,
        mode: document.body.dataset.mode,
      }));
      assert.ok(webgl2);
      assert.equal(mode, 'hero');
    });

    await check('the opening view is a live picture with both ways in', async () => {
      await page.waitForTimeout(2500);
      assert.ok(await page.isVisible('#play-film'));
      assert.ok(await page.isVisible('#explore'));
      const grey = await look();
      assert.ok(spread(grey) > 12, `spread ${spread(grey)}`);
    });

    await check('Play film starts the clock and the score', async () => {
      await page.click('#play-film');
      await until(() => window.geodesic.observatory.film.t > 1);
      await until(() => window.geodesic.observatory.player.running, null, 60000);
      const { film, sound } = await page.evaluate(() => {
        const o = window.geodesic.observatory;
        return { film: o.film.t, sound: o.player.time };
      });
      assert.ok(Math.abs(film - sound) < 1.5, `film ${film}, sound ${sound}`);
      assert.equal((await state()).mode, 'film');
    });

    await check('the timeline scrubs and chapter markers jump', async () => {
      await page.mouse.move(400, 300);
      await page.evaluate(() => {
        const s = document.getElementById('scrub');
        s.value = 28;
        s.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const { t } = await state();
      assert.ok(t >= 27.9 && t < 31, `t ${t}`);
      assert.equal(await page.isVisible('#panel'), false);
      assert.ok(await page.isVisible('#telemetry'));
      await page.click('#chapters li:nth-child(3) button');
      const after = await state();
      assert.ok(after.t >= CHAPTERS[2].at && after.t < CHAPTERS[2].at + 3, `t ${after.t}`);
    });

    await check('Space pauses the film and hands over the same view; Space again resumes', async () => {
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press('Space');
      const paused = await state();
      assert.equal(paused.mode, 'explore');
      const film = await page.evaluate(() => window.geodesic.filmShot(window.geodesic.observatory.film.t));
      assert.ok(Math.abs(film.r - paused.r) < 1e-6 && Math.abs(film.theta - paused.theta) < 1e-6);
      await page.waitForTimeout(600);
      assert.equal((await state()).t, paused.t);
      await page.keyboard.press('Space');
      await until((t) => window.geodesic.observatory.film.t > t + 0.3, paused.t);
      assert.equal((await state()).mode, 'film');
    });

    await check('dragging the canvas takes the camera from the playing film', async () => {
      await page.mouse.move(420, 260);
      await page.mouse.down();
      await page.mouse.move(520, 300, { steps: 5 });
      await page.mouse.up();
      const before = await state();
      assert.equal(before.mode, 'explore');
      assert.equal(before.playing, false);
      await page.waitForTimeout(900);
      assert.notEqual((await state()).theta, before.theta);
    });

    await check('the spin slider moves the hole from Schwarzschild to near-extremal Kerr and the picture changes', async () => {
      await unfold('places');
      await page.click('[data-preset="deep"]');
      await until(() => !window.geodesic.observatory.travel);
      await page.click('[data-preset="polar"]');
      await until(() => !window.geodesic.observatory.travel);
      const set = (v) => page.locator('#spin').fill(String(v));
      await set(0);
      await page.waitForTimeout(700);
      const still = await look();
      assert.equal((await state()).spin, 0);
      await set(0.998);
      await page.waitForTimeout(700);
      const spun = await look();
      assert.equal((await state()).spin, 0.998);
      assert.equal(await page.textContent('#spin-out'), '0.998');
      const moved = difference(still, spun);
      assert.ok(moved > 1.5, `difference ${moved}`);
      return `mean change ${moved.toFixed(1)} of 255`;
    });

    await check('the caption and the clock sentence follow what is on screen', async () => {
      await unfold('places');
      await page.click('[data-preset="polar"]');
      await until(() => document.getElementById('caption').textContent.startsWith('Straight down'));
      const { clock, sentence } = await page.evaluate(() => ({ clock: window.geodesic.observatory.telemetry.clock, sentence: document.getElementById('t-far').textContent }));
      const [, hours, minutes] = sentence.match(/(\d+) h (\d+) min/).map(Number);
      assert.ok(Math.abs(hours * 60 + minutes - 60 / clock) <= 1.5, `${sentence} at clock rate ${clock}`);
    });

    await check('selecting a preset after taking over before ignition restores disk emission', async () => {
      await page.evaluate(() => {
        const o = window.geodesic.observatory;
        o.seek(2);
        o.takeOver();
      });
      assert.equal(await page.evaluate(() => window.geodesic.observatory.free.diskGain), 0);
      await unfold('places');
      await page.click('[data-preset="plane"]');
      await until(() => !window.geodesic.observatory.travel);
      const { gain, base } = await page.evaluate(() => ({
        gain: window.geodesic.observatory.free.diskGain,
        base: window.geodesic.BASE_SHOT.diskGain,
      }));
      assert.ok(Math.abs(gain - base) < 1e-6, `diskGain ${gain}, expected ${base}`);
    });

    await check('paused explore view invalidates its still cache while exposure adapts', async () => {
      const { invalidated, stoppedAfterSettle } = await page.evaluate(() => {
        const o = window.geodesic.observatory;
        o.flow = false;
        o.travel = null;
        o.velocity = { azimuth: 0, theta: 0, zoom: 0, yaw: 0, pitch: 0 };
        const shot = { ...o.free };
        o.render(shot, 16);
        o.render(shot, 16);
        const before = o.still.count;
        shot.exposure = Math.min(1.2, shot.exposure * 1.5);
        o.render(shot, 16);
        const after = o.still.count;
        o.still.count = 48;
        const expBefore = o.free.exposure;
        o.engine.meter.serial += 1;
        o.engine.meter.value = 0.01;
        o.expose(0.1);
        return { invalidated: before > 0 && after === 0, stoppedAfterSettle: o.free.exposure === expBefore };
      });
      assert.equal(invalidated, true, 'changing exposure did not invalidate paused still cache');
      assert.equal(stoppedAfterSettle, true, 'expose() kept mutating exposure after still settled');
    });

    await check('disk, quality and motion controls reach the engine', async () => {
      await unfold('disk');
      for (const [id, key, value] of [['temperature', 'diskTemperature', 4200], ['turbulence', 'diskTurbulence', 0.2]]) {
        await page.locator(`#${id}`).fill(String(value));
        assert.equal(await page.evaluate((k) => window.geodesic.observatory.free[k], key), value);
      }
      await page.locator('#inclination').fill('70');
      assert.ok(Math.abs((await state()).theta - (70 * Math.PI) / 180) < 0.02);
      await page.selectOption('#quality', 'low');
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => window.geodesic.observatory.scale), 0.5);
      await page.selectOption('#quality', 'auto');
      await unfold('motion');
      await page.click('[data-motion="orbit"]');
      assert.equal((await state()).motion, 'orbit');
    });

    await check('automatic quality steps down on a machine that stays very slow, and ignores one long pause', async () => {
      const { slow, pause } = await page.evaluate(() => {
        const o = window.geodesic.observatory;
        const kept = { pace: { ...o.pace }, scaleIndex: o.scaleIndex, manualScale: o.manualScale };
        const run = (times) => {
          Object.assign(o.pace, { mean: 16, since: 0, stalls: 0, blockedUntil: 0 });
          Object.assign(o, { scaleIndex: 3, manualScale: null });
          times.forEach((ms) => o.adapt(ms));
          return o.scaleIndex;
        };
        const result = { slow: run(Array(180).fill(1500)), pause: run([...Array(20).fill(16.7), 8000, ...Array(20).fill(16.7)]) };
        Object.assign(o.pace, kept.pace);
        Object.assign(o, { scaleIndex: kept.scaleIndex, manualScale: kept.manualScale });
        return result;
      });
      assert.equal(slow, 9, `scale step ${slow} after 180 slow frames, 9 is the lowest`);
      assert.equal(pause, 3, `scale step ${pause} after one pause`);
    });

    await check('the ray visualizer fires a fan that escapes, orbits and falls', async () => {
      const before = await look();
      await unfold('light');
      await page.click('#rays');
      await until(() => !window.geodesic.observatory.travel);
      await page.waitForTimeout(2500);
      const { rays, tally } = await state();
      assert.ok(rays);
      assert.equal(tally.escaped + tally.captured + tally.orbited, 49);
      assert.ok(tally.escaped > 0 && tally.captured > 0 && tally.orbited > 0, JSON.stringify(tally));
      assert.ok(difference(before, await look()) > 2);
      const names = await page.evaluate(() => [...document.querySelectorAll('#notes text')].map((x) => x.textContent));
      assert.ok(names.includes('Event horizon') && names.includes('Last stable orbit'), names.join());
      await page.click('#rays');
      return `${tally.escaped} escape, ${tally.captured} fall in, ${tally.orbited} loop`;
    });

    await check('every section opens in every window size without cutting off a control', async () => {
      const cut = [];
      const measure = async (label) => {
        const lost = await page.evaluate(() => {
          const { bottom } = document.getElementById('panel').getBoundingClientRect();
          return [...document.querySelectorAll('#panel input, #panel button, #panel select, #ray-tally li')].filter((x) => x.offsetParent && x.getBoundingClientRect().bottom > bottom + 1).map((x) => x.id || x.textContent);
        });
        if (lost.length) cut.push(`${label}: ${lost}`);
      };
      await page.setViewportSize({ width: 1280, height: 720 });
      await until(() => !window.geodesic.observatory.rays.visible);
      await page.evaluate(() => document.getElementById('ray-tally').replaceChildren());
      await unfold('light');
      await page.click('#rays');
      await until(() => document.querySelectorAll('#ray-tally li').length === 3);
      await measure('just switched on');
      for (const [width, height] of WINDOWS) {
        await page.setViewportSize({ width, height });
        for (const id of ['light', 'places', 'motion', 'disk']) {
          await unfold(id);
          await measure(`${width}x${height}, ${id} open`);
        }
      }
      await page.setViewportSize({ width: WINDOWS[0][0], height: WINDOWS[0][1] });
      await unfold('light');
      await page.click('#rays');
      assert.deepEqual(cut, []);
      return `${WINDOWS.length} sizes, light rays on`;
    });

    await check('H hides the instruments and brings them back', async () => {
      await page.evaluate(() => document.activeElement?.blur());
      const settles = (value) => until((v) => Number(getComputedStyle(document.getElementById('hud')).opacity) === v, value);
      await page.keyboard.press('h');
      await settles(0);
      await page.keyboard.press('h');
      await settles(1);
    });

    await check('free fall crosses the horizon and the telemetry says so', async () => {
      await page.locator('#spin').fill('0.9');
      await page.evaluate(() => {
        const o = window.geodesic.observatory;
        o.travel = null;
        o.free.r = 2.2;
        o.setMotion('fall');
      });
      await until(() => window.geodesic.observatory.telemetry.outside === false);
      await until(() => document.getElementById('where').textContent.includes('Inside'));
      assert.equal(await page.textContent('#t-c'), 'inside');
    });

    await check('every act draws a distinct picture, and a repeated frame is identical', async () => {
      const times = [3, 9, 12.8, 18, 24, 31, 38, 44, 50, 56.5, 61, 72.5];
      const { pictures, same } = await page.evaluate(async (times) => {
        const g = window.geodesic;
        g.observatory.stopped = true;
        g.engine.band = 1;
        g.engine.setSize(320, 134, 1);
        const canvas = g.engine.renderer.domElement;
        const read = (i) => {
          g.renderFilmFrame(i, { fps: 30, samples: 1 });
          const c = Object.assign(document.createElement('canvas'), { width: 320, height: 134 }).getContext('2d', { willReadFrequently: true });
          c.drawImage(canvas, 0, 0);
          return c.getImageData(0, 0, 320, 134).data;
        };
        const pictures = times.map((t) => {
          const data = read(Math.round(t * 30));
          const grey = [];
          for (let i = 0; i < data.length; i += 4) grey.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
          return grey;
        });
        const p = read(1080);
        const q = read(1080);
        return { pictures, same: p.every((v, i) => v === q[i]) };
      }, times);
      pictures.forEach((g, i) => assert.ok(spread(g) > 4, `${times[i]} s is blank: spread ${spread(g)}`));
      let least = Infinity;
      pictures.forEach((p, i) => pictures.slice(i + 1).forEach((q) => (least = Math.min(least, difference(p, q)))));
      assert.ok(least > 2, `closest pair differs by ${least}`);
      assert.ok(same);
      return `${times.length} times, closest pair differs by ${least.toFixed(1)} of 255`;
    });

    await check('no console errors or warnings, page errors or network requests', () => {
      assert.deepEqual(real(problems), []);
      assert.deepEqual(requests, []);
    });
  } finally {
    await browser.close();
  }
}

async function verifyPhysics() {
  const { browser, page, problems } = await openPage({ width: 480, height: 480, query: '?still&galaxy=64' });
  try {
    await page.waitForFunction(() => window.geodesic?.ready, null, { timeout: 90000 });
    const cameras = [
      { spin: 0, r: 30, theta: Math.PI / 2, fov: 28 },
      { spin: 0.998, r: 30, theta: Math.PI / 2 - 0.02, fov: 28 },
      { spin: 0.9, r: 12, theta: 0.7, fov: 60 },
      { spin: 0.998, r: 1.6, theta: 0.5, fov: 90, hover: 0 },
    ];
    for (const camera of cameras) {
      await check(`GPU rays match the CPU at a* = ${camera.spin}, r = ${camera.r} M`, async () => {
        const m = await gpuParity(page, camera);
        assert.ok(m.mismatched <= m.compared * 0.001, `${m.mismatched} of ${m.compared} rays end differently`);
        assert.ok(m.median < 1e-3, `median direction error ${m.median}`);
        if (camera.spin === 0) {
          const b = 3 * Math.sqrt(3);
          const expected = Math.tan(Math.asin((b / camera.r) * Math.sqrt(1 - 2 / camera.r))) / m.pixelTan;
          assert.ok(Math.abs(m.shadowRadiusPx / expected - 1) < 0.01, `shadow ${m.shadowRadiusPx} px, analytic ${expected} px`);
        }
        return `${m.compared} rays, ${m.mismatched} differ in fate, median error ${m.median.toExponential(1)} rad`;
      });
    }
    await check('gas beside a ray that leaves for infinity looks the same with steps four times finer', async () => {
      const [normal, fine] = await page.evaluate(() => {
        const { engine, QUALITY, BASE_SHOT } = window.geodesic;
        engine.setSize(640, 360, 1);
        const shot = { ...BASE_SHOT, spin: 0.998, r: 3.09, theta: 1.2, yaw: -1.12, pitch: 0.1, roll: 0.16, fov: 78, hover: 1, diskTemperature: 1200, exposure: 0.35, moon: 0, time: 40 };
        return [{}, { step: 0.25, maxSteps: 700 }].map((finer) => {
          engine.renderFrame(() => shot, { ...QUALITY.high, samples: 4, ring: 0, ...finer }, 0);
          const c = Object.assign(document.createElement('canvas'), { width: 250, height: 180 }).getContext('2d', { willReadFrequently: true });
          c.drawImage(engine.renderer.domElement, 0, 50, 250, 180, 0, 0, 250, 180);
          return [...c.getImageData(0, 0, 250, 180).data];
        });
      });
      const apart = normal.map((v, i) => Math.abs(v - fine[i])).sort((p, q) => p - q);
      const worst = apart[Math.floor(apart.length * 0.999)];
      assert.ok(worst < 12, `one value in a thousand differs by ${worst} of 255 or more`);
      return `999 of 1000 values within ${worst} of 255`;
    });
    await check('no console errors while testing rays', () => assert.deepEqual(real(problems), []));
  } finally {
    await browser.close();
  }
}

async function pcm(file) {
  const { execFileSync } = await import('node:child_process');
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a:0', '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'], { maxBuffer: 1 << 28 });
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const left = new Float32Array(x.length / 2);
  const right = new Float32Array(x.length / 2);
  for (let i = 0; i < left.length; i++) {
    left[i] = x[2 * i];
    right[i] = x[2 * i + 1];
  }
  return [left, right];
}

async function verifyFilm() {
  const file = resolve(options.file);
  const wav = resolve(options.wav);
  const [width, height, fps] = [options.width, options.height, options.fps].map(Number);
  if (!existsSync(file) || !existsSync(wav)) {
    failures += 1;
    console.log(`FAIL  the film and score exist\n      Missing ${[file, wav].filter((f) => !existsSync(f)).join(' and ')}. Run node tools/score.mjs and node tools/film.mjs first.`);
    return;
  }
  const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file], { capture: true }));
  const video = probe.streams.find((s) => s.codec_type === 'video');
  const audio = probe.streams.find((s) => s.codec_type === 'audio');

  await check('the film has the exact frame count, size, rate and codecs', () => {
    assert.equal(video.codec_name, 'h264');
    assert.equal(video.pix_fmt, 'yuv420p');
    assert.deepEqual([video.width, video.height], [width, height]);
    assert.equal(video.r_frame_rate, `${fps}/1`);
    assert.equal(video.avg_frame_rate, `${fps}/1`);
    assert.equal(Number(video.nb_read_frames), DURATION * fps);
    assert.equal(audio.codec_name, 'aac');
    assert.equal(audio.channels, 2);
    assert.equal(Number(audio.sample_rate), 48000);
    return `${video.nb_read_frames} frames, ${width}x${height}, ${fps} fps`;
  });

  await check('picture and sound last equally long', () => {
    const gap = Math.abs(Number(video.duration) - Number(audio.duration));
    assert.ok(Math.abs(Number(video.duration) - DURATION) < 1e-3);
    assert.ok(gap <= 1 / fps, `differ by ${gap} s`);
    return `${Number(video.duration).toFixed(3)} s and ${Number(audio.duration).toFixed(3)} s`;
  });

  await check('the WAV is 48 kHz stereo at the film length', () => {
    const head = readFileSync(wav).subarray(0, 64);
    assert.equal(head.toString('latin1', 0, 4), 'RIFF');
    assert.equal(head.readUInt16LE(22), 2);
    assert.equal(head.readUInt32LE(24), 48000);
  });

  const score = await pcm(wav);
  const heard = await pcm(file);

  await check('the score is stereo, never silent before the end, and does not clip', () => {
    assert.equal(score[0].length, DURATION * 48000);
    const rms = (x, from, to) => Math.sqrt(x.subarray(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
    const quiet = [];
    for (let s = 1; s < DURATION - 4; s++) for (const x of score) if (rms(x, s * 48000, (s + 1) * 48000) < 1e-3) quiet.push(s);
    const abyss = quiet.filter((s) => s < Math.floor(CUES.horizon) || s > Math.ceil(CUES.card));
    assert.deepEqual(abyss, [], `silent seconds: ${abyss}`);
    const side = score[0].map((v, i) => v - score[1][i]);
    assert.ok(rms(side, 0, side.length) > 0.05 * rms(score[0], 0, side.length));
    const peak = score.reduce((m, x) => x.reduce((p, v) => Math.max(p, Math.abs(v)), m), 0);
    assert.ok(peak < 1, `peak ${peak}`);
    return `peak ${(20 * Math.log10(peak)).toFixed(1)} dB`;
  });

  await check('the sound in the film lines up with the score', () => {
    const at = Math.round(CUES.ignition * 48000);
    const span = 48000 * 2;
    let best = [-Infinity, 0];
    for (let lag = -2400; lag <= 2400; lag += 4) {
      let sum = 0;
      for (let i = 0; i < span; i += 8) sum += score[0][at + i] * (heard[0][at + i + lag] ?? 0);
      if (sum > best[0]) best = [sum, lag];
    }
    assert.ok(Math.abs(best[1]) <= 48, `offset ${best[1]} samples`);
    return `offset ${best[1]} samples`;
  });

  await check('pictures are present through every act, dark only where the film means it', async () => {
    const { execFileSync } = await import('node:child_process');
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'fps=2,scale=32:14,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 });
    const size = 32 * 14;
    const dark = [];
    for (let i = 0; i * size < raw.length; i++) {
      const picture = raw.subarray(i * size, (i + 1) * size);
      if (Math.max(...picture) < 24) dark.push(i / 2);
    }
    const planned = (t) => Math.abs(t - CUES.moonClosest) <= 0.6 || (t >= CUES.dark - 0.8 && t <= CUES.turnOutward + 1);
    const stray = dark.filter((t) => t > 0.5 && t < CUES.horizon - 1 && !planned(t));
    assert.deepEqual(stray, [], `dark at ${stray}`);
    return `dark only around ${dark.join(', ') || 'nothing'} s`;
  });
}

if (all || options.browser) await verifyBrowser();
if (all || options.physics) await verifyPhysics();
if (all || options.film) await verifyFilm();
console.log(failures ? `${failures} failed` : 'All checks passed');
process.exitCode = failures ? 1 : 0;
