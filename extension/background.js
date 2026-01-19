const api = typeof browser !== "undefined" ? browser : chrome;
const MENU_IDS = {
  readSelection: "pocket-tts-read-selection",
  readPage: "pocket-tts-read-page",
  stop: "pocket-tts-stop-reading",
};

const DEFAULT_SETTINGS = {
  serverUrl: "http://localhost:8000",
  voiceMode: "preset",
  voicePreset: "alba",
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

function storageLocalGet(keys) {
  try {
    const maybePromise = api.storage.local.get(keys);
    if (maybePromise && typeof maybePromise.then === "function") {
      return maybePromise;
    }
  } catch (err) {
    // Fall through to callback-based API.
  }
  return new Promise((resolve) => api.storage.local.get(keys, resolve));
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function getSettings() {
  const stored = await storageGet(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

async function getVoiceWav() {
  const stored = await storageLocalGet({ voiceWav: null });
  return stored.voiceWav || null;
}

function dataUrlToBlob(dataUrl) {
  const [meta, base64] = dataUrl.split(",", 2);
  const mimeMatch = /data:(.*?);base64/.exec(meta || "");
  const mimeType = mimeMatch ? mimeMatch[1] : "audio/wav";
  const binary = atob(base64 || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function fetchTts(text) {
  const settings = await getSettings();
  const url = normalizeServerUrl(settings.serverUrl);
  const form = new FormData();
  form.append("text", text);

  const voiceMode = settings.voiceMode || "preset";
  if (voiceMode === "wav") {
    const voiceWav = await getVoiceWav();
    if (voiceWav && voiceWav.dataUrl) {
      const blob = dataUrlToBlob(voiceWav.dataUrl);
      form.append("voice_wav", blob, voiceWav.name || "voice.wav");
    }
  } else if (voiceMode === "url") {
    if (settings.voiceUrl) {
      form.append("voice_url", settings.voiceUrl);
    }
  } else {
    if (settings.voicePreset) {
      form.append("voice_url", settings.voicePreset);
    } else if (settings.voiceUrl) {
      form.append("voice_url", settings.voiceUrl);
    }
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
  if (buffer.byteLength < 44) {
    throw new Error(`TTS response too small (${buffer.byteLength} bytes).`);
  }
  const header = new Uint8Array(buffer.slice(0, 4));
  const riff = String.fromCharCode(...header);
  if (riff !== "RIFF") {
    const preview = new TextDecoder().decode(buffer.slice(0, 200));
    throw new Error(`TTS response is not WAV. content-type=${mimeType} preview=${preview}`);
  }
  const audioBase64 = arrayBufferToBase64(buffer);
  return { audioBase64, mimeType, byteLength: buffer.byteLength };
}

api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== "tts") {
    return;
  }

  fetchTts(message.text)
    .then((result) => {
      sendResponse({
        ok: true,
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        byteLength: result.byteLength,
      });
    })
    .catch((error) => {
      sendResponse({ ok: false, error: error.message || String(error) });
    });

  return true;
});

function sendToTab(tabId, payload) {
  api.tabs.sendMessage(tabId, payload, () => {
    if (api.runtime.lastError) {
      // Ignore tabs without a content script (e.g., chrome://, about:).
    }
  });
}

function createContextMenus() {
  if (!api.contextMenus || !api.contextMenus.create) {
    return;
  }
  api.contextMenus.removeAll(() => {
    api.contextMenus.create({
      id: MENU_IDS.readSelection,
      title: "Pocket TTS: Read selection",
      contexts: ["selection"],
    });
    api.contextMenus.create({
      id: MENU_IDS.readPage,
      title: "Pocket TTS: Read page",
      contexts: ["page"],
    });
    api.contextMenus.create({
      id: MENU_IDS.stop,
      title: "Pocket TTS: Stop",
      contexts: ["all"],
    });
  });
}

if (api.runtime && api.runtime.onInstalled) {
  api.runtime.onInstalled.addListener(createContextMenus);
}
createContextMenus();

if (api.contextMenus && api.contextMenus.onClicked) {
  api.contextMenus.onClicked.addListener((info, tab) => {
    if (!tab || !tab.id) {
      return;
    }
    let action = null;
    if (info.menuItemId === MENU_IDS.readSelection) {
      action = "read-selection";
    } else if (info.menuItemId === MENU_IDS.readPage) {
      action = "read-page";
    } else if (info.menuItemId === MENU_IDS.stop) {
      action = "stop-reading";
    }
    if (!action) {
      return;
    }
    sendToTab(tab.id, { action });
  });
}

api.commands.onCommand.addListener((command) => {
  api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) {
      return;
    }
    sendToTab(tab.id, { action: command });
  });
});
