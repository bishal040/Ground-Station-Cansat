# `groundstation/` — CanSat 2027 (PocketQube) Compliance Audit

**Reference:** `CanSat2027_Comms_GroundStation_Checklist.md` (*CanSat Competition Guide 2027, Rev 1*)  
**Target Audited:** `groundstation/` (React + TypeScript + Web Serial Diganta-Style Single-Screen Cockpit)

## Summary Scorecard

| Category | Software Status | Notes |
|---|---|---|
| **1. Radio & Link (X1–X6)** | `PASS` (SW) / `FW Needed` | X4/X5 enforced in GCS; X1–X3/X6 configured & validated in UI, must be flashed on ESP32s. |
| **2. Ground Station General (GS1–GS18)** | `PASS` | All software items pass; GS9/10/15/18 are physical/hardware setup items. |
| **3. Display & Plots (GS2–GS5, GS12)** | `PARTIAL` (GS12 font) | Every GS2–GS5 plot & field passes; GS12 compact labels (`11px`–`14px`) are below strict `14 pt`. |
| **4. Telemetry Data Files (GS13)** | `PASS` | Dual CSVs, exact names/headers, no commas, single `\r`, IndexedDB crash-save, USB export. |
| **5. Telemetry Formats (CTR14–22, PQ19–35)** | `PASS` | Exact 13-col Container & 29/30-col PocketQube schemas, resolutions, 4 Hz ingestion, axis convention. |
| **6. Commands (GS6, CTR17, PQ11/17–19, F3)** | `PASS` | Every required command implemented with unicast addressing & 2-click guards on `ARM`/`RELEASE`. |
| **7. Simulation Mode (GS7–8, GS16, F4–6, PQ20)** | `PASS` | Judge profile upload, two-step `SIM ENABLE` → `SIM ACTIVATE`, 1 Hz `SIMP` stream. |
| **8. Flight SW & Operational Checks (F1–8, Sec 10)** | `PASS` (GS) / `FW Needed` | F3 + all Section 10 checks monitored live; F1/F2/F8 belong in onboard MCU firmware. |

---

## 1. Radio & Link Requirements (X1–X6)

| Req | Requirement | Status | Why / Why Not |
|---|---|---|---|
| **X1** | ESP-NOW protocol used for all radios | **N/A (HW/FW)** | ESP-NOW runs on your ESP32 transceiver firmware, while the GCS connects to it over USB Web Serial (`serialLink.ts`). |
| **X2** | Assigned team channel set before launch site | **PARTIAL (FW)** | The GCS lets you configure and persist your assigned channel (1–13) in `localStorage`, while your ESP32 firmware must enforce it on the radio. |
| **X3** | Container & PQ use GS MAC as peer MAC | **PARTIAL (FW)** | `RadioConfigPanel` records and persists all three MAC addresses (GS, Container, PQ), while actual peer MAC pairing must be flashed onto the ESP32s. |
| **X4** | Receive only your team's telemetry | **PASS** | `telemetryParser.ts` enforces `strictTeamFilter` by default, rejecting any packet whose ID is not `<TEAM>C` or `<TEAM>P` and counting foreign rejections. |
| **X5** | Command only your PocketQube & Container | **PASS** | `App.tsx` prefixes every outgoing serial command with explicit unicast team+node addressing (`CMD,<TEAM>C,...` or `CMD,<TEAM>P,...`). |
| **X6** | No broadcast address used by any radio | **PASS (UI) / FW** | Both `RadioConfigPanel` and `CockpitSidebar` raise an alarm if `FF:FF:FF:FF:FF:FF` is entered, though ESP32 firmware must also avoid broadcast transmissions. |

---

## 2. Ground Station — General Requirements (GS1–GS18)

