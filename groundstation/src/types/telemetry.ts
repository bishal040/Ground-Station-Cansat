export type MissionMode = 'F' | 'S';

export type ContainerFlightState =
  | 'LAUNCH_PAD'
  | 'ASCENT'
  | 'APOGEE'
  | 'PQ_RELEASE';

export interface ContainerTelemetry {
  // Exact CanSat 2027 Container CSV fields (CTR14-CTR22)
  ID: string;
  MISSION_TIME: number; // seconds, 1ms resolution
  PACKET_COUNT: number;
  COMMAND_COUNT: number;
  MODE: MissionMode;
  ALTITUDE: number; // meters, 0.1m
  PRESSURE: number; // Pascals, 1 Pa
  TEMPERATURE: number; // °C, 0.1 °C
  BATT_V: number; // Volts, 0.01 V (Note A safe resolution)
  BATT_I: number; // mA, 1 mA
  MECH_STATE: number; // Bit 0 = deploy mech activated, Bit 1 = PQ released
  STATE: ContainerFlightState;
  CMD_ECHO: string; // no commas

  // Ground-station computed metadata (not written to CSV)
  _receivedAt: number;
  _gsRxCount: number; // GS11 separate received packet counter
  _descentRate: number; // m/s (positive = descending)
}

export interface PocketQubeTelemetry {
  // Exact CanSat 2027 PocketQube CSV fields (PQ19-PQ35, C5)
  ID: string;
  MODE: MissionMode;
  MISSION_TIME: number; // seconds, 1ms resolution
  PACKET_COUNT: number;
  COMMAND_COUNT: number;
  ALTITUDE: number; // meters, 0.1m
  TEMPERATURE: number; // °C, 0.1 °C
  PRESSURE: number; // Pa, 1 Pa
  VOLTAGE: number; // Volts, 0.01 V
  CURRENT: number; // mA, 1 mA
  GNSS_TIME: string;
  GNSS_ALTITUDE: number; // m
  GNSS_LATITUDE: number; // deg
  GNSS_LONGITUDE: number; // deg
  GNSS_SATS: number;
  ROT_RATE_X: number; // deg/s, 0.1
  ROT_RATE_Y: number; // deg/s, 0.1
  ROT_RATE_Z: number; // deg/s, 0.1
  ACCEL_X: number; // m/s^2, 0.001
  ACCEL_Y: number; // m/s^2, 0.001
  ACCEL_Z: number; // m/s^2, 0.001
  MAG_X: number; // mG, 1 mG
  MAG_Y: number; // mG, 1 mG
  MAG_Z: number; // mG, 1 mG
  SOLAR_1: number; // V, 0.01 V
  SOLAR_2: number; // V, 0.01 V
  MECH_STATE: number; // Bit 0=Solar1, Bit 1=Solar2, Bit 2=Boom, Bit 3=CamRec
  CMD_ECHO: string; // no commas
  IMAGE_STABILIZATION: string; // team control-loop data, no commas
  SCIENCE_EXP?: string; // optional bonus objective appended at end

  // Ground-station computed metadata (not written to CSV)
  _receivedAt: number;
  _gsRxCount: number; // GS11
  _descentRate: number; // m/s (positive = descending)
  _roll: number; // deg (+X East)
  _pitch: number; // deg (+Y South)
  _yaw: number; // deg (+Z Nadir, 0 = Camera due North -Y)
}

export interface RadioConfig {
  teamId: string; // 4-digit team ID e.g. "1001"
  channel: number; // ESP-NOW Wi-Fi channel 1-13 (X2)
  gsMac: string; // Ground station MAC (X3)
  containerMac: string; // Container peer MAC (X3)
  pqMac: string; // PocketQube peer MAC (X3)
  strictTeamFilter: boolean; // X4 filter by team ID
  includeScienceExp: boolean; // Append SCIENCE_EXP column in PQ CSV
  backupRadioEnabled: boolean; // Optional XBee
  backupRadioBand: '2.4 GHz' | '900 MHz';
}

export type CommandTarget = 'CONTAINER' | 'POCKETQUBE' | 'BOTH';

export interface CommandLogEntry {
  id: string;
  timestamp: string;
  target: CommandTarget;
  targetId: string;
  command: string;
  status: 'SENT' | 'ACKED' | 'FAILED';
  note?: string;
}

export type LinkSource = 'SIMULATOR' | 'SERIAL';

export interface SimProfilePoint {
  step: number;
  pressurePa: number;
  estAltitudeM: number;
}

export interface SimModeState {
  enabled: boolean; // Step 1: SIM ENABLE sent
  activated: boolean; // Step 2: SIM ACTIVATE sent (F6 / GS16)
  running: boolean; // Actively streaming SIMP at 1 Hz
  profileName: string;
  profile: SimProfilePoint[];
  currentIndex: number;
  lastSentPressure: number | null;
}
