const api = typeof browser !== "undefined" ? browser : chrome;

const DEFAULT_SETTINGS = {
  serverUrl: "http://localhost:8000",
  voiceUrl: "",
  readMode: "auto",
  maxChars: 20000,
};

function normalizeServerUrl(raw) {
  const input = (raw || "").trim();
  if (!input) {
    return "http://localhost:8000/tts";
  }
  const trimmed = input.endsWith("/") ? input.slice(0, -1) : input;
  if (trimmed.endsWith("/tts")) {
    return trimmed;
  }
  return `${trimmed}/tts`;
}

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

async function getSettings() {
  const stored = await storageGet(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

async function fetchTts(text) {
  const settings = await getSettings();
  const url = normalizeServerUrl(settings.serverUrl);
  const form = new FormData();
  form.append("text", text);
  if (settings.voiceUrl) {
    form.append("voice_url", settings.voiceUrl);
  }

  const response = await fetch(url, {
    method: "POST",
    body: form,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`TTS request failed: ${response.status} ${detail}`);
  }

  const buffer = await response.arrayBuffer();
  const mimeType = response.headers.get("content-type") || "audio/wav";
  return { buffer, mimeType };
}

api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== "tts") {
    return;
  }

  fetchTts(message.text)
    .then((result) => {
      sendResponse({ ok: true, buffer: result.buffer, mimeType: result.mimeType });
    })
    .catch((error) => {
      sendResponse({ ok: false, error: error.message || String(error) });
    });

  return true;
});

api.commands.onCommand.addListener((command) => {
  api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) {
      return;
    }
    api.tabs.sendMessage(tab.id, { action: command });
  });
});
