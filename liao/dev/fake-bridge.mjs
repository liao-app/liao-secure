// Copyright 2026 Liao Team
// SPDX-License-Identifier: AGPL-3.0-only
//
// A stand-in for Liao's local interface, for testing Liao Secure without Liao.
// It answers every translation with "【译】" + the text, charges nothing and
// logs only sizes, never message text.
//
//   node fake-bridge.mjs [--own] [--fail=quota] [--delay=400]
//
// Prints the value for LIAO_SECURE_BRIDGE on the first line; start
// LiaoSecure.exe with that environment variable.
//   --own        also translate our own messages (Note to Self has no
//                incoming ones)
//   --fail=X     answer every translation with error X (quota, network, ...)

import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';

const args = process.argv.slice(2);
const own = args.includes('--own');
const fail = args.find(a => a.startsWith('--fail='))?.slice(7);
const delay = Number(args.find(a => a.startsWith('--delay='))?.slice(8) ?? 400);

const name = `liao-secure-dev-${randomBytes(6).toString('hex')}`;
const key = randomBytes(24).toString('base64url');
const settings = {
  myLanguage: 'zh-CN',
  autoTranslateIncoming: true,
  composerTranslate: true,
  translateOwnMessages: own,
};

let translations = 0;
let unread;

const server = createServer(socket => {
  let buffer = '';
  let authed = false;
  socket.setEncoding('utf8');
  const reply = m => socket.write(`${JSON.stringify(m)}\n`);
  socket.on('data', chunk => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i);
      buffer = buffer.slice(i + 1);
      let m;
      try {
        m = JSON.parse(line);
      } catch {
        continue;
      }
      if (m.type === 'hello') {
        authed = m.key === key;
        console.log(`hello signal=${m.signalVersion} bridge=${m.bridgeVersion} ok=${authed}`);
        reply(authed ? { id: m.id, ok: true, settings } : { id: m.id, ok: false, error: 'unauthorized' });
        if (!authed) socket.end();
        continue;
      }
      if (!authed) {
        socket.end();
        return;
      }
      if (m.type === 'translate') {
        translations += 1;
        console.log(`translate #${translations} ${m.direction} chars=${String(m.text).length} conv=${String(m.conversationKey).slice(0, 8)}`);
        setTimeout(() => {
          reply(
            fail
              ? { id: m.id, ok: false, error: fail }
              : { id: m.id, ok: true, translated: `【译】${m.text}`, sourceLanguage: 'auto' }
          );
        }, delay);
      } else if (m.type === 'setPeerLanguage') {
        console.log(`peer language ${m.language} conv=${String(m.conversationKey).slice(0, 8)}`);
        reply({ id: m.id, ok: true });
      } else if (m.type === 'status') {
        console.log(`signed in: ${m.signedIn}`);
      } else if (m.type === 'notify') {
        console.log(`notify: chat ${String(m.chatKey).slice(0, 8)}…, title ${String(m.title ?? '').length} chars, body ${String(m.body ?? '').length} chars`);
      } else if (m.type === 'unread') {
        if (m.total !== unread) {
          unread = m.total;
          console.log(`unread ${unread}`);
        }
      }
    }
  });
  socket.on('error', () => undefined);
});

server.listen(`\\\\.\\pipe\\${name}`, () => {
  console.log(`${name};${key}`);
});
