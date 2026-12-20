# CanSat 2027 (PocketQube) – Communication & Ground Station Checklist

Source: *CanSat Competition Guide 2027, Rev 1 (July 22, 2026)*
Scope: Communications (X), Ground Station (GS), Telemetry/Command/Simulation, and the Flight Software (F) items that depend on the radio link.

**Legend:** `[ ]` = not done · `[x]` = done. Verification column shows *when* the judges check it (PDR / CDR / FRR / Launch / PFR).

---

## 0. Quick Mission Context (for the comms design)

- Two radio nodes transmit to **one team ground station**: **Container** (ID `<TEAM>C`) and **PocketQube** (ID `<TEAM>P`).
- Container telemetry: **4 Hz** when on → **1 Hz** five seconds after PocketQube release → stops on landing.
- PocketQube: **off** while in container → powers on at release → **4 Hz** telemetry.
- Ground station sends commands to both nodes and (if needed) simulated pressure at **1 Hz**.

---

## 1. Radio / Link Requirements (X1–X6)

| Done | Req | Requirement | Verified |
|---|---|---|---|
| [ ] | X1 | **ESP-NOW** protocol used for all radios | FRR |
| [ ] | X2 | Team **channel** assigned by organizers; set **before arriving** at launch site | FRR |
| [ ] | X3 | Container and PocketQube radios use the **ground station MAC** as peer MAC | FRR |
| [ ] | X4 | Ground station receives **only your team's** telemetry (filter by MAC/ID) | PDR, CDR |
| [ ] | X5 | Ground station commands **only your** PocketQube and container | PDR, CDR |
| [ ] | X6 | **No broadcast address** used by any radio | FRR |

Extra tasks:
- [ ] Record the three MAC addresses (ground station, container, PocketQube) in the Mission Operations Manual
- [ ] Confirm assigned channel number from organizers and hard-code/configure it
- [ ] Test link range and reliability at realistic distance and altitude (flight up to ~670 m AGL)
- [ ] Test with the container and PocketQube both transmitting at the same time (no packet collisions / data loss)
- [ ] Test PocketQube radio starts correctly after power-on at release (no manual pairing needed)

### Optional backup radio (not required)
- [ ] Decide: use backup radio? (Yes / No) → ______
- [ ] If yes: **XBee**, 2.4 GHz or 900 MHz band
- [ ] If yes: **NETID/PANID = team number**
- [ ] If yes: state clearly in PDR/CDR that this optional item is included

---

## 2. Ground Station – General Requirements (GS1–GS18)

| Done | Req | Requirement | Verified |
|---|---|---|---|
| [ ] | GS14 | Team develops **its own** ground station | PDR |
| [ ] | GS1 | One or more **displays** showing container + PocketQube telemetry | FRR, Launch |
| [ ] | GS6 | Sends commands to **both** container and PocketQube | FRR, Launch |
| [ ] | GS17 | Can **activate all mechanisms** on command | FRR |
| [ ] | GS11 | Counts **received packets** (separate from transmitted PACKET_COUNT) for the whole flight | FRR |
| [ ] | GS9 | Runs on **battery for ≥ 2 hours** | CDR |
| [ ] | GS10 | Antenna is **hand-held or table-top** mounted | Launch |
| [ ] | GS15 | **Portable**; usable at flight line with **no AC power** | Launch |
| [ ] | GS18 | Fits within **one 6-foot table** | Launch |
| [ ] | GS7 | Supports **simulation mode** | FRR |

---

## 3. Ground Station – Display & Plots

### Container (GS2, GS3)
- [ ] **Plot in real time:** Altitude
- [ ] **Plot in real time:** Temperature
- [ ] **Plot in real time:** Battery current
- [ ] All other container telemetry shown as **graphics or easy-to-read text**

