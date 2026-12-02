/** Print raw / gzip / brotli sizes of the built files. */
import { readFile, readdir } from 'node:fs/promises';
import { gzipSync, brotliCompressSync } from 'node:zlib';

const dir = new URL('../dist/', import.meta.url);
const files = (await readdir(dir)).filter((f) => /\.(m?js|css)$/.test(f)).sort();
const kb = (n) => `${(n / 1024).toFixed(1)} kB`.padStart(9);

console.log(`${'file'.padEnd(36)}      raw     gzip   brotli`);
for (const file of files) {
    const buf = await readFile(new URL(file, dir));
    console.log(`${file.padEnd(36)}${kb(buf.length)}${kb(gzipSync(buf, { level: 9 }).length)}${kb(brotliCompressSync(buf).length)}`);
}
