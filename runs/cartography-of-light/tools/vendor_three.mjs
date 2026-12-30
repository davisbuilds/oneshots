import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const [corePath, modulePath] = process.argv.slice(2);
if (!corePath || !modulePath) {
  console.error('usage: node tools/vendor_three.mjs <three.core.js> <three.module.js>');
  process.exit(2);
}
const read = (p) => readFileSync(p, 'utf8');
const sha = (s) => createHash('sha256').update(s).digest('hex');

const squeeze = (src) => src
  .replace(/^[ \t]*\/\*\*[\s\S]*?\*\/[ \t]*$/gm, '')
  .split('\n')
  .map((l) => l.replace(/^[ \t]+/, '').replace(/[ \t]+$/, ''))
  .filter((l) => l && !l.startsWith('//'))
  .join('\n');

const names = (list) => list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
  const [a, b] = s.split(/\s+as\s+/);
  return b ? `${b}: ${a}` : a;
});

const core = read(corePath);
const mod = read(modulePath);
const revision = /REVISION = '([^']+)'/.exec(core)[1];

let coreBody = squeeze(core);
const coreExports = [];
coreBody = coreBody.replace(/^export \{([^}]*)\};?$/gm, (_, l) => { coreExports.push(...names(l)); return ''; });

let modBody = squeeze(mod);
const modExports = [];
modBody = modBody.replace(/^import \{([^}]*)\} from '[^']*';?$/gm, (_, l) => `const { ${names(l).map((s) => s.split(': ').reverse().join(': ')).join(', ')} } = __core;`);
modBody = modBody.replace(/^export \{[^}]*\} from '[^']*';?$/gm, '');
modBody = modBody.replace(/^export \{([^}]*)\};?$/gm, (_, l) => { modExports.push(...names(l)); return ''; });
if (/^(import|export)\b/m.test(coreBody + '\n' + modBody)) throw new Error('unhandled module syntax');

const out = `/**
 * @license
 * Copyright 2010-2026 Three.js Authors
 * SPDX-License-Identifier: MIT
 * Three.js r${revision}, comments and indentation removed, wrapped as a classic script by tools/vendor_three.mjs.
 * three.core.js sha256 ${sha(core)}
 * three.module.js sha256 ${sha(mod)}
 */
globalThis.THREE = (() => {
'use strict';
const __core = (() => {
${coreBody}
return { ${coreExports.join(', ')} };
})();
const __gl = (() => {
${modBody}
return { ${modExports.join(', ')} };
})();
return { ...__core, ...__gl };
})();
`;
const target = new URL('../vendor/three.global.js', import.meta.url);
writeFileSync(target, out);
console.log(`three r${revision}: ${(out.length / 1024).toFixed(0)} KiB`);
