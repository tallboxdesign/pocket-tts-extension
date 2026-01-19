const api = typeof browser !== "undefined" ? browser : chrome;

const DEFAULT_SETTINGS = {
  serverUrl: "http://localhost:8000",
  voiceMode: "preset",
  voicePreset: "alba",
  voiceUrl: "",
  readMode: "auto",
  maxChars: 20000,
  playbackRate: 1,
  showWidget: true,
  widgetPosition: null,
};

let currentAudio = null;
let currentUrl = null;
let audioContext = null;
let currentSource = null;
let currentPlaybackRate = 1;

const WIDGET_ID = "pocket-tts-widget";
const WIDGET_STYLE_ID = "pocket-tts-widget-style";

function storageGet(keys) {
  try {
    const maybePromise = api.storage.sync.get(keys);
    if (maybePromise && typeof maybePromise.then === "function") {
      return maybePromise;
    }
  } catch (err) {
    // Fall through to callback-based API.
  }
  return new Promise((resolve) => api.storage.sync.get(keys, resolve));
}

function runtimeSendMessage(message) {
  return new Promise((resolve) => {
    api.runtime.sendMessage(message, (response) => {
      if (api.runtime.lastError) {
        resolve({ ok: false, error: api.runtime.lastError.message });
        return;
      }
      resolve(response);
    });
  });
}

async function getSettings() {
  const stored = await storageGet(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

function cleanText(text) {
  return text.replace(/\s+/g, " ").trim();
}

function getSelectionText() {
  const selection = window.getSelection();
  if (!selection) {
    return "";
  }
  return cleanText(selection.toString());
}

function getPageText() {
  const main =
    document.querySelector("article") ||
    document.querySelector("main") ||
    document.querySelector("[role='main']");

  const text = main ? main.innerText : document.body ? document.body.innerText : "";
  return cleanText(text || "");
}

function stopAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (currentSource) {
    try {
      currentSource.stop();
    } catch (err) {
      // Ignore double-stop errors.
    }
    currentSource.disconnect();
    currentSource = null;
  }
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
}

async function playWithAudioContext(buffer, playbackRate) {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      throw new Error("Web Audio API not available.");
    }
    audioContext = new AudioContextClass();
  }
  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }
  const audioBuffer = await audioContext.decodeAudioData(buffer.slice(0));
  currentSource = audioContext.createBufferSource();
  currentSource.buffer = audioBuffer;
  currentSource.playbackRate.value = playbackRate;
  currentSource.connect(audioContext.destination);
  currentSource.onended = () => {
    stopAudio();
  };
  currentSource.start();
}

function playAudio(buffer, mimeType, playbackRate) {
  if (!(buffer instanceof ArrayBuffer)) {
    console.warn("Pocket TTS: Invalid audio buffer", buffer);
    return;
  }
  if (buffer.byteLength < 44) {
    console.warn("Pocket TTS: Audio buffer too small", buffer.byteLength);
    return;
  }
  stopAudio();
  const blob = new Blob([buffer], { type: mimeType || "audio/wav" });
  currentUrl = URL.createObjectURL(blob);
  currentAudio = new Audio(currentUrl);
  currentAudio.playbackRate = playbackRate;
  currentAudio.onended = () => {
    stopAudio();
  };
  currentAudio.onerror = () => {
    stopAudio();
  };
  currentAudio.play().catch((error) => {
    console.warn("Pocket TTS: Audio playback failed", error && error.name, error && error.message);
    playWithAudioContext(buffer, playbackRate).catch((fallbackError) => {
      console.warn(
        "Pocket TTS: WebAudio playback failed",
        fallbackError && fallbackError.name,
        fallbackError && fallbackError.message
      );
    });
  });
}

