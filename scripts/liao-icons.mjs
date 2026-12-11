// Copyright 2026 Liao Team
// SPDX-License-Identifier: AGPL-3.0-only
//
// Liao Secure: replace the Signal icons with the Liao Secure mark.
// Renders liao/brand/liao-secure.svg with @napi-rs/canvas (already a
// dependency of Signal Desktop, so run this after `pnpm install`).
//
// Writes, inside the Signal Desktop source folder:
//   build/icons/png/<n>x<n>.png       window icon, Linux icons
//   build/icons/win/icon.ico          program file and window icon on Windows
//   images/tray-icons/base/*.png      tray icon (alert badges are generated
//                                     from these by `pnpm build:tray-icons`)
//   images/signal-logo.svg            one-color logo on the splash screen
//   images/liao-secure.svg            color mark on the first (QR code) screen
//
// Usage: node liao-icons.mjs <signal-desktop-source-folder>

import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const src = process.argv[2];
if (!src || !existsSync(join(src, 'package.json'))) {
  console.error('usage: node liao-icons.mjs <signal-desktop-source-folder>');
  process.exit(2);
}

const brandDir = join(import.meta.dirname, '..', 'liao', 'brand');
const markSvg = readFileSync(join(brandDir, 'liao-secure.svg'), 'utf8');

const require = createRequire(join(src, 'package.json'));
const { createCanvas, loadImage } = require('@napi-rs/canvas');

async function renderPng(size) {
  const svg = markSvg.replace(
    /width="\d+" height="\d+"/,
    `width="${size}" height="${size}"`
  );
  const image = await loadImage(Buffer.from(svg));
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, size, size);
  return canvas.encode('png');
}

// ICO with PNG-compressed entries (supported since Windows Vista)
function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  entries.forEach(({ size, png }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([header, dir, ...entries.map(e => e.png)]);
}

const pngSizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
const rendered = new Map();
for (const size of pngSizes) {
  const png = await renderPng(size);
  rendered.set(size, png);
  writeFileSync(join(src, 'build', 'icons', 'png', `${size}x${size}.png`), png);
}

const icoSizes = [16, 24, 32, 48, 64, 128, 256];
writeFileSync(
  join(src, 'build', 'icons', 'win', 'icon.ico'),
  buildIco(icoSizes.map(size => ({ size, png: rendered.get(size) })))
);

for (const size of [16, 32, 48, 256]) {
  writeFileSync(
    join(
      src,
      'images',
      'tray-icons',
      'base',
      `signal-tray-icon-${size}x${size}-base.png`
    ),
    rendered.get(size)
  );
}

copyFileSync(
  join(brandDir, 'liao-secure-glyph.svg'),
  join(src, 'images', 'signal-logo.svg')
);

// Full-color mark for the first screen (patched InstallScreenSignalLogo)
copyFileSync(
  join(brandDir, 'liao-secure.svg'),
  join(src, 'images', 'liao-secure.svg')
);

console.log('liao-icons: png, ico, tray, splash and first-screen logo replaced');
