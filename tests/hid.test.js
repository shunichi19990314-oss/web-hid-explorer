import {
  formatHex,
  parseHex,
  summarizeCollection,
  deviceLabel,
  makeLogEntry,
  logToCsv,
} from "../hid.js";
import { strict as assert } from "node:assert";
import { test } from "node:test";

test("formatHex renders bytes as spaced upper-case hex", () => {
  assert.equal(formatHex(new Uint8Array([0x01, 0x0a, 0xff])), "01 0A FF");
  assert.equal(formatHex(new Uint8Array([])), "");
  assert.equal(formatHex([0, 255]), "00 FF");
});

test("parseHex accepts spaced, dashed and compact hex", () => {
  assert.deepEqual([...parseHex("01 0a ff")], [1, 10, 255]);
  assert.deepEqual([...parseHex("01-0A-FF")], [1, 10, 255]);
  assert.deepEqual([...parseHex("010AFF")], [1, 10, 255]);
  assert.deepEqual([...parseHex("")], []);
  assert.deepEqual([...parseHex("  ")], []);
});

test("parseHex rejects odd length and non-hex input", () => {
  assert.throws(() => parseHex("012"), /even number/);
  assert.throws(() => parseHex("01 GG"), /non-hex/);
  assert.throws(() => parseHex("zz"), /non-hex/);
});

test("parseHex and formatHex round-trip", () => {
  const original = new Uint8Array([0x00, 0x7f, 0x80, 0xab, 0xcd, 0xef]);
  assert.deepEqual(parseHex(formatHex(original)), original);
});

test("summarizeCollection reports usage names and report bit sizes", () => {
  const summary = summarizeCollection(
    {
      usagePage: 0x01,
      usage: 0x05,
      inputReports: [{ reportId: 1, items: [{ reportSize: 8, reportCount: 4 }] }],
      outputReports: [{ reportId: 2, items: [{ reportSize: 1, reportCount: 8 }] }],
      featureReports: [],
    },
    0,
  );
  assert.equal(summary.usagePageName, "Generic Desktop");
  assert.equal(summary.usageName, "Gamepad");
  assert.equal(summary.inputReports[0].totalBits, 32);
  assert.equal(summary.outputReports[0].totalBits, 8);
  assert.deepEqual(summary.featureReports, []);
});

test("summarizeCollection handles a vendor-defined usage page", () => {
  const summary = summarizeCollection({ usagePage: 0xff00, usage: 0x01 });
  assert.match(summary.usagePageName, /Vendor-defined/);
});

test("deviceLabel formats VID:PID in hex", () => {
  assert.equal(
    deviceLabel({ vendorId: 0x046d, productId: 0xc31c, productName: "Keyboard" }),
    "Keyboard (0x046D:0xC31C)",
  );
  assert.equal(deviceLabel({ vendorId: 0x1, productId: 0x2 }), "Unknown HID device (0x0001:0x0002)");
});

test("makeLogEntry captures report id, length and hex", () => {
  const entry = makeLogEntry({
    deviceName: "Pad",
    reportId: 3,
    data: new Uint8Array([0x10, 0x20]),
    receivedAt: new Date("2026-12-08T00:00:00.000Z"),
  });
  assert.equal(entry.time, "2026-12-08T00:00:00.000Z");
  assert.equal(entry.reportId, 3);
  assert.equal(entry.length, 2);
  assert.equal(entry.hex, "10 20");
});

test("logToCsv quotes fields and ends with CRLF", () => {
  const csv = logToCsv([
    { time: "2026-12-08T00:00:00.000Z", device: 'Pad "Pro"', reportId: 1, length: 1, hex: "FF" },
  ]);
  assert.equal(
    csv,
    'time,device,report_id,length,hex\r\n"2026-12-08T00:00:00.000Z","Pad ""Pro""","1","1","FF"\r\n',
  );
});