### PocketQube (GS4, GS5)
- [ ] **Plot:** Altitude
- [ ] **Plot:** Temperature
- [ ] **Plot:** Battery voltage
- [ ] **Plot:** Battery current
- [ ] **Plot:** Orientation in **3 axes** (from sensor data)
- [ ] **Plot:** GPS position
- [ ] **Plot:** Solar panel voltages (SOLAR_1, SOLAR_2)
- [ ] All other PocketQube telemetry shown as **graphics or easy-to-read text**

### Sunlight readability (GS12)
- [ ] Font size **≥ 14 pt**
- [ ] **Bold** plot traces and axes
- [ ] **Dark text on light background** theme
- [ ] Tested outdoors in bright sun

---

## 4. Telemetry Data Files (GS13 + Telemetry Data Files section)

- [ ] Ground station saves **all received telemetry** for the entire mission
- [ ] **Two separate CSV files:** container and PocketQube
- [ ] ASCII CSV, loadable in Excel (same style as Excel CSV export)
- [ ] **Header row** with the name of every column
- [ ] **No commas inside data fields** (commas are delimiters only), including `CMD_ECHO`
- [ ] Each packet terminated by a **single carriage return**
- [ ] File names exactly: `Flight_<TEAM_ID>C.csv` and `Flight_<TEAM_ID>P.csv` (4-digit team ID, e.g. `Flight_1000C.csv`)
- [ ] UI has an **easy button/menu** to generate/export both files with correct names
- [ ] Can save directly to the **USB thumb drive** provided
- [ ] USB contains **only** telemetry CSVs (videos go in PFR)
- [ ] Practice: export → open in Excel → check columns, names, and data

---

## 5. Container Telemetry Format (CTR14–CTR22)

CSV column order (exact):

```
ID, MISSION_TIME, PACKET_COUNT, COMMAND_COUNT, MODE, ALTITUDE, PRESSURE, TEMPERATURE, BATT_V, BATT_I, MECH_STATE, STATE, CMD_ECHO
```

| Done | Field | Spec |
|---|---|---|
| [ ] | ID | Team number + `C` (e.g. `1001C`) |
| [ ] | MISSION_TIME | Seconds since power-up, **1 ms** resolution |
| [ ] | PACKET_COUNT | Incrementing integer; **survives processor reset** (F1) |
| [ ] | COMMAND_COUNT | Integer count of commands received |
| [ ] | MODE | `F` = flight, `S` = simulation |
| [ ] | ALTITUDE | Meters, **0.1 m** (from pressure sensor) |
| [ ] | PRESSURE | Pascals, **1 Pa** |
| [ ] | TEMPERATURE | °C, **0.1 °C** |
| [ ] | BATT_V | Volts (see note A) |
| [ ] | BATT_I | **1 mA** resolution |
| [ ] | MECH_STATE | Hex: Bit 0 = deployment mechanism activated; Bit 1 = PocketQube released |
| [ ] | STATE | `LAUNCH_PAD`, `ASCENT`, `APOGEE`, `PQ_RELEASE` |
| [ ] | CMD_ECHO | Text of last command processed (e.g. `CXON`, `SP101325`), no commas |

Rate behavior:
- [ ] **4 Hz** when container is turned on (CTR15)
- [ ] Drops to **1 Hz, 5 s after** PocketQube release (CTR16)
- [ ] Stops transmitting after landing

---

## 6. PocketQube Telemetry Format (PQ19–PQ35, C5)

CSV column order (exact):

```
ID, MODE, MISSION_TIME, PACKET_COUNT, COMMAND_COUNT, ALTITUDE, TEMPERATURE, PRESSURE, VOLTAGE, CURRENT, GNSS_TIME, GNSS_ALTITUDE, GNSS_LATITUDE, GNSS_LONGITUDE, GNSS_SATS, ROT_RATE_X, ROT_RATE_Y, ROT_RATE_Z, ACCEL_X, ACCEL_Y, ACCEL_Z, MAG_X, MAG_Y, MAG_Z, SOLAR_1, SOLAR_2, MECH_STATE, CMD_ECHO, IMAGE_STABILIZATION, SCIENCE_EXP
```

