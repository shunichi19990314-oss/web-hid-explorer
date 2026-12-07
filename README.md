# Web HID Explorer

Browser-based HID device explorer & report debugger. Inspect HID collections, stream live input reports, and send output / feature reports — no drivers, no install, nothing leaves your browser.

**Live demo:** https://shunichi19990314-oss.github.io/web-hid-explorer/

## Why this exists

Debugging a HID device (custom macro pad, flight stick, foot pedal, stream-deck-style button grid, game controller the Gamepad API cannot map) usually means installing a native tool: `hidapitester`, SimpleHIDWrite, or an OS-specific app. Online HID viewers only show VID/PID and descriptors. This tool is the missing piece: a **report-level debugger** that runs in the browser — watch the raw bytes your device actually sends, and talk back to it.

## Features

- **Connect any HID device** via the WebHID picker (Chrome / Edge 89+ on desktop)
- **Collections inspector** — usage pages, usages, and input / output / feature reports with bit sizes
- **Live input report log** — timestamp, report ID, length, hex dump; pause, clear, cap at 500 entries
- **Send output & feature reports** — hex input with validation, plus feature-report receive
- **Simulator** — a virtual gamepad emits synthetic reports every 200 ms, so you can try everything with no hardware
- **Export** the log as JSON or CSV
- **100% client-side** — device access requires your explicit consent; no data is sent anywhere

## Usage

1. Open the [live demo](https://shunichi19990314-oss.github.io/web-hid-explorer/) in Chrome or Edge (desktop).
2. Click **Connect device…** and pick your HID device in the browser picker.
3. Watch input reports stream into the log. Use **Send report** to write output / feature reports back (hex, e.g. `01 02 03`).
4. No device handy? Click **Start simulator** to see synthetic gamepad reports.

> Firefox and Safari do not implement WebHID. On Linux, the browser may need permission to access the `hidraw` device — see [WebHID on Linux](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API).

## Development

Zero dependencies, zero build step — plain HTML/CSS/ES modules.

```sh
# run the tests (Node.js 18+)
npm test

# serve locally (any static server works)
npx serve .
# or: python3 -m http.server
```

Tests live in `tests/` and use the built-in `node:test` runner. They cover the pure helpers in `hid.js` (hex parsing/formatting, collection summaries, CSV export).

## Project structure

| File | What it is |
| --- | --- |
| `index.html` | The whole UI |
| `app.js` | WebHID wiring, simulator, log & export |
| `hid.js` | Pure, tested helpers (hex, usage pages, collections, CSV) |
| `styles.css` | Dark/light theme |
| `tests/hid.test.js` | Unit tests for `hid.js` |

## License

MIT — see [LICENSE](LICENSE).
