import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['src/client.js'], outfile: 'dist/client.js',
  bundle: true, platform: 'browser', format: 'iife', target: 'es2022',
  charset: 'utf8', legalComments: 'none', loader: { '.css': 'text' },
});
