# `diganta-gcs-main` — CanSat 2027 (PocketQube) Compliance Audit

**Reference:** `CanSat2027_Comms_GroundStation_Checklist.md` (*CanSat Competition Guide 2027, Rev 1*)  
**Target Audited:** `diganta-gcs-main/` (Python / PyQt5 Ground Control Station)

## Executive Summary

**Overall Verdict: FAIL — `diganta-gcs-main` does NOT fulfill the CanSat 2027 (PocketQube) competition requirements.**

`diganta-gcs-main` was built for a different competition format (single-node, 1 Hz TEKNOFEST / Model Satellite protocol with `SATELLITE_STATUS`, 4-bit IAS `ERROR_CODE`, `EPDM`, and `DLDLDL`). As a result, it lacks dual-node Container + PocketQube support, drops ~75% of packets at 4 Hz, uses incompatible telemetry schemas and CSV export formatting, lacks required plots and commands, and does not implement the competition's Simulation Mode.

---

## 1. Core Architecture & Telemetry Rates (Section 0, CTR15–16, PQ23)

| Requirement | Status | Why / Why Not |
|---|---|---|
| **Dual-Node Support** (`<TEAM>C` Container + `<TEAM>P` PocketQube) | **FAIL** | `serial_engine/models.py` defines only a single `Packet` class and `serial_engine/engine.py` parses a single schema. There is no separation, routing, storage, or dual display for Container vs. PocketQube. |
| **4 Hz Telemetry Ingestion** (Container 4 Hz → 1 Hz; PQ 4 Hz) | **FAIL** | `gui/controllers/telemetry_controller.py` polls on a `1000 ms` (1 Hz) `QTimer`, and `SerialEngine.get_packet()` drains `_receive_q` keeping only the newest packet before calling `logger.add(packet)`. At 4 Hz, ~75% of packets are silently dropped from both the UI and the database/CSV log. |

---

## 2. Radio / Link Requirements (X1–X6)

| Req | Requirement | Status | Why / Why Not |
|---|---|---|---|
| **X1** | ESP-NOW protocol used for all radios | **N/A (HW/FW)** | Lives on the ESP32 transceiver firmware, not the PC app. However, `diganta-gcs-main` has no ESP-NOW config/verification UI, and `serial_engine/simulator.py` emulates an XBee-style `SD:0x7E` frame. |
| **X2** | Assigned team channel set before launch site | **N/A (HW/FW)** | Firmware configuration; not tracked or verified in the GCS UI. |
| **X3** | Container and PocketQube use GS MAC as peer MAC | **N/A (HW/FW)** | Firmware configuration; no MAC management or inspection UI in the GCS. |
| **X4** | Receive **only** your team's telemetry (filter by MAC/ID) | **FAIL** | `SerialEngine.parse()` in `serial_engine/engine.py` accepts any 17- or 18-field CSV line without filtering by `TEAM_ID`, `<TEAM>C`/`<TEAM>P`, or source MAC. |
| **X5** | Command **only** your PocketQube and Container | **FAIL** | `gui/widgets/command_panel.py` and `SerialEngine.send_cmd()` transmit raw unaddressed strings (e.g., `"EPDM"`, `"CALIBRATE"`) with no team ID or target node addressing. |
| **X6** | No broadcast address used by any radio | **N/A (HW/FW)** | Firmware configuration; no unicast verification or warning in the GCS. |

---

## 3. Ground Station — General Requirements (GS1–GS18)

| Req | Requirement | Status | Why / Why Not |
|---|---|---|---|
| **GS14** | Team develops its own ground station | **PASS** | Custom-developed Python / PyQt5 application. |
| **GS1** | One or more displays showing Container + PocketQube telemetry | **FAIL** | Only displays a single satellite's telemetry (`telemetry_panel.py`, `analytics_grid.py`). |
| **GS6** | Sends commands to **both** Container and PocketQube | **FAIL** | No node selector or target addressing for Container vs. PocketQube. |
| **GS17** | Can activate **all** mechanisms on command | **FAIL** | Only provides `EPDM`, `MEC ON`, and `MEC OFF` in `command_panel.py`. Missing individual controls for Container deployment/release, PQ solar panels 1 & 2, boom deployment, video recorder on, and camera rotation. |
| **GS11** | Counts received packets separately from transmitted `PACKET_COUNT` | **PARTIAL** | `header_bar.py` displays `RCV PACKETS` separately from `PACKET`, **but** only for a single stream (not separately for Container and PocketQube). |
| **GS7** | Supports simulation mode | **FAIL** | `main.py --simulation` only generates random/physics fake telemetry locally for UI testing. It does **not** load a judge-provided pressure profile or uplink `SIMP` at 1 Hz. |
| **GS9** | Runs on battery ≥ 2 hours | **N/A (HW)** | Depends on laptop/battery setup. |
| **GS10** | Hand-held or table-top mounted antenna | **N/A (HW)** | Hardware/mechanical setup. |
| **GS15** | Portable; usable at flight line with no AC power | **N/A (HW) / Caveat** | Hardware-dependent. *Software caveat:* `gui/widgets/map_view.py` loads Leaflet CSS/JS and OpenStreetMap tiles from external internet CDNs (`unpkg.com`, `openstreetmap.org`), so the map fails offline at the flight line. |
| **GS18** | Fits within one 6-foot table | **N/A (HW)** | Physical setup. |

