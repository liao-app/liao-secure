# The local link between Liao and Liao Secure

Liao Secure never talks to Liao's servers and never sees the user's Liao sign-in. It asks Liao, running on the same computer, for translations. Liao signs in, picks the languages and charges the user exactly as for its other platforms.

## Connection

- Liao creates a named pipe that only the current Windows user can open, and a random one-time key, then starts `LiaoSecure.exe` with the environment variable

  ```
  LIAO_SECURE_BRIDGE=<pipe name>;<key>
  ```

  The key is not put on the command line, where other programs could read it. Liao Secure reads the variable once at start and removes it from its environment.
- Without the variable Liao Secure is plain Signal: no translation UI at all.
- While the pipe is not reachable it retries every 5 seconds; translation UI stays hidden and Enter sends as usual.

## Messages

One JSON object per line, UTF-8. Requests carry an `id`; the reply carries the same `id`.

| Direction | `type` | Fields | Reply |
|---|---|---|---|
| Secure → Liao | `hello` | `key`, `bridgeVersion` (1), `signalVersion` | `{ id, ok: true, settings }` or `{ id, ok: false, error }` (then the pipe is closed) |
| Secure → Liao | `translate` | `text`, `direction` (`incoming` = from the other side, into my language; `outgoing` = what I am about to send, into the other side's language), `conversationKey` (SHA-256 of the Signal conversation id, no names or numbers), `conversationTitle` (display only, may be empty) | `{ id, ok: true, translated, sourceLanguage?, targetLanguage, check?, sameLanguage? }` or `{ id, ok: false, error }`. `check` (outgoing only): `{ text, hold }`, Liao's check before the text goes in the box; `hold` = the next Enter only answers the warning, the one after sends. `sameLanguage` (outgoing only, liao.16): the box is already in the other side's language (`translated` is the same text); Liao Secure sends it on this Enter and keeps no "what was typed" for it. Since lip16c this works for any language: besides Liao's strict local check, a translation that comes back nearly the same as the box (a polished echo, compared by words, or by pairs of letters for Thai/Japanese/Chinese) is `sameLanguage` too. `ownSource: false` (outgoing, lip16c): the box was not in my language either (a third language pasted in); it is translated as usual but not kept as "what was typed", so the sent message gets a line in my language. `providerNote` / `providerTip` (lip16c): "这条由 X 翻译" and its tooltip, only when another provider did this one (same as WhatsApp in Liao) |
| Secure → Liao | `setPeerLanguage` | `conversationKey`, `conversationTitle`, `language` (a code such as `en`, `pt-BR`) | `{ id, ok }` |
| Secure → Liao | `backTranslate` | `translated` (the text now in the box) | `{ id, ok: true, line }` (one line ready to show, such as "AI 回译：…") or `{ id, ok: false, error }` (back-translation off in Liao, or it failed) |
| Secure → Liao | `retranslate` (lip16c) | `text` (an incoming message), `messageKey` (SHA-256 of the Signal message id, cut to 32 hex) | `{ id, ok: true, translated, targetLanguage, providerNote?, providerTip? }` or `{ id, ok: false, error }` (`invalid`, `no_language`, `unavailable`). The ↻ under a message: Liao translates it again with the next provider in turn (charged like any translation); Liao Secure replaces its cached line |
| Secure → Liao | `explain` (lip16c) | `text` (1–2000 characters) | no reply. 解释 under a message: Liao's sidebar explains it |
| Secure → Liao | `translationFeedback` (lip16c) | `messageKey`, `kind` (`unspecified`, `wrong-language`, `wrong-meaning`, `untranslated`, `missing`), `attach`, and only when `attach` is true: `text`, `translated` | `{ id, ok: true, outcome }`, outcome `received`, `limited` or `duplicate`; anything else counts as not sent. 翻得不对 under a message, the same report WhatsApp in Liao sends |
| Secure → Liao | `seeImage` | `messageKey` (Signal message id), `inbound`, `data` (jpeg, base64, at most 4 MB) | none: the result comes back as `enhancements` |
| Secure → Liao | `transcribe` | `messageKey`, `mime` (`audio/wav`), `data` (base64, at most 8 MB), `seconds` | none: the result comes back as `enhancements` |
| Liao → Secure | `enhancements` | `data`: `{ images?: { [messageKey]: state }, voices?: { [messageKey]: state } }`, where `state` is `{ state: "pending" | "failed" | "done", error?, ... }`. Images: `gist, category, summary, payment, translation, unsure`; voices: `transcript, translation, summary, tone` | none |
| Secure → Liao | `unread` | `total` | none |
| Secure → Liao | `status` | `signedIn` (true = Signal shows its chat list, false = the QR code page) | none |
| Secure → Liao | `notify` | `chatKey` (same hash as `conversationKey`), `title` (chat name), `body` (start of the message, up to 500 characters), `isGroup` | none |
| Liao → Secure | `settings` | `settings` | none |
| Liao → Secure | `openChat` | `chatKey` (from an earlier `notify`) | none |
| Liao → Secure | `contactNote` | `chatKey` (a chat hash Liao already got from `readChat` / `chatChanged` / `listChats`), `text` (the customer note the user keeps for that chat in Liao, on this computer only; empty = none yet, at most 500 characters), `addLabel`, `tip`, `editLabel` (interface words in the user's Liao language). Liao Secure shows it next to the chat's name in the header while that chat is open; a faint `addLabel` when empty | none |
| Secure → Liao | `contactNoteEdited` | `chatKey`, `text` (the new note; empty = delete). The user clicked the note in the header, edited it and pressed Enter or clicked away. Liao stores it in the same place as the note on its "这个人" page | none |
| Liao → Secure | `contactNoteList` | `notes`: `[{ chatKey, text }]`, every chat of this account with a customer note (at most 2000, each at most 500 characters; empty = none, or Liao's "在聊天列表显示备注" switch is off). Liao Secure works out each list row's chat hash itself and shows the note's first line in place of the name in the chat list; the name Signal knows stays in the tooltip, the header and everywhere else (liao.16) | none |
| Secure → Liao | `chatChanged` | `chatKey` of the chat now open (sent when the open chat changes or gets a new message, at most every 400 ms) | none |
| Liao → Secure | `request` | `rid` (Liao's own id), `op`, and the op's arguments (below) | Secure sends back `{ type: "result", rid, payload }` within 5 seconds, or nothing |
| Secure → Liao | `result` | `rid`, `payload` | none |

`settings`: `{ myLanguage, autoTranslateIncoming, composerTranslate, translateOwnMessages, showTranslations, translationColor }`. `showTranslations` false hides the translations under messages (Liao's per-account switch); `translationColor` is `#RRGGBB` or empty (Signal's own text colour). `translateOwnMessages` is for testing in Note to Self only; Liao leaves it off.

`error` values: `quota` (balance empty), `unauthorized` (not signed in to Liao), `network`, `server`, `timeout`, `unavailable`, `invalid`, `no_language` (outgoing only: Liao does not know the other side's language yet).

Liao chooses the target language: for `incoming` the user's language; for `outgoing` the other side's language for that conversation. Liao learns it by itself: when an incoming message turns out to be in another language, Liao remembers that language for the conversation. The user can also pick it in the line above the message box (`setPeerLanguage`); a picked language always wins over a learned one. While Liao does not know it, the first Enter sends the text as typed (the same rule Liao uses on its other platforms) and the line above the box offers the picker.

## Requests from Liao

Liao's sidebar (reply suggestions, phrases, "this person") reads the open chat and fills the message box through `request`. Placing text only fills the box, and the user still presses Enter. The only requests that send are the broadcast ones below, which run when the user starts a broadcast in Liao.

| `op` | Arguments | `payload` |
|---|---|---|
| `readChat` | none | `{ ok, conversation (chat hash), selected, direct, title, messages: [{ ref, direction: "inbound" or "outbound", observedAt, sentAt?, text, translation? }] }` (`translation` = the translation Liao Secure showed under that message, so Liao can export it): the last 30 text messages of the open chat, up to 4000 characters each and 60000 in all. With no chat open, `messages` is empty and `conversation` is `""`. Also `isMe`, and `phonePrefix` (the first 3 digits of the other side's number, only in one-to-one chats where Signal knows the number; Liao uses it to guess the country and local time, the full number never leaves Liao Secure) |
| `readComposer` | none | `{ present, editable, text }` |
| `writeComposer` | `conversation` (chat hash), `text` | `{ placed: true }`, or `{ placed: false, reason: "not_open" }` if that chat is not the one open. The placed text counts as ready: the next Enter sends it as it is, without translating it again |
| `releaseComposer` | `conversation` | `{ released }`: the placed text is no longer "ready", so the next Enter translates first |

### Broadcast requests

Liao's broadcast panel sends one message to chats the user picked, only to chats this number already has (groups it is in, people it has talked to). These requests do what a user's own click does, through Signal's own code: every check Signal makes before sending (left group, blocked, safety number changed, expired build, too long) still applies, and a refused message is reported, never forced. Liao decides pacing and limits; Liao Secure does one thing per request and reports exactly what happened.

| `op` | Arguments | `payload` |
|---|---|---|
| `status` | none | `{ ok, signedIn, online, socket, idleMs }`: `online` needs both a network and an open Signal server connection; `idleMs` is how long ago the user last typed, clicked or scrolled in this window (-1 if not since start), so Liao can wait while the user is using it. Only the gap is sent, never a clock time |
| `listChats` | none | `{ ok, signedIn, online, chats: [{ key (chat hash), title, kind: "group", "person" or "self", isNumber, canPost, unread, archived, activeAt, mine, preview }] }` (`activeAt` in ms, `mine` = the last message is mine, `preview` = Signal's preview line; Liao uses these for its "Today" list and keeps them on this computer): Note to Self and every chat with activity, most recent first, at most 3000. Listing also makes those hashes usable in the requests below |
| `openChat` | `conversation` | `{ opened }` |
| `send` | `conversation`, `text`, `images?` (up to 3 `{ name, mime, data (base64) }`, JPEG/PNG/WebP/GIF, 15 MB each; the text is the caption under them) | `{ sent: true, messageId, state, total, sentCount, failedCount, pendingCount }`, or `{ sent: false, touched, reason }`. `touched: false` means nothing was added to the chat. Reasons: `not_signed_in`, `offline`, `not_found`, `unknown_chat`, `empty`, `left_group`, `blocked`, `admin_only`, `too_long`, `expired`, `cannot_post`, `safety_number_changed` (the user confirms that in Signal; it is never confirmed for them), `image_failed` |
| `sendStatus` | `messageId` | `{ state: "pending", "sent", "failed", "partly_sent" or "unknown", total, sentCount, failedCount, pendingCount }`, read from Signal's own per-recipient send state. "sent" means the Signal server accepted it for every recipient |
| `markRead` | `conversation` | `{ done, wasUnread }`; sends read receipts the way opening the chat does |
| `markAllRead` | none | `{ done, marked }` |
| `leaveGroup` | `conversation` | `{ done, already? }` |

Sleep and wake are done by Liao: it closes Liao Secure for that account and starts it again (hidden when the account is not on screen).

An unknown `op` answers `{ ok: false, reason: "unknown_op" }`.

## Notifications

While Liao is connected, Liao Secure does not show its own Windows notifications for messages: it sends `notify`, and Liao shows one notification the way it does for its other platforms (Liao's own "show message content" setting decides whether the text appears; phone numbers never do). Clicking it brings Liao forward on that account and sends `openChat`. When Liao is not connected, Signal's own notifications work as usual. Call notifications stay with Signal.

## Network

Liao passes the account's proxy as `HTTPS_PROXY` (Signal's own network only reads this variable; `http://` and `socks5://` work), plus `--proxy-server` for the browser engine. A proxy with a user name and password goes through Liao's local gateway on 127.0.0.1.

## Limits

- At most 4 translations in flight, 20 seconds each.
- A line from Liao Secure to Liao may be up to 12 MB once connected (a voice message to transcribe); before the key check, 64 KB.
- Pictures and voice messages are sent to Liao only when the user presses "看图" / "转文字" under that message, never on their own.
- Incoming messages are translated only once their bubble is on screen, never the whole history.
- Translations of incoming messages are cached in the account's data folder (`liao-translations.bin`), encrypted with the Windows user's key; reopening the chat does not translate or charge again.
- Nothing translated is ever sent automatically: the first Enter translates, only the second Enter sends. (Only when no language is known does the first Enter send, and then it sends exactly what was typed.)

## Testing without Liao

`liao/dev/fake-bridge.mjs` is a stand-in that answers every translation with `【译】` + the text and charges nothing:

```powershell
node liao\dev\fake-bridge.mjs --own          # prints the LIAO_SECURE_BRIDGE value
$env:LIAO_SECURE_BRIDGE = '<printed value>'
.\LiaoSecure.exe --liao-data-dir=C:\somewhere\account1
```

`--fail=quota` makes every translation fail, to check that nothing is sent.
