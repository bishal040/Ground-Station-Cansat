# CanSat 2027 — PocketQube & Container Ground Station

A sunlight-readable (GS12), competition-grade Ground Station web application built for the **CanSat 2027 (PocketQube)** mission.

## Features
- **Dual-Node Real-Time Telemetry**: Simultaneous monitoring of **Container (`<TEAM>C`, 4 Hz → 1 Hz)** and **PocketQube (`<TEAM>P`, 4 Hz)**.
- **GS12 Sunlight-Readable UI**: High-contrast dark-on-light default theme, bold plot traces and axes, tabular monospace readouts, plus a Lab Dark toggle.
- **All Required Real-Time Plots (GS2–GS5)**:
  - Container: Altitude, Temperature, Battery Current
  - PocketQube: Altitude (Baro + GNSS overlay), Temperature, Battery Voltage, Battery Current, Solar Panel Voltages (`SOLAR_1`, `SOLAR_2`), 3-Axis Orientation + 3D Attitude & Camera Heading (`-Y` North) visualizer, and offline-ready GPS Ground Track.
- **Mission Alarms & Link Watchdog**: Real-time monitoring of RF staleness (>3 s), Container & PocketQube descent rate specs (`10 ± 3 m/s` and `3–5 m/s`), Solar `+5s` deployment (`C6`), and `X6` unicast MAC compliance.
- **Command Console (GS6, GS17)**: Unicast commands for Container (`SET_TIME`, `CAL`, guarded `ARM`, `MEC_DEPLOY`, guarded `MEC_RELEASE`) and PocketQube (`DEPLOY_BOOM`, `VIDEO_ON/OFF`, `MEC_SOLAR1/2`, degree-controlled `ROTATE_CAM`).
- **Simulation Mode (GS7, GS8, GS16, F4–F6)**: Protected two-step `SIM ENABLE` → `SIM ACTIVATE`, judge pressure-profile `.csv`/`.txt` uploader, and 1 Hz `SIMP` uplink streamer.
- **Crash-Safe IndexedDB Logging & GS13 USB CSV Export**: Auto-persists flight sessions locally and exports exact ASCII CSV files (`Flight_<TEAM>C.csv` and `Flight_<TEAM>P.csv`) with `\r` line termination.
- **Hardware & Simulation Links**: Connects directly to an ESP32 ESP-NOW receiver via **Web Serial API**, or runs a built-in 670 m AGL CanSat 2027 physics flight simulator.

## Quick Start

```bash
cd groundstation
npm install
npm run dev
```

Open `http://localhost:5173/` and click **Launch Demo Flight** to run a full simulated mission, or switch to **USB Serial** to connect your ESP32 ESP-NOW ground station transceiver.
