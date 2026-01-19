# Pocket TTS Reader Extension

A cross-browser WebExtension that reads selected text or full pages using a local Pocket TTS server.

## Prerequisites

- Python 3.10+ with Pocket TTS installed.
- Local server running:
  ```bash
  uvx pocket-tts serve
  # or
  pocket-tts serve
  ```
  The server should be available at `http://localhost:8000`.
  You can also run `scripts/start-server.sh` (or double-click `scripts/start-server.command` on macOS).
  When idle, the server is mostly inactive; stop it any time with `Ctrl+C` in the terminal.

## Load the extension

### Chromium (Chrome, Edge, Brave)

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click **Load unpacked** and select the `extension/` folder.

### Firefox

Firefox uses a Manifest V2 file. To keep both Chromium and Firefox builds, make a copy of the folder and swap the manifest:

```bash
cp -R extension extension-firefox
cp extension-firefox/manifest.firefox.json extension-firefox/manifest.json
```

Then load it:

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Select `extension-firefox/manifest.json`.

## Usage

- Use the toolbar popup buttons: **Read Selection**, **Read Page**, **Stop**.
- Right-click on a selection or page and choose **Pocket TTS: Read selection/page**.
- A floating widget appears on pages with **Play** and **Stop**.
- Default shortcuts:
  - `Alt+Shift+S` reads the selection.
  - `Alt+Shift+P` reads the page.
  - `Alt+Shift+X` stops playback.
- Configure server URL, voice options, read mode, and max length in the popup or **Options**.

## Notes

- The extension contacts the local Pocket TTS server at `http://localhost:8000/tts`.
- If you run the server on a different host, update **Server URL** and ensure the host is allowed in the extension manifest.
- Some internal pages (like `chrome://` or `about:`) cannot be accessed by extensions.