| Req | Requirement | Status | Why / Why Not |
|---|---|---|---|
| **GS14** | Team develops its own ground station | **PASS** | It is a custom-built React/TypeScript/Vite web application developed specifically for the team. |
| **GS1** | Displays showing Container + PocketQube telemetry | **PASS** | The single-screen `100vh` cockpit displays both Container (`<TEAM>C`) and PocketQube (`<TEAM>P`) telemetry and plots simultaneously without scrolling. |
| **GS6** | Sends commands to both Container & PocketQube | **PASS** | `CockpitSidebar` and `CommandConsole` provide dedicated controls and a `C` / `P` / `C+P` target selector for both nodes. |
| **GS17** | Can activate all mechanisms on command | **PASS** | Dedicated buttons trigger Container deployment/release (`MEC_DEPLOY`, 2-click guarded `MEC_RELEASE`) and PocketQube mechanisms (`MEC_BOOM`, `MEC_SOLAR1/2`, `VIDEO_ON/OFF`, `ROTATE_CAM`). |
| **GS11** | Counts received packets separately from `PACKET_COUNT` | **PASS** | Both nodes track `_gsRxCount` independently from transmitted `PACKET_COUNT` and display both in the header (`C:TX/RX`, `P:TX/RX`). |
| **GS7** | Supports simulation mode | **PASS** | `SimulationPanel` supports loading judge pressure-profile files, two-step entry, and 1 Hz `SIMP` uplinking to Container and/or PocketQube. |
| **GS9** | Runs on battery ≥ 2 hours | **N/A (HW)** | Depends on the launch-day laptop battery, and the lightweight SVG UI keeps CPU and power draw low. |
| **GS10** | Hand-held or table-top mounted antenna | **N/A (HW)** | Mechanical/RF antenna mounting requirement outside the software. |
| **GS15** | Portable; usable at flight line with no AC power | **N/A (HW) / PASS** | Runs 100% offline on `localhost` with zero external map tile or internet dependencies. |
| **GS18** | Fits within one 6-foot table | **N/A (HW)** | Physical field setup requirement outside the software. |

---

## 3. Ground Station — Display & Plots (GS2–GS5, GS12)

| Req | Requirement | Status | Why / Why Not |
|---|---|---|---|
| **GS2** | Container plots: Altitude, Temp, Battery Current | **PASS** | All three Container metrics are plotted in real time in `CockpitAnalyticsGrid` (in both `C+P` Dual Mode and `C` Focused Mode). |
| **GS3** | All other Container telemetry as graphics/text | **PASS** | `CockpitSidebar` and the top bar show `ID`, `MODE`, `STATE`, `MISSION_TIME`, `PACKET_COUNT`, `COMMAND_COUNT`, `PRESSURE`, `BATT_V`, `MECH_STATE` hex + tiles, `CMD_ECHO`, and descent rate. |
| **GS4** | PQ plots: Alt, Temp, Batt V/I, 3-Axis Orient., GPS, Solar 1/2 | **PASS** | All seven required PocketQube plots plus the 3D Attitude & Camera Heading visualizer and offline SVG GPS Ground Track are rendered simultaneously in the `3×3` cockpit grid. |
| **GS5** | All other PocketQube telemetry as graphics/text | **PASS** | `CockpitSidebar` and the IMU/Mag card display `ID`, `MODE`, `MISSION_TIME`, `PACKET_COUNT`, `COMMAND_COUNT`, `PRESSURE`, `GNSS_*`, `ROT_RATE`, `ACCEL`, `MAG`, `MECH_STATE`, `CMD_ECHO`, `IMAGE_STABILIZATION`, and `SCIENCE_EXP`. |
| **GS12** | Sunlight readability (light theme, bold traces/axes, ≥ 14 pt) | **PARTIAL** | Dark-on-light contrast and bold traces/axes (`3.2px` / `2.8px`) pass, but compact single-screen labels and buttons (`11px`–`14px`, ~8–10.5 pt) are smaller than the strict 14 pt (~18.7 px) minimum. |

---

## 4. Telemetry Data Files (GS13)

| Requirement | Status | Why / Why Not |
|---|---|---|
| Save all received telemetry for entire mission | **PASS** | Every incoming 4 Hz packet is stored without dropping and auto-persisted to local IndexedDB every 2 seconds (`sessionStore.ts`) for crash/refresh safety. |
| Two separate ASCII CSVs (`Flight_<TEAM>C.csv` & `P.csv`) | **PASS** | `csvExporter.ts` exports two separate CSVs with exact 4-digit zero-padded filenames and exact CanSat 2027 headers. |
| No commas inside data fields | **PASS** | `sanitizeCsvField()` replaces any commas with `_` and strips embedded newlines across all text fields including `CMD_ECHO`. |
| Single carriage return (`\r`) line terminator | **PASS** | Both CSV builders default to single carriage return (`\r`) line termination per the guide specification. |
| Easy UI button & direct save to USB thumb drive | **PASS** | One-click `Export CSVs` in the footer and `Save Both CSVs to USB Thumb Drive` in `RadioConfigPanel` write both files directly to a selected USB folder via `showDirectoryPicker()`. |

