const api = typeof browser !== "undefined" ? browser : chrome;

const DEFAULT_SETTINGS = {
  serverUrl: "http://localhost:8000",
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

function setStatus(message, isError) {
  const status = document.getElementById("status");
  status.textContent = message;
  status.classList.toggle("error", Boolean(isError));
}

async function loadSettings() {
  const settings = await storageGet(DEFAULT_SETTINGS);
  document.getElementById("server-url").value = settings.serverUrl || "";
  document.getElementById("voice-url").value = settings.voiceUrl || "";
  document.getElementById("read-mode").value = settings.readMode || "auto";
  document.getElementById("max-chars").value = settings.maxChars || 0;
}

async function saveSettings() {
  const serverUrl = document.getElementById("server-url").value.trim();
  const voiceUrl = document.getElementById("voice-url").value.trim();
  const readMode = document.getElementById("read-mode").value;
  const maxChars = Number(document.getElementById("max-chars").value) || 0;

  await storageSet({ serverUrl, voiceUrl, readMode, maxChars });
  setStatus("Saved settings.");
}

async function resetDefaults() {
  await storageSet(DEFAULT_SETTINGS);
  await loadSettings();
  setStatus("Defaults restored.");
}

function init() {
  loadSettings();
  document.getElementById("save").addEventListener("click", () => {
    saveSettings().catch((error) => setStatus(error.message, true));
  });
  document.getElementById("reset").addEventListener("click", () => {
    resetDefaults().catch((error) => setStatus(error.message, true));
  });
}

document.addEventListener("DOMContentLoaded", init);
