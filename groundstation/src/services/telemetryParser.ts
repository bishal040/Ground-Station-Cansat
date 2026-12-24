import type {
  ContainerFlightState,
  ContainerTelemetry,
  MissionMode,
  PocketQubeTelemetry,
} from '../types/telemetry';

export type ParsedPacket =
  | { kind: 'CONTAINER'; packet: ContainerTelemetry }
  | { kind: 'POCKETQUBE'; packet: PocketQubeTelemetry }
  | { kind: 'REJECTED_TEAM'; rawId: string }
  | { kind: 'INVALID'; raw: string };

const VALID_CONTAINER_STATES: ContainerFlightState[] = [
  'LAUNCH_PAD',
  'ASCENT',
  'APOGEE',
  'PQ_RELEASE',
];

function parseMechState(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed.toLowerCase().startsWith('0x')) {
    return parseInt(trimmed, 16) || 0;
  }
  const asHex = parseInt(trimmed, 16);
  return Number.isNaN(asHex) ? 0 : asHex;
}

function wrap360(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

function shortestAngleDiff(targetDeg: number, currentDeg: number): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

export interface OrientationAngles {
  roll: number; // deg around +X (East)
  pitch: number; // deg around +Y (South)
  yaw: number; // deg around +Z (Nadir), 0° = Camera (-Y) due North, 90° = East
}

/**
 * Derives Roll (+X East), Pitch (+Y South), and Yaw (+Z Nadir, 0° = Camera -Y due North)
 * from PocketQube IMU sensors using exact tilt-compensated magnetometer heading +
 * complementary filter fusion with gyroscope rotation rates (ROT_RATE_X/Y/Z).
 *
 * Right-handed CanSat 2027 body frame:
 *   +X = Roll  (East when level & camera due North)
 *   +Y = Pitch (South when level & camera due North)
 *   +Z = Yaw   (Down / Nadir toward Earth)
 *   -Y = Camera boresight (due North at Yaw = 0°)
 */
export function deriveOrientationFromIMU(
  ax: number,
  ay: number,
  az: number,
  mx: number,
  my: number,
  mz: number,
  gyro?: { gx: number; gy: number; gz: number; dt: number },
  prev?: OrientationAngles | null,
  alpha = 0.85
): OrientationAngles {
  // 1. Instantaneous Roll & Pitch from Accelerometer (gravity along +Z at level rest)
  const rollRad = Math.atan2(ay, az);
  const pitchRad = Math.atan2(-ax, Math.sqrt(ay * ay + az * az));

  const rollAcc = (rollRad * 180) / Math.PI;
  const pitchAcc = (pitchRad * 180) / Math.PI;

  // 2. Exact Tilt-Compensated Magnetic Heading: v_level = Ry(pitch) * Rx(roll) * m_body
  //    In (X=East, Y=South, Z=Down), Earth horizontal North vector is along -Y at Yaw=0°.
  //    Clockwise yaw ψ around +Z Nadir gives: xh = +Bh*sin(ψ), yh = -Bh*cos(ψ) => ψ = atan2(xh, -yh).
  const cosR = Math.cos(rollRad);
  const sinR = Math.sin(rollRad);
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);

  const xh = mx * cosP + my * sinR * sinP + mz * cosR * sinP;
  const yh = my * cosR - mz * sinR;
  const yawMag = wrap360((Math.atan2(xh, -yh) * 180) / Math.PI);

  // 3. Complementary Filter Fusion with Gyroscope (when valid dt & previous attitude exist)
  if (prev && gyro && gyro.dt > 0 && gyro.dt <= 2.0) {
    const rollFused = alpha * (prev.roll + gyro.gx * gyro.dt) + (1 - alpha) * rollAcc;
    const pitchFused = alpha * (prev.pitch + gyro.gy * gyro.dt) + (1 - alpha) * pitchAcc;
    const yawGyro = wrap360(prev.yaw + gyro.gz * gyro.dt);
    const yawFused = wrap360(yawGyro + (1 - alpha) * shortestAngleDiff(yawMag, yawGyro));

    return {
      roll: Number(rollFused.toFixed(1)),
      pitch: Number(pitchFused.toFixed(1)),
      yaw: Number(yawFused.toFixed(1)),
    };
  }

  return {
    roll: Number(rollAcc.toFixed(1)),
    pitch: Number(pitchAcc.toFixed(1)),
    yaw: Number(yawMag.toFixed(1)),
  };
}

/**
 * Parses a single CSV telemetry line coming from the ESP-NOW ground station receiver over USB Serial.
 * Enforces X4 team ID filtering when strictTeamFilter is enabled.
 */
