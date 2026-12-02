/**
 * Builds:
 *   dist/table-filter-sort.mjs           ES module (for bundlers / <script type="module">)
 *   dist/table-filter-sort.min.mjs       same, minified
 *   dist/table-filter-sort.js            classic script, auto-initialises TableFilterSortVars
 *   dist/table-filter-sort.min.js        same, minified  <- use this in Silverstripe
 *   dist/table-filter-sort(.theme)(.min).css
 *
 *   node scripts/build.mjs [--watch]
 */
import * as esbuild from 'esbuild';
import { readFile } from 'node:fs/promises';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const banner = `/*! ${pkg.name} v${pkg.version} | ${pkg.license} | no dependencies */`;
const target = ['es2020', 'chrome90', 'firefox90', 'safari15', 'edge90'];
const watch = process.argv.includes('--watch');

const builds = [
    { entryPoints: ['src/index.js'], format: 'esm', outfile: 'dist/table-filter-sort.mjs', minify: false },
    { entryPoints: ['src/index.js'], format: 'esm', outfile: 'dist/table-filter-sort.min.mjs', minify: true },
    { entryPoints: ['src/auto.js'], format: 'iife', outfile: 'dist/table-filter-sort.js', minify: false },
    { entryPoints: ['src/auto.js'], format: 'iife', outfile: 'dist/table-filter-sort.min.js', minify: true },
    { entryPoints: ['css/table-filter-sort.css'], outfile: 'dist/table-filter-sort.css', minify: false },
    { entryPoints: ['css/table-filter-sort.css'], outfile: 'dist/table-filter-sort.min.css', minify: true },
    { entryPoints: ['css/table-filter-sort.theme.css'], outfile: 'dist/table-filter-sort.theme.css', minify: false },
    { entryPoints: ['css/table-filter-sort.theme.css'], outfile: 'dist/table-filter-sort.theme.min.css', minify: true },
].map((options) => ({
    bundle: true,
    sourcemap: options.minify ? 'linked' : false,
    target,
    banner: { js: banner, css: banner },
    logLevel: 'info',
    legalComments: 'none',
    ...options,
}));

if (watch) {
    const contexts = await Promise.all(builds.map((b) => esbuild.context(b)));
    await Promise.all(contexts.map((c) => c.watch()));
    console.log('watching for changes...');
} else {
    await Promise.all(builds.map((b) => esbuild.build(b)));
}
