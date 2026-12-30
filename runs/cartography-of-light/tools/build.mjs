import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const entry = path.join(root, 'src/main.js');
const outFile = path.join(root, 'dist/cartography.js');

const ids = new Map();
const chunks = [];
const wanted = [];
const offered = new Map();
const idFor = (file) => path.relative(root, file);

function visit(file) {
  if (ids.has(file)) return;
  ids.set(file, idFor(file));
  let src = readFileSync(file, 'utf8');
  const exported = [];
  const resolve = (spec) => path.resolve(path.dirname(file), spec);
  const deps = [];
  const need = (spec) => {
    const f = resolve(spec);
    deps.push(f);
    return `__req(${JSON.stringify(idFor(f))})`;
  };
  src = src.replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+'(\.[^']+)';?$/gm, (_, n, s) => `const ${n} = ${need(s)};`);
  src = src.replace(/^import\s+\{([^}]*)\}\s+from\s+'(\.[^']+)';?$/gm, (_, l, s) => {
    for (const n of l.split(',').map((v) => v.trim().split(/\s+as\s+/)[0]).filter(Boolean)) wanted.push([idFor(file), idFor(resolve(s)), n]);
    return `const {${l.replace(/\s+as\s+/g, ': ')}} = ${need(s)};`;
  });
  src = src.replace(/^import\s+'(\.[^']+)';?$/gm, (_, s) => `${need(s)};`);
  src = src.replace(/^export\s+\*\s+as\s+(\w+)\s+from\s+'(\.[^']+)';?$/gm, (_, n, s) => {
    exported.push([n, n]);
    return `const ${n} = ${need(s)};`;
  });
  src = src.replace(/^export\s+(async\s+function|function\*?|class|const|let)\s+(\w+)/gm, (_, k, n) => {
    exported.push([n, n]);
    return `${k} ${n}`;
  });
  src = src.replace(/^export\s+\{([^}]*)\};?$/gm, (_, l) => {
    for (const s of l.split(',').map((v) => v.trim()).filter(Boolean)) {
      const [a, b] = s.split(/\s+as\s+/);
      exported.push([b ?? a, a]);
    }
    return '';
  });
  const stray = /^(import|export)\b.*$/m.exec(src);
  if (stray) throw new Error(`${idFor(file)}: unsupported module syntax: ${stray[0]}`);
  offered.set(idFor(file), new Set(exported.map(([n]) => n)));
  for (const d of deps) visit(d);
  const getters = exported.map(([n, l]) => `get ${n}() { return ${l}; }`).join(', ');
  chunks.push(`__def(${JSON.stringify(idFor(file))}, (__exp) => {\nObject.defineProperties(__exp, Object.getOwnPropertyDescriptors({ ${getters} }));\n${src.trim()}\n});`);
}

visit(entry);
const missing = wanted.filter(([, from, name]) => !offered.get(from)?.has(name));
if (missing.length) throw new Error(missing.map(([by, from, name]) => `${by} imports ${name}, which ${from} does not export`).join('\n'));
const bundle = `(() => {
'use strict';
const __defs = new Map();
const __mods = new Map();
const __def = (id, fn) => __defs.set(id, fn);
const __req = (id) => {
  if (!__mods.has(id)) {
    const exp = {};
    __mods.set(id, exp);
    __defs.get(id)(exp);
  }
  return __mods.get(id);
};
${chunks.join('\n')}
__req(${JSON.stringify(idFor(entry))});
})();
`;

if (process.argv.includes('--check')) {
  if (!existsSync(outFile) || readFileSync(outFile, 'utf8') !== bundle) {
    console.error('dist/cartography.js is stale; run node tools/build.mjs');
    process.exit(1);
  }
  console.log(`dist/cartography.js is current (${(bundle.length / 1024).toFixed(0)} KiB, ${ids.size} modules)`);
} else {
  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, bundle);
  console.log(`dist/cartography.js ${(bundle.length / 1024).toFixed(0)} KiB from ${ids.size} modules`);
}
