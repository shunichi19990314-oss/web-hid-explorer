// Pure, testable helpers for Web HID report handling.
// No browser APIs here — app.js owns all navigator.hid interaction.

/** Format bytes as space-separated upper-case hex, e.g. "01 0A FF". */
export function formatHex(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  return [...bytes].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
}

/**
 * Parse a hex string like "01 0a ff", "01-0A-FF" or "010AFF" into a Uint8Array.
 * Throws on odd length or non-hex characters.
 */
export function parseHex(input) {
  const cleaned = String(input).replace(/[\s,\-:;]+/g, "");
  if (cleaned.length === 0) return new Uint8Array(0);
  if (cleaned.length % 2 !== 0) throw new Error("Hex string must have an even number of digits");
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) throw new Error("Hex string contains non-hex characters");
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Known HID usage pages (subset of the HID Usage Tables). */
export const USAGE_PAGES = {
  0x01: "Generic Desktop",
  0x02: "Simulation Controls",
  0x03: "VR Controls",
  0x04: "Sport Controls",
  0x05: "Game Controls",
  0x06: "Generic Device Controls",
  0x07: "Keyboard / Keypad",
  0x08: "LED",
  0x09: "Button",
  0x0a: "Ordinal",
  0x0b: "Telephony",
  0x0c: "Consumer",
  0x0d: "Digitizer",
  0x0e: "Haptics",
  0x0f: "Physical Interface Device",
  0x10: "Unicode",
  0x14: "Alphanumeric Display",
  0x40: "Medical Instruments",
  0x80: "Monitor",
  0x81: "Monitor Enumerated Values",
  0x82: "VESA Virtual Controls",
  0x83: "VESA Command",
  0x84: "Power Device",
  0x85: "Battery System",
  0x8c: "Barcode Scanner",
  0x90: "Camera Control",
  0x91: "Arcade",
  0xf1d0: "FIDO Alliance",
};

export function usagePageName(page) {
  return USAGE_PAGES[page] ?? `Vendor-defined (0x${page.toString(16).toUpperCase()})`;
}

/** Generic Desktop usages worth naming in the log. */
export const GENERIC_DESKTOP_USAGES = {
  0x01: "Pointer",
  0x02: "Mouse",
  0x04: "Joystick",
  0x05: "Gamepad",
  0x06: "Keyboard",
  0x07: "Keypad",
  0x08: "Multi-axis Controller",
  0x30: "X",
  0x31: "Y",
  0x32: "Z",
  0x33: "Rx",
  0x34: "Ry",
  0x35: "Rz",
  0x36: "Slider",
  0x37: "Dial",
  0x38: "Wheel",
  0x39: "Hat switch",
  0x3a: "Counted Buffer",
  0x3b: "Byte Count",
  0x3c: "Motion Wakeup",
  0x40: "Vx",
  0x41: "Vy",
  0x42: "Vz",
  0x43: "Vbrx",
  0x44: "Vbry",
  0x45: "Vbrz",
  0x46: "Vno",
  0x47: "Feature Notification",
  0x48: "Resolution Multiplier",
  0x80: "System Control",
  0x81: "System Power Down",
  0x82: "System Sleep",
  0x83: "System Wake Up",
  0x84: "System Context Menu",
  0x85: "System Main Menu",
  0x86: "System App Menu",
  0x87: "System Menu Help",
  0x88: "System Menu Exit",
  0x89: "System Menu Select",
  0x8a: "System Menu Right",
  0x8b: "System Menu Left",
  0x8c: "System Menu Up",
  0x8d: "System Menu Down",
  0x90: "D-pad Up",
  0x91: "D-pad Down",
  0x92: "D-pad Right",
  0x93: "D-pad Left",
};

/**
 * Summarize one HIDCollection (from device.collections) into plain data.
 * collections entries carry usagePage, usage, inputReports, outputReports,
 * featureReports — each report has reportId and items [{isArray, isConstant,
 * isAbsolute, usageMinimum, usageMaximum, reportSize, reportCount, ...}].
 */
export function summarizeCollection(collection, index = 0) {
  const reports = (list) =>
    (list ?? []).map((r) => ({
      reportId: r.reportId,
      itemCount: r.items?.length ?? 0,
      totalBits: (r.items ?? []).reduce(
        (sum, it) => sum + (it.reportSize ?? 0) * (it.reportCount ?? 0),
        0,
      ),
    }));
  return {
    index,
    usagePage: collection.usagePage,
    usagePageName: usagePageName(collection.usagePage),
    usage: collection.usage,
    usageName:
      collection.usagePage === 0x01
        ? GENERIC_DESKTOP_USAGES[collection.usage] ?? `Usage 0x${collection.usage.toString(16).toUpperCase()}`
        : `Usage 0x${collection.usage.toString(16).toUpperCase()}`,
    inputReports: reports(collection.inputReports),
    outputReports: reports(collection.outputReports),
    featureReports: reports(collection.featureReports),
  };
}

/** One-line label for a device, e.g. "My Keyboard (0x046D:0xC31C)". */
export function deviceLabel(device) {
  const vid = `0x${device.vendorId.toString(16).toUpperCase().padStart(4, "0")}`;
  const pid = `0x${device.productId.toString(16).toUpperCase().padStart(4, "0")}`;
  return `${device.productName || "Unknown HID device"} (${vid}:${pid})`;
}

/**
 * Build one log entry for a received input report.
 * Returns a plain object the UI can render and export.
 */
export function makeLogEntry({ deviceName, reportId, data, receivedAt = new Date() }) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  return {
    time: receivedAt.toISOString(),
    device: deviceName,
    reportId,
    length: bytes.length,
    hex: formatHex(bytes),
  };
}

/** Serialize log entries to CSV (RFC 4180-ish, quoted fields). */
export function logToCsv(entries) {
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const header = "time,device,report_id,length,hex";
  const lines = entries.map((e) => [e.time, e.device, e.reportId, e.length, e.hex].map(esc).join(","));
  return [header, ...lines].join("\r\n") + "\r\n";
}