| Done | Field | Spec |
|---|---|---|
| [ ] | ID | Team number + `P` (e.g. `1234P`) |
| [ ] | MODE | `F` / `S` |
| [ ] | MISSION_TIME | Seconds since power-up |
| [ ] | PACKET_COUNT | Incrementing count |
| [ ] | COMMAND_COUNT | Commands received |
| [ ] | ALTITUDE | Meters, 0.1 m, derived from pressure sensor |
| [ ] | TEMPERATURE | °C, 0.1 °C (PQ25) |
| [ ] | PRESSURE | Pa, 1 Pa (PQ24) |
| [ ] | VOLTAGE | Battery V (PQ26, see note A) |
| [ ] | CURRENT | mA, 1 mA (PQ27) |
| [ ] | GNSS_TIME | In GNSS-provided format |
| [ ] | GNSS_ALTITUDE / LATITUDE / LONGITUDE | Degrees / meters at receiver resolution (PQ34) |
| [ ] | GNSS_SATS | Number of satellites in solution |
| [ ] | ROT_RATE X,Y,Z | deg/s, **0.1 deg/s** (PQ28) |
| [ ] | ACCEL X,Y,Z | m/s², **0.001** (PQ29) |
| [ ] | MAG X,Y,Z | Calibrated, milliGauss, **1 mG** (PQ30) |
| [ ] | SOLAR_1, SOLAR_2 | Volts (see note A) (PQ31) |
| [ ] | MECH_STATE | Hex: Bit 0 = solar panel 1, Bit 1 = solar panel 2, Bit 2 = boom, Bit 3 = camera recording on/off |
| [ ] | CMD_ECHO | Last command received (no commas) |
| [ ] | IMAGE_STABILIZATION | Control-loop data; number of fields is up to the team |
| [ ] | SCIENCE_EXP | Only if doing the bonus objective; **appended at end** |

Rate behavior:
- [ ] Starts transmitting at **4 Hz** when powered at release (C5, PQ23)
- [ ] First packet received at ground station right after release (observed at launch)

### Axis convention (required for IMU/magnetometer data)
- [ ] **+Z (Yaw)** points to Earth (nadir)
- [ ] **+Y (Pitch)** points South
- [ ] **+X (Roll)** points East
- [ ] Camera pointing requirement: due **North** (-Y)
- [ ] IMU mounting/alignment checked against this convention

---

## 7. Commands (GS6, CTR17, CTR28, PQ11, PQ17–PQ19, F7)

Minimum command set on **both** container and PocketQube (team chooses the format):

- [ ] `SIM` – set simulation / flight mode
- [ ] `SIMP` – send a simulated pressure value
- [ ] `CAL` – calibrate sensors (**container only**, done when the ground-station judge asks)
- [ ] `ARM` – activate launch detection (**container only**, done when the judge asks)
- [ ] `MEC` – control a mechanism (testing, FRR, emergencies)

Mission-specific commands:
- [ ] Container: commands to trigger **all deployment mechanisms** (CTR17)
- [ ] PocketQube: commands to trigger **all deployment mechanisms** (PQ19)
- [ ] PocketQube: **deploy boom** command (PQ11)
- [ ] PocketQube: **turn on video recorder** command (C7)
- [ ] PocketQube: **rotate camera view** command – controls **angle change in degrees**, direction given by judge (PQ17, PQ18)
- [ ] Command to **set container time (UTC, within 1 s)** before launch (F3)
- [ ] All commands **documented in the Mission Operations Manual** (F7)
- [ ] `COMMAND_COUNT` and `CMD_ECHO` update correctly for every command
- [ ] Container and PocketQube each only act on commands addressed to them

---

## 8. Simulation Mode (GS7, GS8, GS16, F4–F6, PQ20)

Needed for FRR demonstration and as a contingency if weather cancels launch.

