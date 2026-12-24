# ESP32 Ground Station ESP-NOW Bridge (`esp32_gs_bridge/`)

Hardware transceiver firmware for the **CanSat 2027 (PocketQube)** Ground Station. Bridges unicast **ESP-NOW** packets between your **Container (`<TEAM>C`)**, **PocketQube (`<TEAM>P`)**, and the `groundstation/` web app over USB Serial.

## Radio Requirements Enforced
- **X1:** Uses ESP-NOW protocol (`WIFI_STA`, `WIFI_PS_NONE`).
- **X2:** Locks Wi-Fi channel to `ESPNOW_CHANNEL` before launch.
- **X3:** Prints `# GS_MAC=...` on boot so you can record it in your Mission Operations Manual and flash it onto Container & PocketQube.
- **X4:** Strictly filters incoming ESP-NOW frames by `CONTAINER_MAC` and `POCKETQUBE_MAC` (foreign team radios are dropped).
- **X5:** Only transmits commands addressed to `<TEAM>C` or `<TEAM>P` to their exact unicast peer MACs.
- **X6:** Blocks broadcast address (`FF:FF:FF:FF:FF:FF`) at peer registration and transmit time.

## Setup & Flashing (Arduino IDE)
1. Open `esp32_gs_bridge/esp32_gs_bridge.ino` in **Arduino IDE** (supports both ESP32 Core v2.x and v3.x).
2. Update the 4 constants at the top of the file:
   - `TEAM_ID` — your 4-digit team number (e.g., `"1001"`)
   - `ESPNOW_CHANNEL` — your organizer-assigned Wi-Fi channel (`1`–`13`)
   - `CONTAINER_MAC` — your Container ESP32's STA MAC address
   - `POCKETQUBE_MAC` — your PocketQube ESP32's STA MAC address
3. Select your ESP32 board and USB port, then click **Upload**.
4. Open Serial Monitor at `115200` baud once to copy `# GS_MAC=...` for your flight nodes, then **close Serial Monitor**.
5. Open `groundstation/` in Chrome/Edge, switch **`Sim` → `USB`**, select **`115200`**, and click **`Connect`**.
