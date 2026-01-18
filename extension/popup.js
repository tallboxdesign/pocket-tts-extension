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
  if (!status) {
    return;
  }
  status.textContent = message;
  status.classList.toggle("error", Boolean(isError));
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
  const modeSelect = document.getElementById("mode");
  if (modeSelect) {
    modeSelect.value = settings.readMode || "auto";
    modeSelect.addEventListener("change", async (event) => {
      await storageSet({ readMode: event.target.value });
      setStatus("Saved read mode.");
    });
  }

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
}

document.addEventListener("DOMContentLoaded", init);