- [ ] Ground station reads a **pressure-profile file** (provided by judges)
- [ ] Sends a pressure value **once per second (1 Hz)** using `SIMP`
- [ ] Two commands required to enter simulation: **SIM ENABLE** then **SIM ACTIVATE** (GS16, F6)
- [ ] Flight software enters simulation mode **only after both** commands (F6)
- [ ] In simulation, flight software uses the uplinked pressure **instead of** the pressure sensor (F5)
- [ ] Telemetry **PRESSURE** and **ALTITUDE** reflect the **simulated** values, not the real sensor
- [ ] All other sensors (battery, temperature, GPS, etc.) still report **real** data
- [ ] `MODE` field changes to `S` in simulation
- [ ] Full mission profile demonstrated in simulation: ascent → apogee → 90% release → descent
- [ ] PocketQube also supports simulation mode (PQ20)
- [ ] Accidental activation protected against (two-step command verified)

---

## 9. Flight Software Items That Depend on the Link (F1–F8)

- [ ] **F1** Transmitted packet count increments every packet and **persists through processor resets**
- [ ] **F2** Mission time maintained through resets / momentary power loss (document hardware/software solution for CDR)
- [ ] **F3** Container time set by ground command within 1 s of UTC
- [ ] **F4–F6** Simulation mode (see section 8)
- [ ] **F7** Commands exist to activate every mechanism and are documented
- [ ] **F8** Configuration state (e.g. zero-altitude calibration) survives a processor reset (document solution for CDR)
- [ ] Onboard storage of telemetry as backup (suggested, not required)

---

## 10. Related Operational Requirements to Observe on the Ground Station

| Done | Req | Observed at ground station |
|---|---|---|
| [ ] | C3 | PocketQube released at **90% of peak altitude** (visible in telemetry) |
| [ ] | C4/C5 | PocketQube powers up after release and sends **4 Hz** telemetry |
| [ ] | C6 | **Solar panels deploy 5 s** after power-up (MECH_STATE bits + SOLAR voltages) |
| [ ] | C9 / PQ33 | Boom deployment confirmed in MECH_STATE after command |
| [ ] | C11 | Camera rotation command executed |
| [ ] | C13 | PocketQube descent rate 3–5 m/s (from altitude data) |
| [ ] | C2 / CTR5 | Container descent rate 10 ± 3 m/s |

---

## 11. Review & Deliverable Checkpoints (Comms/GS content)

**PDR**
- [ ] Show X4/X5 compliance (team-only telemetry and commands) – design level
- [ ] Show ground station design (GS14), displays, plots, data flow
- [ ] Describe backup radio decision

**CDR**
- [ ] Show X4/X5 compliance (verified)
- [ ] GS9: battery runtime ≥ 2 h evidence
- [ ] F2 and F8: reset-survival solution described
- [ ] Results of comms/ground station tests so far
- [ ] Preliminary launch-day sequence of events

**Environmental tests** (verify telemetry survives)
- [ ] Drop test: telemetry still received afterward (power not lost)
- [ ] Vibration test: accelerometer data still collected
- [ ] Vacuum test: telemetry saved and shown to judges; altitude-based mechanisms demonstrated
- [ ] Thermal test: link still works after 2 h at 60 °C

---

## 12. Flight Readiness Review (FRR) – Comms/GS Items

- [ ] X1, X2, X3, X6 verified
- [ ] GS1, GS6, GS7, GS11, GS17 verified
- [ ] Ground station functionality and data display verified (first step of FRR sequence)
- [ ] CTR14–CTR17 and CTR28 verified (telemetry + commands)
- [ ] PQ19 and PQ23 verified
- [ ] Simulation mode demonstrated
- [ ] **Mission Operations Manual** (3-ring binder) ready, with ground-station configuration checklist
- [ ] Crew assignments submitted

---

## 13. Launch Day – Ground Station Operations