export function parseTelemetryLine(
  line: string,
  teamId: string,
  strictTeamFilter: boolean,
  prevContainer: ContainerTelemetry | null,
  prevPq: PocketQubeTelemetry | null,
  gsContainerRxCount: number,
  gsPqRxCount: number
): ParsedPacket {
  const cleaned = line.trim();
  if (!cleaned || cleaned.startsWith('#') || cleaned.startsWith('ID,')) {
    return { kind: 'INVALID', raw: line };
  }

  const parts = cleaned.split(',').map((s) => s.trim());
  const id = parts[0] || '';
  const expectedC = `${teamId}C`;
  const expectedP = `${teamId}P`;

  if (strictTeamFilter && id !== expectedC && id !== expectedP) {
    return { kind: 'REJECTED_TEAM', rawId: id };
  }

  const now = Date.now();

  // Container packet: 13 fields
  if (id.endsWith('C') && parts.length >= 13) {
    const mode: MissionMode = parts[4] === 'S' ? 'S' : 'F';
    const alt = parseFloat(parts[5]) || 0;
    const missionTime = parseFloat(parts[1]) || 0;
    const rawState = parts[11] as ContainerFlightState;
    const state: ContainerFlightState = VALID_CONTAINER_STATES.includes(rawState)
      ? rawState
      : 'LAUNCH_PAD';

    let descentRate = 0;
    if (prevContainer && missionTime > prevContainer.MISSION_TIME) {
      const dt = missionTime - prevContainer.MISSION_TIME;
      descentRate = (prevContainer.ALTITUDE - alt) / dt;
    }

    return {
      kind: 'CONTAINER',
      packet: {
        ID: id,
        MISSION_TIME: missionTime,
        PACKET_COUNT: parseInt(parts[2], 10) || 0,
        COMMAND_COUNT: parseInt(parts[3], 10) || 0,
        MODE: mode,
        ALTITUDE: alt,
        PRESSURE: parseFloat(parts[6]) || 101325,
        TEMPERATURE: parseFloat(parts[7]) || 20,
        BATT_V: parseFloat(parts[8]) || 0,
        BATT_I: parseFloat(parts[9]) || 0,
        MECH_STATE: parseMechState(parts[10]),
        STATE: state,
        CMD_ECHO: parts[12] || 'NONE',
        _receivedAt: now,
        _gsRxCount: gsContainerRxCount + 1,
        _descentRate: Number(descentRate.toFixed(2)),
      },
    };
  }

  // PocketQube packet: 29 or 30 fields
  if (id.endsWith('P') && parts.length >= 29) {
    const mode: MissionMode = parts[1] === 'S' ? 'S' : 'F';
    const missionTime = parseFloat(parts[2]) || 0;
    const alt = parseFloat(parts[5]) || 0;

    const gx = parseFloat(parts[15]) || 0;
    const gy = parseFloat(parts[16]) || 0;
    const gz = parseFloat(parts[17]) || 0;
    const ax = parseFloat(parts[18]) || 0;
    const ay = parseFloat(parts[19]) || 0;
    const az = parseFloat(parts[20]) || 9.81;
    const mx = parseFloat(parts[21]) || 0;
    const my = parseFloat(parts[22]) || 0;
    const mz = parseFloat(parts[23]) || 0;

    const dt =
      prevPq && missionTime > prevPq.MISSION_TIME
        ? missionTime - prevPq.MISSION_TIME
        : 0;

    const orientation = deriveOrientationFromIMU(
      ax,
      ay,
      az,
      mx,
      my,
      mz,
      dt > 0 ? { gx, gy, gz, dt } : undefined,
      prevPq ? { roll: prevPq._roll, pitch: prevPq._pitch, yaw: prevPq._yaw } : null
    );

    let descentRate = 0;
    if (prevPq && dt > 0) {
      descentRate = (prevPq.ALTITUDE - alt) / dt;
    }

    return {
      kind: 'POCKETQUBE',
      packet: {
        ID: id,
        MODE: mode,
        MISSION_TIME: missionTime,
        PACKET_COUNT: parseInt(parts[3], 10) || 0,
        COMMAND_COUNT: parseInt(parts[4], 10) || 0,
        ALTITUDE: alt,
        TEMPERATURE: parseFloat(parts[6]) || 20,
        PRESSURE: parseFloat(parts[7]) || 101325,
        VOLTAGE: parseFloat(parts[8]) || 0,
        CURRENT: parseFloat(parts[9]) || 0,
        GNSS_TIME: parts[10] || '00:00:00',
        GNSS_ALTITUDE: parseFloat(parts[11]) || 0,
        GNSS_LATITUDE: parseFloat(parts[12]) || 0,
        GNSS_LONGITUDE: parseFloat(parts[13]) || 0,
        GNSS_SATS: parseInt(parts[14], 10) || 0,
        ROT_RATE_X: gx,
        ROT_RATE_Y: gy,
        ROT_RATE_Z: gz,
        ACCEL_X: ax,
        ACCEL_Y: ay,
        ACCEL_Z: az,
        MAG_X: mx,
        MAG_Y: my,
        MAG_Z: mz,
        SOLAR_1: parseFloat(parts[24]) || 0,
        SOLAR_2: parseFloat(parts[25]) || 0,
        MECH_STATE: parseMechState(parts[26]),
        CMD_ECHO: parts[27] || 'NONE',
        IMAGE_STABILIZATION: parts[28] || 'LOCK_0.0',
        SCIENCE_EXP: parts[29],
        _receivedAt: now,
        _gsRxCount: gsPqRxCount + 1,
        _descentRate: Number(descentRate.toFixed(2)),
        _roll: orientation.roll,
        _pitch: orientation.pitch,
        _yaw: orientation.yaw,
      },
    };
  }

  return { kind: 'INVALID', raw: line };
}
