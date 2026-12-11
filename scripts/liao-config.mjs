// Copyright 2026 Liao Team
// SPDX-License-Identifier: AGPL-3.0-only
//
// Liao Secure: the edits to JSON files of Signal Desktop (package.json,
// config/production.json, _locales). They are done by script instead of a
// patch so that a new upstream version (new version line, new strings) never
// makes the patch fail.
//
// Not touched on purpose: "version" (the Signal servers see it in the user
// agent; it must stay the same as the official app), server URLs, keys.
//
// Usage: node liao-config.mjs <signal-desktop-source-folder>

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src || !existsSync(join(src, 'package.json'))) {
  console.error('usage: node liao-config.mjs <signal-desktop-source-folder>');
  process.exit(2);
}

const NAME_EN = 'Liao Secure';
const NAME_ZH = 'Liao 安全聊';

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}
function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

// 1. package.json: names, app id, no signing, no update feed, no url schemes
const pkgFile = join(src, 'package.json');
const pkg = readJson(pkgFile);
const upstreamVersion = pkg.version;
pkg.name = 'liao-secure';
pkg.productName = NAME_EN;
pkg.description = `${NAME_ZH} (${NAME_EN}) - unofficial build of Signal Desktop`;
// Program file details (CompanyName, copyright): the code is Signal's, the
// build is ours; never present the program as made by Signal.
pkg.author = { name: 'Liao Team', email: 'liao-dev@users.noreply.github.com' };
pkg.build.copyright = `Copyright © ${new Date().getFullYear()} Signal Messenger, LLC and Liao Team. Unofficial build, AGPL-3.0-only.`;
pkg.build.appId = 'app.helloliao.secure';
pkg.build.win.executableName = 'LiaoSecure';
pkg.build.win.artifactName = 'liao-secure-win-${arch}-${version}.${ext}';
delete pkg.build.win.signtoolOptions;
pkg.build.win.publish = null;
pkg.build.mac.publish = null;
pkg.build.linux.publish = null;
delete pkg.build.protocols;
pkg.build.nsis.deleteAppDataOnUninstall = false;
if (pkg.version !== upstreamVersion) {
  throw new Error('version must stay the same as upstream');
}
writeJson(pkgFile, pkg);

// 2. production config: no auto update from updates.signal.org
const prodFile = join(src, 'config', 'production.json');
const prod = readJson(prodFile);
prod.updatesEnabled = false;
writeJson(prodFile, prod);

// 3. Program name in every language (window menu, tray tooltip, About)
const localesDir = join(src, '_locales');
let changed = 0;
for (const locale of readdirSync(localesDir)) {
  const file = join(localesDir, locale, 'messages.json');
  if (!existsSync(file)) {
    continue;
  }
  const messages = readJson(file);
  const zh = /^(zh|yue)/i.test(locale);
  const name = zh ? NAME_ZH : NAME_EN;
  const set = (key, text) => {
    if (messages[key]) {
      messages[key].messageformat = text;
      changed += 1;
    }
  };
  set('icu:signalDesktop', name);
  set('icu:aboutSignalDesktop', zh ? `关于 ${NAME_ZH}` : `About ${NAME_EN}`);
  writeJson(file, messages);
}

console.log(
  `liao-config: package ${pkg.productName} ${pkg.version}, updates off, ${changed} strings renamed`
);