**Before check-in (8:00–12:00)**
- [ ] Set up antennas and ground station, final tests
- [ ] Container time set to UTC (F3)
- [ ] Confirm correct channel and MAC addresses
- [ ] Cansat turned in by **12:00** (stowed, off, fully assembled)

**At the round (15 min before launch)**
- [ ] Judge turns container on (power switch/RBF) – **teams do not power the container**
- [ ] Container audio beacon sounds (power indicator)
- [ ] Ground station receives container telemetry (4 Hz)
- [ ] Verify link before rocket goes to the pad

**During flight (ground station crew)**
- [ ] Judge present at ground station
- [ ] Send `CAL` when requested by judge
- [ ] Send `ARM` when requested by judge
- [ ] Monitor container telemetry through release (1 Hz after release)
- [ ] Monitor PocketQube telemetry after release (4 Hz)
- [ ] Send boom deploy command
- [ ] Send camera-rotate command (after **30 s** of flight, direction chosen by judge)
- [ ] Send video-recorder-on command if team design needs it
- [ ] Only the **ground station crew** is at the station (limited space)

**After flight**
- [ ] Export both CSV files with correct names
- [ ] Save to the provided USB thumb drive
- [ ] Show CSV to the telemetry-scoring judge and **initial** the score sheet
- [ ] Hand the USB to the designated judge **before leaving the field**
- [ ] Clear the ground station area for the next round
- [ ] Recovery crew returns the Cansat to check-in (do **not** disassemble before judging)

---

## 14. Weather-Delay Plan (simulation fallback)

- [ ] If Saturday is rained out: **drop test + simulation demonstration** (PQ20, GS8, GS16, F4, F5, F6, M7)
- [ ] Ground station and simulation profile file tested well in advance
- [ ] Pressure profile file format handled (provided by judges)

---

## 15. Notes / Possible Conflicts in the Guide (clarify with organizers)

- **A. Voltage resolution mismatch:**
  - Container battery voltage: CTR21 says **0.01 V**, but the telemetry table says **0.1 V**.
  - PocketQube battery voltage: PQ26 says **0.1 V**.
  - Solar panel voltage: PQ31 says **0.1 V**, telemetry table says **0.01 V**.
  - *Safe choice:* log at **0.01 V** for all of these, which satisfies both.
- **B. Simulation command names:** GS16/F6 say `SIMULATION ENABLE` / `SIMULATION ACTIVATE`; the Simulation CONOPS says `SIM ENABLE` / `SIM ACTIVATE`. Support both or confirm.
- **C. Video start:** PQ16 says video starts at **power-on**; C7 says a **command** turns on the video recorder. Support both (auto-start + command).
- **D. Review durations:** CS3/CS5 say 40-minute reviews, the Phase text says 30 min; CDR section says < 30 min. Confirm with the organizers.
- **E. Date inconsistencies:** PDR due 01/30/2027 (Table 1) vs 01/28/2027 (calendar); CDR due 03/27/2027 (Table 1) vs 04/01/2027 (calendar). Use the earlier date unless told otherwise.
- **F. Telemetry file for science payload:** Table 1 lists `Flight_XXXX_.csv for Science Payload`, but the text uses `Flight_<TEAM_ID>C.csv` / `P.csv`. Follow the text format and confirm.
- **G. PocketQube header name vs field name:** telemetry table uses `BATTERY_VOLTAGE`/`BATTERY_CURRENT` (container) but CSV header uses `BATT_V`/`BATT_I`. Use the **CSV header** names given.

---

## Progress Tracker

| Section | Done / Total |
|---|---|
| 1. Radio/Link | __ / __ |
| 2–3. Ground Station + Display | __ / __ |
| 4. Data Files | __ / __ |
| 5–6. Telemetry Formats | __ / __ |
| 7. Commands | __ / __ |
| 8. Simulation | __ / __ |
| 9. Flight SW | __ / __ |
| 10–12. Verification | __ / __ |
| 13–14. Launch Day / Weather | __ / __ |
