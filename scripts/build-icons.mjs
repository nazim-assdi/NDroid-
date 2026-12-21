import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {IconIco} from '@shockpkg/icon-encoder';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const buildDir = path.join(root, 'build');
const svg = await readFile(path.join(publicDir, 'ndroid-icon.svg'));

await mkdir(buildDir, {recursive: true});

// Generate the browser, PWA, and Electron window icon from one transparent SVG source.
const png = await sharp(svg, {density: 192})
  .resize(512, 512, {fit: 'contain', background: {r: 0, g: 0, b: 0, alpha: 0}})
  .png({compressionLevel: 9, adaptiveFiltering: true})
  .toBuffer();
await writeFile(path.join(publicDir, 'ndroid-icon.png'), png);

const ico = new IconIco();
for (const size of [256, 128, 64, 48, 32, 16]) {
  const frame = await sharp(svg, {density: 192})
    .resize(size, size, {fit: 'contain', background: {r: 0, g: 0, b: 0, alpha: 0}})
    .png({compressionLevel: 9})
    .toBuffer();
  await ico.addFromPng(frame);
}
await writeFile(path.join(buildDir, 'icon.ico'), ico.encode());

console.log('Generated transparent N-Droid PNG and multi-size Windows ICO icons.');
