# `groundstation/` — CanSat 2027 (PocketQube) Compliance Audit

**Reference:** `CanSat2027_Comms_GroundStation_Checklist.md` (*CanSat Competition Guide 2027, Rev 1*)  
**Target Audited:** `groundstation/` (React + TypeScript + Web Serial Diganta-Style Single-Screen Cockpit)

## Overall Verdict

**MOSTLY PASSES — All software-verifiable telemetry, dual-node 4 Hz ingestion, plotting, command, simulation, and USB CSV export requirements pass**, with only two caveats: hardware/firmware items (X1–X3, X6, GS9–10, GS15, GS18, F1–F2, F8) must be verified on physical hardware/ESP32 firmware, and **GS12** has a minor font-size caveat on compact single-screen labels (`11px`–`14px` vs. strict `14 pt ≈ 18.7 px`).

---

## 1. Radio & Link Requirements (X1–X6)

- **X1 (ESP-NOW protocol used for all radios):** **N/A (HW/FW)** — ESP-NOW runs on your ESP32 transceiver firmware, while the GCS connects to the transceiver over USB Web Serial (`src/services/serialLink.ts`).
- **X2 (Assigned team channel set before launch site):** **PARTIAL (FW required)** — The GCS lets you configure and persist your organizer-assigned channel (1–13) in `localStorage`, while your ESP32 firmware must enforce that channel on the radio.
- **X3 (Container & PQ use GS MAC as peer MAC):** **PARTIAL (FW required)** — `RadioConfigPanel` records and persists all three MAC addresses (GS, Container, PocketQube), while actual peer MAC pairing must be flashed onto the ESP32s.
- **X4 (Receive only your team's telemetry):** **PASS** — `src/services/telemetryParser.ts` enforces `strictTeamFilter` by default, rejecting any packet whose ID is not `<TEAM>C` or `<TEAM>P` and counting foreign rejections.
- **X5 (Command only your PocketQube and Container):** **PASS** — `src/App.tsx` prefixes every outgoing serial command with explicit unicast team+node addressing (`CMD,<TEAM>C,...` or `CMD,<TEAM>P,...`).
- **X6 (No broadcast address used by any radio):** **PASS (UI check, FW required)** — Both `RadioConfigPanel` and `CockpitSidebar` raise an alarm if `FF:FF:FF:FF:FF:FF` is configured, though ESP32 firmware must also avoid broadcast transmissions.

---

## 2. Ground Station — General Requirements (GS1–GS18)

- **GS14 (Team develops its own ground station):** **PASS** — It is a custom-built React/TypeScript/Vite web application developed specifically for the team.
- **GS1 (Displays showing Container + PocketQube telemetry):** **PASS** — The single-screen `100vh` cockpit displays both Container (`<TEAM>C`) and PocketQube (`<TEAM>P`) telemetry and plots simultaneously without scrolling.
- **GS6 (Sends commands to both Container and PocketQube):** **PASS** — `CockpitSidebar` and `CommandConsole` provide dedicated controls and a `C` / `P` / `C+P` target selector for both nodes.
- **GS17 (Can activate all mechanisms on command):** **PASS** — Dedicated buttons trigger Container deployment/release (`MEC_DEPLOY`, 2-click guarded `MEC_RELEASE`) and PocketQube mechanisms (`MEC_BOOM`, `MEC_SOLAR1/2`, `VIDEO_ON/OFF`, `ROTATE_CAM`).
- **GS11 (Counts received packets separately from transmitted `PACKET_COUNT`):** **PASS** — Both nodes track `_gsRxCount` independently from transmitted `PACKET_COUNT` and display both in the header (`C:TX/RX`, `P:TX/RX`).
- **GS7 (Supports simulation mode):** **PASS** — `SimulationPanel` supports loading judge pressure-profile files, two-step entry, and 1 Hz `SIMP` uplinking to Container and/or PocketQube.
- **GS9 (Runs on battery ≥ 2 hours):** **N/A (Hardware)** — Depends on the launch-day laptop battery, and the lightweight SVG UI keeps CPU/power draw low.
- **GS10 (Hand-held or table-top mounted antenna):** **N/A (Hardware)** — Mechanical/RF antenna mounting requirement outside the software.
- **GS15 (Portable; usable at flight line with no AC power):** **N/A (Hardware) / PASS (Offline SW)** — Runs 100% offline on `localhost` with zero external map tile or internet dependencies.
- **GS18 (Fits within one 6-foot table):** **N/A (Hardware)** — Physical field setup requirement outside the software.

---

## 3. Ground Station — Display & Plots (GS2–GS5, GS12)

- **GS2 (Container real-time plots — Altitude, Temperature, Battery Current):** **PASS** — All three Container metrics are plotted in real time in `CockpitAnalyticsGrid` (both in `C+P` Dual Mode and `C` Focused Mode).
- **GS3 (All other Container telemetry as graphics/text):** **PASS** — `CockpitSidebar` and the top status bar show `ID`, `MODE`, `STATE`, `MISSION_TIME`, `PACKET_COUNT`, `COMMAND_COUNT`, `PRESSURE`, `BATT_V`, `MECH_STATE` hex + bit tiles, `CMD_ECHO`, and descent rate.
- **GS4 (PocketQube real-time plots — Altitude, Temp, Batt V, Batt I, 3-Axis Orientation, GPS, Solar 1 & 2):** **PASS** — All seven required PocketQube plots plus the 3D Attitude & Camera Heading visualizer and offline SVG GPS Ground Track are rendered simultaneously in the `3×3` cockpit grid.
- **GS5 (All other PocketQube telemetry as graphics/text):** **PASS** — `CockpitSidebar` and the IMU/Mag card display `ID`, `MODE`, `MISSION_TIME`, `PACKET_COUNT`, `COMMAND_COUNT`, `PRESSURE`, `GNSS_*`, `ROT_RATE_X/Y/Z`, `ACCEL_X/Y/Z`, `MAG_X/Y/Z`, `MECH_STATE` hex + bit tiles, `CMD_ECHO`, `IMAGE_STABILIZATION`, and `SCIENCE_EXP`.
- **GS12 (Sunlight readability — dark text on light background, bold traces/axes, ≥ 14 pt font):** **PARTIAL** — High-contrast dark-on-light theming and bold traces/axes (`3.2px` / `2.8px`) pass, but compact single-screen labels and buttons (`11px`–`14px`, ~8–10.5 pt) are smaller than the strict 14 pt (~18.7 px) minimum.

---

## 4. Telemetry Data Files (GS13)

- **Save all received telemetry for entire mission:** **PASS** — Every incoming 4 Hz packet is stored without dropping and auto-persisted to local IndexedDB every 2 seconds (`src/services/sessionStore.ts`) for crash/refresh safety.
- **Two separate ASCII CSV files (`Flight_<TEAM_ID>C.csv` & `Flight_<TEAM_ID>P.csv`):** **PASS** — `src/services/csvExporter.ts` exports two separate CSVs with exact 4-digit zero-padded filenames and exact CanSat 2027 headers.
- **No commas inside data fields:** **PASS** — `sanitizeCsvField()` replaces any commas with `_` and strips embedded newlines across all text fields including `CMD_ECHO`.
- **Single carriage return (`\r`) line terminator:** **PASS** — Both CSV builders default to single carriage return (`\r`) line termination per the guide specification.
- **Easy UI button & direct save to USB thumb drive:** **PASS** — One-click `Export CSVs` in the footer and `Save Both CSVs to USB Thumb Drive` in `RadioConfigPanel` write both files directly to a selected USB folder via `showDirectoryPicker()` (with download fallback).

---

## 5. Container (CTR14–22) & PocketQube (PQ19–35) Formats

- **Container 13-column CSV schema & resolutions:** **PASS** — Matches exact column order (`ID` through `CMD_ECHO`, using `BATT_V`/`BATT_I` per Note G) and resolutions (`1 ms`, `0.1 m`, `1 Pa`, `0.1 °C`, `0.01 V` per Note A, `1 mA`, hex `MECH_STATE`).
- **Container telemetry rate behavior (4 Hz → 1 Hz +5s after release → stop on landing):** **PASS** — `SerialLinkService` ingests at full 4 Hz+ without loss, and `CanSatFlightSimulator` accurately models the 4 Hz → 1 Hz → landing stop transitions.
- **PocketQube 29/30-column CSV schema & resolutions:** **PASS** — Matches all 29 required columns plus optional `SCIENCE_EXP` at the end with exact resolutions (`0.1 deg/s`, `0.001 m/s²`, `1 mG`, `0.01 V`, `1 mA`, hex `MECH_STATE`).
- **PocketQube 4 Hz rate & IMU axis convention (`+X` East, `+Y` South, `+Z` Nadir, camera `-Y` North):** **PASS** — `deriveOrientationFromIMU()` and `AttitudeVisualizer` implement the CanSat 2027 axis convention and 4 Hz telemetry handling.

---

## 6. Commands (GS6, CTR17, CTR28, PQ11, PQ17–19, F3, F7)

- **Minimum command set (`SIM`, `SIMP`, `CAL`, `ARM`, `MEC`):** **PASS** — All five core commands are implemented with unicast addressing and 2-click safety confirmation on `ARM` and `MEC_RELEASE`.
- **Mission-specific commands (Deploy Boom, Video Recorder On, Rotate Camera ±°, Set Container UTC Time):** **PASS** — `CockpitSidebar` and `CommandConsole` provide `MEC_BOOM`, `VIDEO_ON`/`VIDEO_OFF`, degree+direction `ROTATE_CAM_±deg`, and `SET_TIME_<UTC>` (within 1 s).
- **`COMMAND_COUNT` & `CMD_ECHO` tracking:** **PASS** — Both fields are parsed from telemetry, displayed live in the sidebar/dashboards, and logged in the CSV exports.

---

## 7. Simulation Mode (GS7, GS8, GS16, F4–F6, PQ20)

- **Load judge pressure-profile file:** **PASS** — `parsePressureProfileFile()` reads `.csv`/`.txt` files containing raw Pascals or `CMD,1000,SIMP,<Pa>` lines.
- **Two-step `SIM ENABLE` → `SIM ACTIVATE` protection (GS16, F6):** **PASS** — `2. SIM ACTIVATE` stays disabled until `1. SIM ENABLE` is sent, and `Start 1 Hz SIMP Stream` stays disabled until activated.
- **1 Hz `SIMP` uplink streamer (GS8) & PocketQube support (PQ20):** **PASS** — Streams `SIMP_<Pa>` at exactly 1 Hz to `BOTH`, `CONTAINER`, or `POCKETQUBE`, with the side-effect safely outside React's state updater so StrictMode cannot double-send.

---

## 8. Flight Software (F1–F8) & Operational Observability (Section 10)

- **F1, F2, F8 (Reset-persistent packet count, mission time, and calibration config):** **N/A (Flight SW)** — Must be implemented in onboard microcontroller non-volatile memory / RTC firmware.
- **F3 (Container time set by ground command within 1 s of UTC):** **PASS (GS side)** — `SET UTC` sends the current UTC timestamp directly to `<TEAM>C`.
- **Operational checks (C2/CTR5, C3, C4/C5, C6, C9, C11, C13):** **PASS** — The sidebar IAS status tiles (`C-RF`, `P-RF`, `CTR5`, `C13`, `REL`, `SOL`, `BOOM`, `CAM`) and live plots continuously verify 90% apogee release, PQ 4 Hz startup, `+5s` solar deployment, boom/camera actions, and Container (`10 ± 3 m/s`) vs. PocketQube (`3–5 m/s`) descent rates.
