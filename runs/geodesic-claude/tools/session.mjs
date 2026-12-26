import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../../scripts/browser.mjs';

export const runRoot = fileURLToPath(new URL('../', import.meta.url));
export const outputRoot = fileURLToPath(new URL('../output/', import.meta.url));

/** Opens index.html from disk exactly as a reader would, recording every console error, page error and network request. */
export async function openPage({ width = 1280, height = 720, query = '', deviceScaleFactor = 1 } = {}) {
  const browser = await launchBrowser({
    headless: true,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  const problems = [];
  const requests = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('request', (r) => {
    if (/^(https?|wss?):/.test(r.url())) requests.push(r.url());
  });
  await page.goto(`file://${runRoot}index.html${query}`);
  return { browser, page, problems, requests };
}

export function run(command, args, { input, capture = false } = {}) {
  return new Promise((ok, fail) => {
    const child = spawn(command, args, { stdio: [input ? 'pipe' : 'ignore', capture ? 'pipe' : 'inherit', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout?.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? ok(out) : fail(new Error(`${command} exited ${code}\n${err.slice(-2000)}`))));
    if (input) child.stdin.end(input);
  });
}
