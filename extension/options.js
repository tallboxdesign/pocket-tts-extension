const api = typeof browser !== "undefined" ? browser : chrome;

const DEFAULT_SETTINGS = {
  serverUrl: "http://localhost:8000",
  voiceMode: "preset",
  voicePreset: "alba",
  voiceUrl: "",
  readMode: "auto",
  maxChars: 20000,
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

async function loadSettings() {
  const settings = await storageGet(DEFAULT_SETTINGS);
  const local = await storageLocalGet({ voiceWav: null });
  document.getElementById("server-url").value = settings.serverUrl || "";
  document.getElementById("voice-mode").value = settings.voiceMode || "preset";
  document.getElementById("voice-preset").value = settings.voicePreset || "alba";
  document.getElementById("voice-url").value = settings.voiceUrl || "";
  document.getElementById("read-mode").value = settings.readMode || "auto";
  document.getElementById("max-chars").value = settings.maxChars || 0;
  updateVoiceModeUi(settings.voiceMode || "preset");
  const voiceWavInput = document.getElementById("voice-wav");
  if (local.voiceWav && voiceWavInput) {
    voiceWavInput.dataset.filename = local.voiceWav.name || "voice.wav";
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read WAV file."));
    reader.readAsDataURL(file);
  });
}

async function saveSettings() {
  const serverUrl = document.getElementById("server-url").value.trim();
  const voiceMode = document.getElementById("voice-mode").value;
  const voicePreset = document.getElementById("voice-preset").value;
  const voiceUrl = document.getElementById("voice-url").value.trim();
  const readMode = document.getElementById("read-mode").value;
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
    readMode,
    maxChars,
  });
  if (voiceWav) {
    await storageLocalSet({ voiceWav });
  }
  setStatus("Saved settings.");
}

async function resetDefaults() {
  await storageSet(DEFAULT_SETTINGS);
  await storageLocalSet({ voiceWav: null });
  await loadSettings();
  setStatus("Defaults restored.");
}

function init() {
  loadSettings();
  document.getElementById("voice-mode").addEventListener("change", (event) => {
    updateVoiceModeUi(event.target.value);
  });
  document.getElementById("save").addEventListener("click", () => {
    saveSettings().catch((error) => setStatus(error.message, true));
  });
  document.getElementById("reset").addEventListener("click", () => {
    resetDefaults().catch((error) => setStatus(error.message, true));
  });
}

document.addEventListener("DOMContentLoaded", init);
