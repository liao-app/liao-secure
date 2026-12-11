# Liao 安全聊 (Liao Secure)

**Liao 安全聊 is an unofficial build of [Signal Desktop](https://github.com/signalapp/Signal-Desktop). It is not made, endorsed or supported by Signal Messenger, LLC.**

Liao 安全聊 基于 Signal 开源代码修改，不是 Signal 官方软件，和 Signal Messenger, LLC 没有关系。

It ships together with [Liao](https://helloliao.com), a desktop chat translator, so that people who talk across languages can use their Signal account inside Liao. You log in exactly like the official desktop app: open it, then scan the QR code with Signal on your phone (Settings → Linked devices).

## What is changed, and what is not

This repository holds only the changes, as patches and scripts on top of an official Signal Desktop release tag (see `UPSTREAM_VERSION`). Everything else is the upstream code, unchanged.

Changed:

- Program name, program file (`LiaoSecure.exe`, publisher "Liao Team"), window title, About page and icons (program, tray, splash, the logo on the QR-code screen and in the middle of the QR code). The About page says it is unofficial and links here. The phone-side wording ("open Signal on your phone") stays, because that is the app you scan with.
- The data folder can be chosen per account at launch: `LiaoSecure.exe --liao-data-dir=<folder>` (or the `LIAO_SECURE_DATA_DIR` environment variable). Several accounts can run at once, each with its own folder.
- The automatic updater is off (`updatesEnabled: false`). Liao delivers new versions instead.
- It does not register itself for `sgnl://` and `signalcaptcha://` links, so it never takes them over from the official app.
- Own Windows app id (`app.helloliao.secure`) and no code signing with Signal's certificate.

Not changed, on purpose:

- What the Signal servers see: the version number, the user agent (`Signal-Desktop/<version> Windows …`), request headers, server addresses, keys, the protocol and the encryption are exactly those of the official release of the same version.
- The message database and its encryption.

Translation, through Liao running on the same computer (see [docs/liao-bridge.md](docs/liao-bridge.md)):

- A translation line under the text of messages from the other side, only for bubbles that are on screen, cached and encrypted in the account's data folder.
- In the message box, the first Enter replaces the text with its translation and shows the original above the box; the second Enter sends; Esc restores the original. If the translation fails, the text stays and nothing is sent.
- The unread count is reported to Liao.
- Without Liao (no `LIAO_SECURE_BRIDGE`, or Liao not running) it behaves exactly like Signal Desktop. Nothing is ever sent automatically.

## Files

| Path | What |
|---|---|
| `UPSTREAM_VERSION` | The Signal Desktop release tag these patches apply to |
| `patches/*.patch` | Source changes (`git apply`) |
| `scripts/liao-config.mjs` | Edits to JSON files: names, app id, updater off, program name in every language |
| `scripts/liao-icons.mjs` | Renders `liao/brand/*.svg` into the Windows icon, tray icons and splash logo |
| `scripts/apply-and-build.ps1` | Fetch the release → apply patches → build → copy the program folder out |
| `liao/brand/` | Liao Secure icon sources |
| `liao/dev/fake-bridge.mjs` | Stand-in for Liao's local interface, for testing without Liao |
| `docs/liao-bridge.md` | The local link between Liao and Liao Secure |

## Build (Windows)

Requirements: Git, Node.js of the version in upstream `.nvmrc` (8.38.0 needs 24.22.3), Visual Studio C++ build tools, Python 3.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\apply-and-build.ps1 -NodeDir C:\path\to\node-v24.22.3-win-x64
```

Options: `-Version v8.38.0` (default: `UPSTREAM_VERSION`), `-SourceDir`, `-OutDir`, `-NodeDir`. By default it uses `..\sigsrc` for the source and writes the program folder to `..\sigout\<version>\`. Keep paths short.

Run it: `LiaoSecure.exe --liao-data-dir=C:\somewhere\account1`

## Keeping up with Signal

Signal Desktop builds stop working about 90 days after their release date. New upstream releases are followed at least every 60 days: change `UPSTREAM_VERSION`, run the script, fix any patch that no longer applies.

## License

AGPL-3.0-only, the same as Signal Desktop. See `LICENSE`. Signal is a trademark of Signal Messenger, LLC; this project uses the name only to say what it is based on.