---

## 4. Ground Station — Display & Plots (GS2–GS5, GS12)

### Container Plots (GS2, GS3)
| Requirement | Status | Why / Why Not |
|---|---|---|
| Real-time plot: Altitude | **PARTIAL** | Plotted in `analytics_grid.py`, but for a single generic node rather than a dedicated Container stream. |
| Real-time plot: Temperature | **PARTIAL** | Plotted in `analytics_grid.py`, but single-node only. |
| Real-time plot: Battery Current | **FAIL** | Battery current (`BATT_I`) is not in the `Packet` model, not displayed, and not plotted. |
| All other Container telemetry as graphics/text | **FAIL** | Missing `ID`, `COMMAND_COUNT`, `MODE`, `BATT_I`, `MECH_STATE`, `STATE` (`LAUNCH_PAD`, `ASCENT`, `APOGEE`, `PQ_RELEASE`), `CMD_ECHO`. |

### PocketQube Plots (GS4, GS5)
| Requirement | Status | Why / Why Not |
|---|---|---|
| Plot: Altitude | **PARTIAL** | Single-node only. |
| Plot: Temperature | **PARTIAL** | Single-node only. |
| Plot: Battery Voltage | **FAIL** | Displayed as text in `telemetry_panel.py`, **not plotted** in `analytics_grid.py` (despite the README claiming otherwise). |
| Plot: Battery Current | **FAIL** | Completely absent from model, UI, and plots. |
| Plot: Orientation in 3 axes (from sensor data) | **PARTIAL / FAIL** | Uses a 3D cylinder viewer (`cansat_3d_viewer.py`) expecting pre-computed `pitch/roll/yaw`, not a 3-axis plot derived from `ROT_RATE/ACCEL/MAG`, and does not follow the CanSat 2027 axis convention (`+Z` nadir, `+Y` South, `+X` East, camera `-Y` North). |
| Plot: GPS Position | **PARTIAL / FAIL** | Uses an online-only Leaflet map (`map_view.py`) with a moving marker, no ground track polyline, and no offline support. |
| Plot: Solar Panel Voltages (`SOLAR_1`, `SOLAR_2`) | **FAIL** | Completely absent from model, UI, and plots. |
| All other PocketQube telemetry as graphics/text | **FAIL** | Missing `ID`, `MODE`, `COMMAND_COUNT`, `CURRENT`, `GNSS_TIME`, `GNSS_SATS`, `ROT_RATE_X/Y/Z`, `ACCEL_X/Y/Z`, `MAG_X/Y/Z`, `SOLAR_1`, `SOLAR_2`, `MECH_STATE`, `CMD_ECHO`, `IMAGE_STABILIZATION`, `SCIENCE_EXP`. |

### Sunlight Readability (GS12)
| Requirement | Status | Why / Why Not |
|---|---|---|
| Dark text on light background | **PASS (mostly)** | `gui/config.py` uses `#F3F4F6`/`#FFFFFF` backgrounds with dark text (`#111827`, `#374151`) and white plot backgrounds. Exceptions: dark `#1F2937` in `packet_log.py` and the video placeholder. |
| Font size ≥ 14 pt | **FAIL** | Stylesheets specify `13px`–`15px` (`14px` ≈ 10.5 pt at 96 DPI; 14 pt requires ~18.7 px). |
| Bold plot traces and axes | **PARTIAL** | Plot curves use `width=2.5`, while axes use default thin styling without bold tick labels. |

---

