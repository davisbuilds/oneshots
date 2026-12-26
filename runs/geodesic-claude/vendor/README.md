# Vendored three.js

`three.min.js` is three.js 0.188.0 (MIT, see `THREE-LICENSE.txt`), tree-shaken
to the exports listed in `three-entry.js`, minified, and wrapped as a classic
script that defines `THREE`. three.js stopped publishing a minified build, and
the full modules would not fit in one self-contained page under the
collection's 2 MiB file cap.

To regenerate it in an empty directory:

```bash
npm install three@0.188.0 esbuild@0.28.1
```

```bash
NODE_PATH=node_modules npx esbuild path/to/three-entry.js --bundle --minify --format=iife --global-name=THREE --target=es2022 --legal-comments=inline --outfile=three.min.js
```