async function startReading(modeOverride) {
  const settings = await getSettings();
  const mode = modeOverride || settings.readMode || "auto";

  let text = "";
  if (mode === "selection") {
    text = getSelectionText();
  } else if (mode === "page") {
    text = getPageText();
  } else {
    text = getSelectionText() || getPageText();
  }

  if (!text) {
    console.warn("Pocket TTS: No text found to read.");
    return;
  }

  const maxChars = Number(settings.maxChars) || 0;
  if (maxChars > 0 && text.length > maxChars) {
    text = text.slice(0, maxChars);
  }

  const response = await runtimeSendMessage({ type: "tts", text });
  if (!response || !response.ok) {
    console.warn("Pocket TTS: TTS request failed", response && response.error);
    return;
  }

  let audioBuffer = null;
  if (typeof response.audioBase64 === "string") {
    const binary = atob(response.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    audioBuffer = bytes.buffer;
  } else if (response.buffer instanceof ArrayBuffer) {
    audioBuffer = response.buffer;
  }

  if (!audioBuffer) {
    console.warn("Pocket TTS: Invalid response buffer", response);
    return;
  }

  console.info("Pocket TTS: Received audio", {
    bytes: response.byteLength || audioBuffer.byteLength,
    mimeType: response.mimeType,
  });

  currentPlaybackRate = Number(settings.playbackRate) || 1;
  playAudio(audioBuffer, response.mimeType, currentPlaybackRate);
}

function ensureWidgetStyles() {
  if (document.getElementById(WIDGET_STYLE_ID)) {
    return;
  }
  const style = document.createElement("style");
  style.id = WIDGET_STYLE_ID;
  style.textContent = `
    #${WIDGET_ID} {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      min-width: 140px;
      background: rgba(255, 255, 255, 0.95);
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.18);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
    }
    #${WIDGET_ID}.dragging {
      cursor: grabbing;
      user-select: none;
    }
    #${WIDGET_ID} .ptts-header {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #475569;
      cursor: grab;
    }
    #${WIDGET_ID} .ptts-actions {
      display: grid;
      gap: 6px;
    }
    #${WIDGET_ID} .ptts-speed {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: #475569;
    }
    #${WIDGET_ID} .ptts-speed select {
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 4px 6px;
      font-size: 11px;
      background: #fff;
      color: #0f172a;
    }
    #${WIDGET_ID} button {
      border: none;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
      cursor: pointer;
    }
    #${WIDGET_ID} button.ptts-play {
      background: #2563eb;
      color: #fff;
    }
    #${WIDGET_ID} button.ptts-stop {
      background: #dbeafe;
      color: #1d4ed8;
    }
  `;
  document.documentElement.appendChild(style);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function positionWidget(widget, position) {
  if (!position || typeof position.x !== "number" || typeof position.y !== "number") {
    widget.style.right = "18px";
    widget.style.bottom = "18px";
    widget.style.left = "";
    widget.style.top = "";
    return;
  }
  widget.style.left = `${position.x}px`;
  widget.style.top = `${position.y}px`;
  widget.style.right = "auto";
  widget.style.bottom = "auto";
}

async function saveWidgetPosition(x, y) {
  await new Promise((resolve) => api.storage.sync.set({ widgetPosition: { x, y } }, resolve));
}

async function initWidget() {
  const settings = await getSettings();
  if (!settings.showWidget) {
    return;
  }
  if (!document.body || document.getElementById(WIDGET_ID)) {
    return;
  }
  ensureWidgetStyles();
  const widget = document.createElement("div");
  widget.id = WIDGET_ID;
  widget.innerHTML = `
    <div class="ptts-header" title="Drag to move">Pocket TTS</div>
    <div class="ptts-actions">
      <button class="ptts-play" type="button">Play</button>
      <button class="ptts-stop" type="button">Stop</button>
    </div>
    <label class="ptts-speed">
      <span>Speed</span>
      <select>
        <option value="0.75">0.75x</option>
        <option value="1">1.0x</option>
        <option value="1.25">1.25x</option>
        <option value="1.5">1.5x</option>
        <option value="2">2.0x</option>
      </select>
    </label>
  `;
  document.body.appendChild(widget);

  currentPlaybackRate = Number(settings.playbackRate) || 1;
  positionWidget(widget, settings.widgetPosition);

  const playButton = widget.querySelector(".ptts-play");
  const stopButton = widget.querySelector(".ptts-stop");
  const speedSelect = widget.querySelector(".ptts-speed select");
  if (speedSelect) {
    speedSelect.value = String(currentPlaybackRate);
    speedSelect.addEventListener("change", async (event) => {
      const value = Number(event.target.value) || 1;
      currentPlaybackRate = value;
      if (currentAudio) {
        currentAudio.playbackRate = value;
      }
      if (currentSource) {
        currentSource.playbackRate.value = value;
      }
      await new Promise((resolve) =>
        api.storage.sync.set({ playbackRate: value }, resolve)
      );
    });
  }
  playButton.addEventListener("click", () => {
    const selected = getSelectionText();
    if (selected) {
      startReading("selection");
      return;
    }
    startReading("page");
  });
  stopButton.addEventListener("click", () => stopAudio());

  const header = widget.querySelector(".ptts-header");
  let isDragging = false;
  let offsetX = 0;
  let offsetY = 0;

  const onPointerMove = (event) => {
    if (!isDragging) {
      return;
    }
    const rect = widget.getBoundingClientRect();
    const newX = clamp(event.clientX - offsetX, 8, window.innerWidth - rect.width - 8);
    const newY = clamp(event.clientY - offsetY, 8, window.innerHeight - rect.height - 8);
    widget.style.left = `${newX}px`;
    widget.style.top = `${newY}px`;
    widget.style.right = "auto";
    widget.style.bottom = "auto";
  };

  const onPointerUp = async () => {
    if (!isDragging) {
      return;
    }
    isDragging = false;
    widget.classList.remove("dragging");
    const rect = widget.getBoundingClientRect();
    await saveWidgetPosition(Math.round(rect.left), Math.round(rect.top));
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  };

  header.addEventListener("pointerdown", (event) => {
    isDragging = true;
    widget.classList.add("dragging");
    const rect = widget.getBoundingClientRect();
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  });
}

function removeWidget() {
  const widget = document.getElementById(WIDGET_ID);
  if (widget) {
    widget.remove();
  }
}

function handleWidgetVisibility(showWidget) {
  if (showWidget) {
    initWidget();
  } else {
    removeWidget();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initWidget);
} else {
  initWidget();
}

if (api.storage && api.storage.onChanged) {
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.showWidget) {
      return;
    }
    handleWidgetVisibility(Boolean(changes.showWidget.newValue));
  });
}

api.runtime.onMessage.addListener((message) => {
  if (!message || !message.action) {
    return;
  }

  if (message.action === "read-selection") {
    startReading("selection");
    return;
  }

  if (message.action === "read-page") {
    startReading("page");
    return;
  }

  if (message.action === "stop-reading") {
    stopAudio();
  }
});