## 5. Telemetry Data Files (GS13)

| Requirement | Status | Why / Why Not |
|---|---|---|
| Saves all received telemetry for entire mission | **FAIL** | `SerialEngine.get_packet()` discards intermediate packets in `_receive_q` before calling `logger.add()`, dropping ~75% of 4 Hz telemetry. |
| Two separate CSV files (Container & PocketQube) | **FAIL** | `logger/logger.py` exports only a single CSV file. |
| Exact file names (`Flight_<TEAM_ID>C.csv` & `Flight_<TEAM_ID>P.csv`) | **FAIL** | Exports as `YYYY-MM-DD_HH-MM-SS.csv` in `Path.cwd()`. |
| Exact header row & columns | **FAIL** | Writes TEKNOFEST columns from `logger/database.py` (`PACKET_NUMBER, SATELLITE_STATUS, ERROR_CODE, ... DLDLDL, TEAM_NUMBER`). |
| No commas inside data fields | **PARTIAL** | No sanitization or validation against embedded commas in string fields. |
| Single carriage return (`\r`) line terminator | **FAIL** | Python `csv.writer` defaults to `\r\n` (CRLF). |
| Easy UI button & direct save to USB thumb drive | **PARTIAL** | Has an `Export CSV` button in `footer_bar.py`, but hardcodes `Path.cwd()` with no save-location picker for a USB drive. |

---

## 6. Container (CTR14–22) & PocketQube (PQ19–35) Telemetry Formats

| Requirement | Status | Why / Why Not |
|---|---|---|
| **Container 13-column format** | **FAIL** | Parser expects 17–18 fields, date/time strings instead of seconds since power-up (1 ms), and multiplies live pressure by `100.0` assuming hPa instead of Pa (`1 Pa`). |
| **PocketQube 29/30-column format** | **FAIL** | Missing 15+ required PocketQube columns and does not parse hex `MECH_STATE` bitfields or `IMAGE_STABILIZATION`/`SCIENCE_EXP`. |

---

## 7. Commands (GS6, CTR17, CTR28, PQ11, PQ17–19, F3, F7)

| Requirement | Status | Why / Why Not |
|---|---|---|
| `SIM` (enable/activate/disable) | **FAIL** | Only a single `SIM ENABLE` button exists; no `SIM ACTIVATE` or `SIM DISABLE`. |
| `SIMP` (simulated pressure) | **FAIL** | Not implemented. |
| `CAL` (Container only) | **PARTIAL** | Has `CALIBRATE` button, not addressed specifically to Container. |
| `ARM` (Container only) | **FAIL** | Missing. |
| `MEC` (all Container & PQ mechanisms) | **FAIL** | Only generic `MEC ON`/`MEC OFF` and `EPDM`. |
| PQ Deploy Boom (PQ11) | **FAIL** | Missing. |
| PQ Video Recorder On (C7) | **FAIL** | `Record Stream Video` only records a local webcam via OpenCV (`video_backend/video_engine.py`), not a command to the PocketQube. |
| PQ Rotate Camera View (degrees + direction, PQ17–18) | **FAIL** | Missing. |
| Set Container UTC Time within 1 s (F3) | **FAIL** | Displays UTC in `header_bar.py`, but has no uplink command to set Container time. |
| Reliable Command TX | **BUG / FAIL** | In `serial_engine/engine.py`, `serial.write()` only runs **after** `serial.readline()` returns a line. If telemetry is not actively arriving, outgoing commands remain stuck in `_send_q`. |

---

## 8. Simulation Mode (GS7, GS8, GS16, F4–F6, PQ20) & Operational Observability (Section 10)

- **Simulation Mode:** **FAIL** — No judge pressure-profile file upload/parser, no 1 Hz `SIMP` streamer, no two-step `SIM ENABLE` → `SIM ACTIVATE` guard, and no PocketQube simulation support.
- **Flight Software (F1–F8):** Onboard MCU responsibilities except **F3** (UTC time uplink — **FAIL**) and **F4–F6** (GS side of simulation mode — **FAIL**).
- **Operational Verification (C2, C3, C4/C5, C6, C9, C11, C13):** **FAIL** — Cannot observe 90% apogee release across dual nodes, PQ 4 Hz startup, `+5s` solar panel deployment (`MECH_STATE` + `SOLAR_1/2`), boom deployment, camera rotation, or separate Container (`10 ± 3 m/s`) vs. PocketQube (`3–5 m/s`) descent rates.
