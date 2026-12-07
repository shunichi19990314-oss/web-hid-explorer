// Web HID Explorer — UI logic. Pure helpers live in hid.js.
import {
  formatHex,
  parseHex,
  summarizeCollection,
  deviceLabel,
  makeLogEntry,
  logToCsv,
} from "./hid.js";

const $ = (id) => document.getElementById(id);
const supported = typeof navigator !== "undefined" && "hid" in navigator;

const state = {
  device: null, // real HIDDevice
  simulator: null, // { timer, reportId }
  log: [],
  maxLog: 500,
  paused: false,
};

function setStatus(msg, ok = true) {
  const el = $("status");
  el.textContent = msg;
  el.className = ok ? "status ok" : "status bad";
}

function renderSupport() {
  if (!supported) {
    setStatus("WebHID is not supported in this browser. Use Chrome / Edge 89+ on desktop. Simulator mode still works below.", false);
    $("connectBtn").disabled = true;
    $("grantedBtn").disabled = true;
  } else {
    setStatus("WebHID supported. Connect a device to start.");
  }
}

function addLog(entry) {
  if (state.paused) return;
  state.log.push(entry);
  if (state.log.length > state.maxLog) state.log.splice(0, state.log.length - state.maxLog);
  const tbody = $("logBody");
  const tr = document.createElement("tr");
  const time = new Date(entry.time).toLocaleTimeString();
  tr.innerHTML = `<td>${time}</td><td></td><td>${entry.reportId}</td><td>${entry.length}</td><td class="hex"></td>`;
  tr.children[1].textContent = entry.device;
  tr.children[4].textContent = entry.hex;
  tbody.prepend(tr);
  while (tbody.rows.length > state.maxLog) tbody.deleteRow(-1);
  $("logCount").textContent = `${state.log.length} entries`;
}

function renderCollections(device) {
  const box = $("collections");
  box.innerHTML = "";
  const collections = device.collections ?? [];
  if (collections.length === 0) {
    box.textContent = "This device reports no collections.";
    return;
  }
  collections.forEach((c, i) => {
    const s = summarizeCollection(c, i);
    const div = document.createElement("div");
    div.className = "collection";
    const reportList = (label, list) =>
      list.length
        ? `<li>${label}: ${list.map((r) => `#${r.reportId} (${r.totalBits} bits, ${r.itemCount} items)`).join(", ")}</li>`
        : `<li>${label}: none</li>`;
    div.innerHTML = `<h3>Collection ${i} — ${""}</h3><ul>${reportList("Input", s.inputReports)}${reportList("Output", s.outputReports)}${reportList("Feature", s.featureReports)}</ul>`;
    div.querySelector("h3").textContent = `Collection ${i} — ${s.usagePageName} / ${s.usageName}`;
    box.appendChild(div);
  });
}

function renderDevice(device) {
  $("deviceName").textContent = deviceLabel(device);
  $("deviceMeta").textContent =
    `opened: ${device.opened ? "yes" : "no"} · collections: ${(device.collections ?? []).length}`;
  renderCollections(device);
  $("sendBox").hidden = false;
  $("disconnectBtn").disabled = false;
}

async function connectDevice() {
  if (!supported) return;
  try {
    const devices = await navigator.hid.requestDevice({ filters: [] });
    if (devices.length === 0) {
      setStatus("No device selected.");
      return;
    }
    await attachDevice(devices[0]);
  } catch (err) {
    setStatus(`Connect failed: ${err.message}`, false);
  }
}

async function attachDevice(device) {
  try {
    await device.open();
  } catch (err) {
    setStatus(`Could not open device: ${err.message}`, false);
    return;
  }
  state.device = device;
  device.addEventListener("inputreport", (e) => {
    addLog(makeLogEntry({
      deviceName: device.productName || "HID device",
      reportId: e.reportId,
      data: new Uint8Array(e.data.buffer),
    }));
  });
  renderDevice(device);
  setStatus(`Connected: ${deviceLabel(device)}`);
}

async function disconnectDevice() {
  if (state.device) {
    try { await state.device.close(); } catch { /* already closed */ }
    state.device = null;
  }
  $("deviceName").textContent = "No device connected";
  $("deviceMeta").textContent = "";
  $("collections").innerHTML = "";
  $("sendBox").hidden = true;
  $("disconnectBtn").disabled = true;
  setStatus("Disconnected.");
}

