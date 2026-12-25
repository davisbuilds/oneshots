import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(resolve(root, path), 'utf8');

/**
 * Links the ES modules under src/ into one classic script. Pages opened from
 * file:// may not import modules, so every module becomes a function scope
 * that returns its exports, in dependency order.
 */
function link(entry) {
  const order = [];
  const seen = new Map();
  const visit = (path) => {
    if (seen.has(path)) {
      if (seen.get(path) === 'open') throw new Error(`Import cycle through ${path}`);
      return;
    }
    seen.set(path, 'open');
    let source = read(path);
    const names = [];
    source = source.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?$/gm, (_, list, from) => {
      const target = posix.normalize(posix.join(dirname(path), from));
      visit(target);
      return `const {${list.replace(/(\w+)\s+as\s+(\w+)/g, '$1: $2')}} = modules[${JSON.stringify(target)}];`;
    });
    source = source.replace(/^export\s*\{([^}]*)\};?$/gm, (_, list) => {
      for (const item of list.split(',').map((s) => s.trim()).filter(Boolean)) names.push(item);
      return '';
    });
    source = source.replace(/^export\s+((?:async\s+)?(?:function\*?|class|const)\s+(\w+))/gm, (_, head, name) => {
      names.push(name);
      return head;
    });
    if (/^(import|export)\b/m.test(source)) throw new Error(`Unsupported module syntax in ${path}`);
    seen.set(path, 'done');
    order.push(`modules[${JSON.stringify(path)}] = (() => {\n${source.trim()}\nreturn { ${names.join(', ')} };\n})();`);
  };
  visit(entry);
  return `(() => {\n'use strict';\nconst modules = {};\n${order.join('\n\n')}\n})();`;
}

const inline = (code) => code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

export function build() {
  const license = read('vendor/THREE-LICENSE.txt').trim();
  return read('src/index.template.html')
    .replace('/*{{style}}*/', () => read('src/ui/style.css').trim())
    .replace('/*{{license}}*/', () => `/*! three.js 0.188.0\n${license}\n*/`)
    .replace('/*{{three}}*/', () => inline(read('vendor/three.min.js').trim()))
    .replace('/*{{score}}*/', () => inline(link('src/audio/worker.js')))
    .replace('/*{{app}}*/', () => inline(link('src/main.js')));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = build();
  const path = resolve(root, 'index.html');
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8') !== html) {
      console.error('index.html differs from its sources; run node tools/build.mjs');
      process.exit(1);
    }
    console.log(`index.html matches its sources (${html.length.toLocaleString()} characters)`);
  } else {
    writeFileSync(path, html);
    console.log(`Wrote ${relative(process.cwd(), path) || path} (${Buffer.byteLength(html).toLocaleString()} bytes)`);
  }
}
