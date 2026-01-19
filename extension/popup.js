const api = typeof browser !== "undefined" ? browser : chrome;

const DEFAULT_SETTINGS = {
  serverUrl: "http://localhost:8000",
  voiceMode: "preset",
  voicePreset: "alba",
  voiceUrl: "",
  readMode: "auto",
  maxChars: 20000,
  showWidget: true,
};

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

function storageSet(values) {
  try {
    const maybePromise = api.storage.sync.set(values);
    if (maybePromise && typeof maybePromise.then === "function") {
      return maybePromise;
    }
  } catch (err) {
    // Fall through to callback-based API.
  }
  return new Promise((resolve) => api.storage.sync.set(values, resolve));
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

function storageLocalSet(values) {
  try {
    const maybePromise = api.storage.local.set(values);
    if (maybePromise && typeof maybePromise.then === "function") {
      return maybePromise;
    }
  } catch (err) {
    // Fall through to callback-based API.
  }
  return new Promise((resolve) => api.storage.local.set(values, resolve));
}

function setStatus(message, isError) {
  const status = document.getElementById("status");
  if (!status) {
    return;
  }
  status.textContent = message;
  status.classList.toggle("error", Boolean(isError));
}

function updateVoiceModeUi(mode) {
  const preset = document.getElementById("voice-preset");
  const url = document.getElementById("voice-url");
  const wav = document.getElementById("voice-wav");
  if (!preset || !url || !wav) {
    return;
  }
  preset.disabled = mode !== "preset";
  url.disabled = mode !== "url";
  wav.disabled = mode !== "wav";
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read WAV file."));
    reader.readAsDataURL(file);
  });
}

function normalizeServerRoot(raw) {
  const input = (raw || "").trim();
  if (!input) {
    return "http://localhost:8000";
  }
  const trimmed = input.endsWith("/") ? input.slice(0, -1) : input;
  if (trimmed.endsWith("/tts")) {
    return trimmed.slice(0, -4);
  }
  return trimmed;
}

async function checkServerStatus(serverUrl) {
  const statusEl = document.getElementById("server-status");
  if (!statusEl) {
    return;
  }
  const root = normalizeServerRoot(serverUrl);
  try {
    const response = await fetch(`${root}/health`, { cache: "no-store" });
    if (response.ok) {
      statusEl.textContent = "Server online.";
      statusEl.classList.remove("error");
      return;
    }
    statusEl.textContent = `Server error (${response.status}).`;
    statusEl.classList.add("error");
  } catch (error) {
    statusEl.textContent = "Server offline.";
    statusEl.classList.add("error");
  }
}

async function saveSettings() {
  const serverUrl = document.getElementById("server-url").value.trim();
  const voiceMode = document.getElementById("voice-mode").value;
  const voicePreset = document.getElementById("voice-preset").value;
  const voiceUrl = document.getElementById("voice-url").value.trim();
  const maxChars = Number(document.getElementById("max-chars").value) || 0;
  const voiceWavInput = document.getElementById("voice-wav");
  let voiceWav = null;

  if (voiceWavInput && voiceWavInput.files && voiceWavInput.files[0]) {
    const file = voiceWavInput.files[0];
    if (file.size > 3 * 1024 * 1024) {
      setStatus("Voice WAV is too large. Keep it under 3MB.", true);
      return;
    }
    const dataUrl = await fileToDataUrl(file);
    voiceWav = { name: file.name, dataUrl };
  }

  await storageSet({
    serverUrl,
    voiceMode,
    voicePreset,
    voiceUrl,
    maxChars,
  });
  if (voiceWav) {
    await storageLocalSet({ voiceWav });
  }
  setStatus("Saved settings.");
  checkServerStatus(serverUrl);
}

function sendToActiveTab(action) {
  api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) {
      setStatus("No active tab found.", true);
      return;
    }
    api.tabs.sendMessage(tab.id, { action }, () => {
      if (api.runtime.lastError) {
        setStatus("Unable to reach this tab.", true);
        return;
      }
      setStatus("Sent to page.");
    });
  });
}

async function init() {
  const settings = await storageGet(DEFAULT_SETTINGS);
  const local = await storageLocalGet({ voiceWav: null });
  const modeSelect = document.getElementById("mode");
  if (modeSelect) {
    modeSelect.value = settings.readMode || "auto";
    modeSelect.addEventListener("change", async (event) => {
      await storageSet({ readMode: event.target.value });
      setStatus("Saved read mode.");
    });
  }

  const showWidgetToggle = document.getElementById("show-widget");
  if (showWidgetToggle) {
    showWidgetToggle.checked = settings.showWidget !== false;
    showWidgetToggle.addEventListener("change", async (event) => {
      await storageSet({ showWidget: event.target.checked });
      setStatus(event.target.checked ? "Widget enabled." : "Widget hidden.");
    });
  }

  document.getElementById("server-url").value = settings.serverUrl || "";
  document.getElementById("voice-mode").value = settings.voiceMode || "preset";
  document.getElementById("voice-preset").value = settings.voicePreset || "alba";
  document.getElementById("voice-url").value = settings.voiceUrl || "";
  document.getElementById("max-chars").value = settings.maxChars || 0;
  updateVoiceModeUi(settings.voiceMode || "preset");
  if (local.voiceWav && local.voiceWav.name) {
    document.getElementById("voice-wav").dataset.filename = local.voiceWav.name;
  }
  checkServerStatus(settings.serverUrl);

  document.getElementById("read-selection").addEventListener("click", () => {
    sendToActiveTab("read-selection");
  });

  document.getElementById("read-page").addEventListener("click", () => {
    sendToActiveTab("read-page");
  });

  document.getElementById("stop-reading").addEventListener("click", () => {
    sendToActiveTab("stop-reading");
  });

  document.getElementById("open-options").addEventListener("click", () => {
    if (api.runtime.openOptionsPage) {
      api.runtime.openOptionsPage();
      return;
    }
    window.open("options.html");
  });

  document.getElementById("voice-mode").addEventListener("change", (event) => {
    updateVoiceModeUi(event.target.value);
  });

  document.getElementById("save-settings").addEventListener("click", () => {
    saveSettings().catch((error) => setStatus(error.message, true));
  });
}

document.addEventListener("DOMContentLoaded", init);