async function listGranted() {
  if (!supported) return;
  const devices = await navigator.hid.getDevices();
  if (devices.length === 0) {
    setStatus("No previously granted devices. Use Connect to grant access first.");
    return;
  }
  await attachDevice(devices[0]);
}

async function sendReport(kind) {
  const device = state.device;
  if (!device) { setStatus("Connect a device first.", false); return; }
  const reportId = parseInt($("reportId").value, 10) || 0;
  let bytes;
  try {
    bytes = parseHex($("reportData").value);
  } catch (err) {
    setStatus(`Invalid hex data: ${err.message}`, false);
    return;
  }
  try {
    if (kind === "output") await device.sendReport(reportId, bytes);
    else await device.sendFeatureReport(reportId, bytes);
    setStatus(`Sent ${kind} report #${reportId}: ${formatHex(bytes)}`);
  } catch (err) {
    setStatus(`Send failed: ${err.message}`, false);
  }
}

async function receiveFeature() {
  const device = state.device;
  if (!device) { setStatus("Connect a device first.", false); return; }
  const reportId = parseInt($("reportId").value, 10) || 0;
  try {
    const data = await device.receiveFeatureReport(reportId);
    addLog(makeLogEntry({
      deviceName: `${device.productName || "HID device"} (feature)`,
      reportId,
      data: new Uint8Array(data.buffer),
    }));
    setStatus(`Feature report #${reportId} received.`);
  } catch (err) {
    setStatus(`Feature read failed: ${err.message}`, false);
  }
}

// --- Simulator: a virtual gamepad that emits synthetic input reports ---
function startSimulator() {
  if (state.simulator) return;
  let counter = 0;
  const timer = setInterval(() => {
    counter = (counter + 1) % 256;
    const x = Math.round(127 + 120 * Math.sin(counter / 8));
    const y = Math.round(127 + 120 * Math.cos(counter / 11));
    const buttons = counter % 4 === 0 ? 0x01 : counter % 4 === 1 ? 0x02 : 0x00;
    addLog(makeLogEntry({
      deviceName: "Simulator — Virtual Gamepad",
      reportId: 1,
      data: new Uint8Array([buttons, x, y, counter]),
    }));
  }, 200);
  state.simulator = { timer };
  $("simBtn").textContent = "Stop simulator";
  $("simStatus").textContent = "Simulator running — synthetic gamepad reports every 200 ms (buttons, X, Y, counter).";
  setStatus("Simulator started. No hardware needed.");
}

function stopSimulator() {
  if (!state.simulator) return;
  clearInterval(state.simulator.timer);
  state.simulator = null;
  $("simBtn").textContent = "Start simulator";
  $("simStatus").textContent = "";
  setStatus("Simulator stopped.");
}

function exportLog(format) {
  if (state.log.length === 0) { setStatus("Log is empty — nothing to export.", false); return; }
  const blob = format === "csv"
    ? new Blob([logToCsv(state.log)], { type: "text/csv" })
    : new Blob([JSON.stringify(state.log, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `hid-log.${format}`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function init() {
  renderSupport();
  $("connectBtn").addEventListener("click", connectDevice);
  $("grantedBtn").addEventListener("click", listGranted);
  $("disconnectBtn").addEventListener("click", disconnectDevice);
  $("sendOutputBtn").addEventListener("click", () => sendReport("output"));
  $("sendFeatureBtn").addEventListener("click", () => sendReport("feature"));
  $("recvFeatureBtn").addEventListener("click", receiveFeature);
  $("simBtn").addEventListener("click", () => (state.simulator ? stopSimulator() : startSimulator()));
  $("pauseBtn").addEventListener("click", () => {
    state.paused = !state.paused;
    $("pauseBtn").textContent = state.paused ? "Resume log" : "Pause log";
  });
  $("clearBtn").addEventListener("click", () => {
    state.log = [];
    $("logBody").innerHTML = "";
    $("logCount").textContent = "0 entries";
  });
  $("exportJsonBtn").addEventListener("click", () => exportLog("json"));
  $("exportCsvBtn").addEventListener("click", () => exportLog("csv"));
  if (supported) {
    navigator.hid.addEventListener("connect", (e) => setStatus(`Device connected: ${deviceLabel(e.device)}`));
    navigator.hid.addEventListener("disconnect", (e) => {
      setStatus(`Device disconnected: ${deviceLabel(e.device)}`, false);
      if (state.device === e.device) disconnectDevice();
    });
  }
}

document.addEventListener("DOMContentLoaded", init);
