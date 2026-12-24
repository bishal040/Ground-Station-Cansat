# How to Run — CanSat 2027 Ground Station (`groundstation/`)

## 1. Prerequisites

- **Node.js** v18 or newer (`node -v`)
- **Browser:** **Google Chrome**, **Microsoft Edge**, or **Brave** (required for **Web Serial USB** and **direct USB folder CSV export**; Safari and Firefox do not support Web Serial)
- **For Hardware (ESP32 USB):** Install the USB-to-UART driver for your ESP32 board (`CP2102`, `CH340`, or `FTDI`)

---

## 2. Quick Start (Development Mode)

```bash
git clone https://github.com/bishal040/Ground-Station-Cansat.git
cd Ground-Station-Cansat/groundstation
npm install
npm run dev
```

Open **`http://localhost:5173/`** in Chrome/Edge.

---

## 3. Offline / Launch-Day Mode (No Internet Needed)

Build the production bundle once while online, then run it anywhere offline at the flight line:

```bash
cd groundstation
npm run build
npm run preview
```

Open the local URL shown in the terminal (default **`http://localhost:4173/`**).  
All plots, 3D attitude, GPS ground track, IndexedDB crash-save, and USB Serial work **100% offline**.

---

## 4. Using the Built-In Flight Simulator (No Hardware Required)

1. In the top bar, make sure **`Sim`** is selected (default).
2. Click **`Launch`** to start a full 670 m AGL CanSat 2027 flight:
   - Container transmits at **4 Hz** → releases PocketQube at **90% peak altitude** → drops to **1 Hz** 5 s after release → stops on landing.
   - PocketQube powers on at release at **4 Hz** → auto-deploys Solar Panels 1 & 2 at **+5 s**.
3. Use the left **Commands** sidebar to test `CAL`, guarded `ARM`, `SET UTC`, `DEPLOY BOOM`, `VIDEO ON/OFF`, `ROTATE CAM ±°`, and guarded `RELEASE PQ`.
4. Switch between **`C+P`** (full 3×3 dual-node grid), **`C`** (Container focus), and **`P`** (PocketQube focus) in the top bar.

---

## 5. Connecting Real Hardware (ESP32 ESP-NOW via USB)

1. Plug your ESP32 ground-station receiver into your laptop via USB.
2. **Close** any other serial monitor (Arduino IDE Serial Monitor, PlatformIO, PuTTY, etc.) so the port is free.
3. Open **`Radio/CSV`** in the top bar and set your **4-digit Team ID**, assigned **ESP-NOW Channel**, and **MAC addresses** (auto-saved to `localStorage`).
4. In the top bar, switch **`Sim`** → **`USB`**, pick your baud rate (`115200` or `921600`), and click **`Connect`**.
5. Select your ESP32 serial port in the browser popup:
   - **macOS:** `/dev/cu.usbserial-*` or `/dev/cu.SLAB_USBtoUART`
   - **Windows:** `COM3`, `COM4`, etc.
   - **Linux:** `/dev/ttyUSB0` or `/dev/ttyACM0`

### Expected Serial Protocol
- **Incoming Telemetry (ESP32 → GCS):** One ASCII CSV line per packet terminated by `\r`, `\n`, or `\r\n`:
  - **Container (13 fields):** `ID,MISSION_TIME,PACKET_COUNT,COMMAND_COUNT,MODE,ALTITUDE,PRESSURE,TEMPERATURE,BATT_V,BATT_I,MECH_STATE,STATE,CMD_ECHO`
  - **PocketQube (29 or 30 fields):** `ID,MODE,MISSION_TIME,PACKET_COUNT,COMMAND_COUNT,ALTITUDE,TEMPERATURE,PRESSURE,VOLTAGE,CURRENT,GNSS_TIME,GNSS_ALTITUDE,GNSS_LATITUDE,GNSS_LONGITUDE,GNSS_SATS,ROT_RATE_X,ROT_RATE_Y,ROT_RATE_Z,ACCEL_X,ACCEL_Y,ACCEL_Z,MAG_X,MAG_Y,MAG_Z,SOLAR_1,SOLAR_2,MECH_STATE,CMD_ECHO,IMAGE_STABILIZATION[,SCIENCE_EXP]`
- **Outgoing Commands (GCS → ESP32):** Unicast addressed with `\r` terminator, e.g.:
  - `CMD,1001C,CAL\r`
  - `CMD,1001C,ARM\r`
  - `CMD,1001P,MEC_BOOM\r`
  - `CMD,1001P,ROTATE_CAM_+45\r`

---

## 6. Running Competition Simulation Mode (FRR / Weather Fallback)

1. Click **`Sim Mode`** in the top bar.
2. Select Target Node (**Container + PocketQube**, **Container Only**, or **PocketQube Only**).
3. Click **`1. SIM ENABLE`**, then **`2. SIM ACTIVATE`** (two-step GS16/F6 protection).
4. Click **`Load Judge Profile (.csv/.txt)`** to load the judge-provided pressure file (or use the built-in 670 m profile).
5. Click **`Start 1 Hz SIMP Stream`** to uplink `SIMP_<pressurePa>` once per second.

---

## 7. Exporting Flight CSVs to USB Thumb Drive (GS13)

- Click **`Export CSVs`** in the bottom-right footer (or **`Save Both CSVs to USB Thumb Drive`** in the **`Radio/CSV`** tab).
- In Chrome/Edge, select your judge USB thumb drive folder to write both files directly:
  - `Flight_<TEAM_ID>C.csv`
  - `Flight_<TEAM_ID>P.csv`
- Files use exact CanSat 2027 headers, no commas inside fields, and single `\r` line termination.
- **Crash Recovery:** Flight telemetry is auto-saved to local IndexedDB every 2 seconds. If the browser refreshes accidentally, go to **`Radio/CSV` → Crash-Safe Flight Session Archive** and click **`Load`** to restore and export.

---

## 8. Troubleshooting

| Issue | Fix |
|---|---|
| `Web Serial API is not supported` | Open the app in **Google Chrome**, **Edge**, or **Brave** (not Safari/Firefox). |
| `Failed to open serial port` | Close Arduino IDE / PlatformIO / VS Code Serial Monitor, unplug & replug USB, or check CP2102/CH340 driver. |
| Packets rejected (`X4 Rejected Foreign`) | Verify your 4-digit **Team ID** in **`Radio/CSV`** matches the `ID` prefix (`<TEAM>C` / `<TEAM>P`) sent by your CanSat. |
| Commands not received by ESP32 | Confirm your ESP32 firmware parses `CMD,<TEAM>C/P,<COMMAND>` terminated by `\r`. |