---

## 5. Container (CTR14–22) & PocketQube (PQ19–35) Formats

| Requirement | Status | Why / Why Not |
|---|---|---|
| Container 13-column CSV schema & resolutions | **PASS** | Matches exact column order (`ID` through `CMD_ECHO`, using `BATT_V`/`BATT_I` per Note G) and resolutions (`1 ms`, `0.1 m`, `1 Pa`, `0.1 °C`, `0.01 V`, `1 mA`, hex `MECH_STATE`). |
| Container rate behavior (4 Hz → 1 Hz +5s → stop) | **PASS** | `SerialLinkService` ingests at full 4 Hz+ without loss, and `CanSatFlightSimulator` accurately models the 4 Hz → 1 Hz → landing stop transitions. |
| PocketQube 29/30-column CSV schema & resolutions | **PASS** | Matches all 29 required columns plus optional `SCIENCE_EXP` at the end with exact resolutions (`0.1 deg/s`, `0.001 m/s²`, `1 mG`, `0.01 V`, `1 mA`, hex `MECH_STATE`). |
| PocketQube 4 Hz rate & IMU axis convention | **PASS** | `deriveOrientationFromIMU()` and `AttitudeVisualizer` implement the `+X` East, `+Y` South, `+Z` Nadir, `-Y` North camera convention and 4 Hz telemetry handling. |

---

## 6. Commands (GS6, CTR17, CTR28, PQ11, PQ17–19, F3, F7)

| Requirement | Status | Why / Why Not |
|---|---|---|
| Minimum command set (`SIM`, `SIMP`, `CAL`, `ARM`, `MEC`) | **PASS** | All five core commands are implemented with unicast addressing and 2-click safety confirmation on `ARM` and `MEC_RELEASE`. |
| Mission commands (Boom, Video On, Rotate Cam ±°, UTC Sync) | **PASS** | `CockpitSidebar` and `CommandConsole` provide `MEC_BOOM`, `VIDEO_ON`/`VIDEO_OFF`, degree+direction `ROTATE_CAM_±deg`, and `SET_TIME_<UTC>` (within 1 s). |
| `COMMAND_COUNT` & `CMD_ECHO` tracking | **PASS** | Both fields are parsed from telemetry, displayed live in the sidebar/dashboards, and logged in the CSV exports. |

---

## 7. Simulation Mode (GS7, GS8, GS16, F4–F6, PQ20)

| Requirement | Status | Why / Why Not |
|---|---|---|
| Load judge pressure-profile file | **PASS** | `parsePressureProfileFile()` reads `.csv`/`.txt` files containing raw Pascals or `CMD,1000,SIMP,<Pa>` lines. |
| Two-step `SIM ENABLE` → `SIM ACTIVATE` (GS16, F6) | **PASS** | `2. SIM ACTIVATE` stays disabled until `1. SIM ENABLE` is sent, and `Start 1 Hz SIMP Stream` stays disabled until activated. |
| 1 Hz `SIMP` uplink streamer (GS8) & PQ support (PQ20) | **PASS** | Streams `SIMP_<Pa>` at exactly 1 Hz to `BOTH`, `CONTAINER`, or `POCKETQUBE`, with the side-effect safely outside React's state updater so StrictMode cannot double-send. |

---

## 8. Flight Software (F1–F8) & Operational Checks (Section 10)

| Requirement | Status | Why / Why Not |
|---|---|---|
| **F1, F2, F8** (Reset-persistent count, time, config) | **N/A (Flight SW)** | Must be implemented in onboard microcontroller non-volatile memory / RTC firmware. |
| **F3** (Set Container time within 1 s of UTC) | **PASS (GS)** | `SET UTC` sends the current UTC timestamp directly to `<TEAM>C`. |
| **Operational checks** (C2/CTR5, C3–C6, C9, C11, C13) | **PASS** | The sidebar IAS status tiles (`C-RF`, `P-RF`, `CTR5`, `C13`, `REL`, `SOL`, `BOOM`, `CAM`) and live plots continuously verify 90% release, PQ 4 Hz startup, `+5s` solar deploy, boom/camera states, and descent rates. |
