const api = typeof browser !== "undefined" ? browser : chrome;

const DEFAULT_SETTINGS = {
  serverUrl: "http://localhost:8000",
  voiceUrl: "",
  readMode: "auto",
  maxChars: 20000,
};

let currentAudio = null;
let currentUrl = null;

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
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
}

function playAudio(buffer, mimeType) {
  stopAudio();
  const blob = new Blob([buffer], { type: mimeType || "audio/wav" });
  currentUrl = URL.createObjectURL(blob);
  currentAudio = new Audio(currentUrl);
  currentAudio.onended = () => {
    stopAudio();
  };
  currentAudio.onerror = () => {
    stopAudio();
  };
  currentAudio.play().catch((error) => {
    console.warn("Pocket TTS: Audio playback failed", error);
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

  playAudio(response.buffer, response.mimeType);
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
