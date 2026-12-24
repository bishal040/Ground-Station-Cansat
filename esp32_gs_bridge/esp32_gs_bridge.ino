/**
 * ============================================================================
 * CanSat 2027 (PocketQube) — ESP32 Ground Station ESP-NOW USB Bridge
 * ============================================================================
 * Compliance:
 *   X1 : ESP-NOW protocol
 *   X2 : Organizer-assigned fixed Wi-Fi channel (set before launch site)
 *   X3 : Container & PocketQube use this Ground Station's STA MAC as peer
 *   X4 : Strict source-MAC filtering (drops all foreign team radios)
 *   X5 : Unicast commands addressed strictly to <TEAM>C or <TEAM>P peer MAC
 *   X6 : Zero broadcast addresses (compile-time & runtime guard against FF:FF..)
 *
 * USB Serial Protocol (matches groundstation/src/services/serialLink.ts):
 *   ESP32 -> PC : Raw ASCII CSV telemetry lines (Container 13 cols / PQ 29-30 cols)
 *                 terminated by '\n' (comments start with '#' and are ignored by GCS)
 *   PC -> ESP32 : "CMD,<TEAM>C,<COMMAND>\r" or "CMD,<TEAM>P,<COMMAND>\r"
 * ============================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>

// ============================================================================
// 1. TEAM CONFIGURATION — UPDATE BEFORE FRR & LAUNCH
// ============================================================================
static const char* TEAM_ID = "1001";      // Your 4-digit CanSat Team ID
static const uint8_t ESPNOW_CHANNEL = 6;  // X2: Organizer-assigned channel (1-13)
static const uint32_t SERIAL_BAUD = 115200;

// X3 / X4 / X5 / X6: Unicast peer MAC addresses (NEVER FF:FF:FF:FF:FF:FF)
static uint8_t CONTAINER_MAC[6]  = {0xA4, 0xCF, 0x12, 0x8B, 0x31, 0x02};
static uint8_t POCKETQUBE_MAC[6] = {0xA4, 0xCF, 0x12, 0x8B, 0x31, 0x03};

// ESP-NOW v1 max payload is 250 bytes (fits 13-col Container & 30-col PQ CSV)
static constexpr size_t MAX_PACKET_BYTES = 250;
static constexpr size_t RX_QUEUE_DEPTH = 32;

struct RxMessage {
  uint8_t len;
  char payload[MAX_PACKET_BYTES + 1];
};

static QueueHandle_t rxQueue = nullptr;
static char serialLineBuf[MAX_PACKET_BYTES + 1];
static size_t serialLineLen = 0;

// ============================================================================
// 2. MAC VALIDATION HELPERS (X4, X6)
// ============================================================================
static bool isBroadcastMac(const uint8_t mac[6]) {
  for (int i = 0; i < 6; i++) {
    if (mac[i] != 0xFF) return false;
  }
  return true;
}

static bool macEquals(const uint8_t a[6], const uint8_t b[6]) {
  return memcmp(a, b, 6) == 0;
}

static bool isAuthorizedTeamMac(const uint8_t mac[6]) {
  return macEquals(mac, CONTAINER_MAC) || macEquals(mac, POCKETQUBE_MAC);
}

// ============================================================================
// 3. ESP-NOW CALLBACKS (Supports both Arduino-ESP32 v2.x and v3.x)
// ============================================================================
static void handleIncomingEspNow(const uint8_t* srcMac, const uint8_t* data, int len) {
  if (!srcMac || !data || len <= 0) return;

  // X4: Strictly accept ONLY our team's Container and PocketQube MACs
  if (!isAuthorizedTeamMac(srcMac)) {
    return;
  }

  RxMessage msg;
  const size_t copyLen = (len > static_cast<int>(MAX_PACKET_BYTES))
                             ? MAX_PACKET_BYTES
                             : static_cast<size_t>(len);
  memcpy(msg.payload, data, copyLen);
  msg.payload[copyLen] = '\0';
  msg.len = static_cast<uint8_t>(copyLen);

  // Strip trailing CR/LF so loop() emits a single clean line
  while (msg.len > 0 &&
         (msg.payload[msg.len - 1] == '\r' || msg.payload[msg.len - 1] == '\n')) {
    msg.payload[--msg.len] = '\0';
  }

  if (msg.len > 0 && rxQueue != nullptr) {
    xQueueSend(rxQueue, &msg, 0);
  }
}

#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
static void onEspNowRecv(const esp_now_recv_info_t* recvInfo, const uint8_t* data, int len) {
  if (!recvInfo) return;
  handleIncomingEspNow(recvInfo->src_addr, data, len);
}
#else
static void onEspNowRecv(const uint8_t* srcMac, const uint8_t* data, int len) {
  handleIncomingEspNow(srcMac, data, len);
}
#endif

static void onEspNowSent(const uint8_t* macAddr, esp_now_send_status_t status) {
  (void)macAddr;
  if (status != ESP_NOW_SEND_SUCCESS) {
    // Comment lines starting with '#' are safely ignored by telemetryParser.ts
    Serial.println("# WARN: ESP-NOW unicast TX delivery failed");
  }
}

// ============================================================================
// 4. UNICAST COMMAND DISPATCHER (PC USB Serial -> ESP-NOW)
// ============================================================================
static void processUsbCommandLine(const char* line) {
  // Expected format from groundstation/App.tsx: "CMD,<TEAM>C,<COMMAND>"
  if (strncmp(line, "CMD,", 4) != 0) {
    return;
  }

  const char* targetStart = line + 4;
  const char* comma = strchr(targetStart, ',');
  if (!comma) return;

  const size_t targetLen = static_cast<size_t>(comma - targetStart);
  const char* cmdPayload = comma + 1;
  const size_t cmdLen = strlen(cmdPayload);
  if (cmdLen == 0 || cmdLen > MAX_PACKET_BYTES) return;

  String expectedC = String(TEAM_ID) + "C";
  String expectedP = String(TEAM_ID) + "P";

  const uint8_t* destMac = nullptr;
  if (targetLen == expectedC.length() &&
      strncmp(targetStart, expectedC.c_str(), targetLen) == 0) {
    destMac = CONTAINER_MAC;
  } else if (targetLen == expectedP.length() &&
             strncmp(targetStart, expectedP.c_str(), targetLen) == 0) {
    destMac = POCKETQUBE_MAC;
  } else {
    // X5: Reject commands addressed to any other team or unknown node
    Serial.println("# REJECTED: Command target does not match team Container/PQ");
    return;
  }

  // X6: Final runtime check against broadcast MAC
  if (isBroadcastMac(destMac)) {
    Serial.println("# BLOCKED: X6 broadcast MAC prohibited");
    return;
  }

  // Forward the raw command string (e.g. "CAL", "SIM_ENABLE", "SIMP_101325")
  esp_err_t res = esp_now_send(
      destMac,
      reinterpret_cast<const uint8_t*>(cmdPayload),
      cmdLen);

  if (res != ESP_OK) {
    Serial.printf("# ERR: esp_now_send failed (code=%d)\n", static_cast<int>(res));
  }
}

static bool registerPeer(const uint8_t peerMac[6], const char* label) {
  if (isBroadcastMac(peerMac)) {
    Serial.printf("# FATAL X6: %s MAC cannot be broadcast FF:FF:FF:FF:FF:FF\n", label);
    return false;
  }
  esp_now_peer_info_t peerInfo = {};
  memcpy(peerInfo.peer_addr, peerMac, 6);
  peerInfo.channel = ESPNOW_CHANNEL;
  peerInfo.encrypt = false;

  if (esp_now_is_peer_exist(peerMac)) {
    esp_now_del_peer(peerMac);
  }
  if (esp_now_add_peer(&peerInfo) != ESP_OK) {
    Serial.printf("# ERR: Failed to add %s peer\n", label);
    return false;
  }
  return true;
}

// ============================================================================
// 5. SETUP & MAIN LOOP
// ============================================================================
void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(300);

  rxQueue = xQueueCreate(RX_QUEUE_DEPTH, sizeof(RxMessage));

  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  esp_wifi_set_ps(WIFI_PS_NONE);

  // X2: Lock radio to organizer-assigned channel
  esp_wifi_set_promiscuous(true);
  esp_wifi_set_channel(ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);
  esp_wifi_set_promiscuous(false);

  Serial.println("# ===========================================");
  Serial.println("# CanSat 2027 ESP32 Ground Station Bridge");
  Serial.printf("# TEAM_ID=%s  CHANNEL=%u\n", TEAM_ID, ESPNOW_CHANNEL);
  Serial.print("# GS_MAC=");
  Serial.println(WiFi.macAddress());
  Serial.println("# ===========================================");

  if (esp_now_init() != ESP_OK) {
    Serial.println("# FATAL: esp_now_init() failed");
    return;
  }

  esp_now_register_recv_cb(onEspNowRecv);
  esp_now_register_send_cb(onEspNowSent);

  registerPeer(CONTAINER_MAC, "CONTAINER");
  registerPeer(POCKETQUBE_MAC, "POCKETQUBE");
  Serial.println("# READY: Listening for 4Hz Container & PocketQube telemetry");
}

void loop() {
  // 1. Drain all queued incoming ESP-NOW telemetry packets to USB Serial
  RxMessage msg;
  while (rxQueue != nullptr && xQueueReceive(rxQueue, &msg, 0) == pdTRUE) {
    Serial.println(msg.payload);
  }

  // 2. Read outgoing unicast commands from PC USB Serial (CR or LF terminated)
  while (Serial.available() > 0) {
    char c = static_cast<char>(Serial.read());
    if (c == '\r' || c == '\n') {
      if (serialLineLen > 0) {
        serialLineBuf[serialLineLen] = '\0';
        processUsbCommandLine(serialLineBuf);
        serialLineLen = 0;
      }
    } else if (serialLineLen < MAX_PACKET_BYTES) {
      serialLineBuf[serialLineLen++] = c;
    }
  }
}
