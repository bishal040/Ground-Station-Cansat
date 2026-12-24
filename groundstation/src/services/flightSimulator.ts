import type {
  ContainerFlightState,
  ContainerTelemetry,
  MissionMode,
  PocketQubeTelemetry,
  SimProfilePoint,
} from '../types/telemetry';

const SEA_LEVEL_PA = 101325;

export function altitudeToPressure(altM: number, groundPa = SEA_LEVEL_PA): number {
  return groundPa * Math.pow(1 - (2.25577e-5 * altM), 5.25588);
}

export function pressureToAltitude(pressurePa: number, groundPa = SEA_LEVEL_PA): number {
  if (pressurePa <= 0) return 0;
  return 44330 * (1 - Math.pow(pressurePa / groundPa, 1 / 5.25588));
}

/**
 * Generates a standard CanSat 2027 670 m AGL pressure profile (1 Hz) for Simulation Mode (GS7/GS8).
 */
export function generateDefaultPressureProfile(): SimProfilePoint[] {
  const points: SimProfilePoint[] = [];
  const totalSeconds = 110;
  let step = 0;

  for (let t = 0; t <= totalSeconds; t++) {
    let alt = 0;
    if (t < 8) {
      alt = 0; // Launch pad
    } else if (t < 24) {
      // Smooth ascent to 670 m
      const p = (t - 8) / 16;
      alt = 670 * Math.sin((p * Math.PI) / 2);
    } else if (t < 27) {
      // Apogee hover
      alt = 670 - (t - 24) * 2;
    } else {
      // Descent ~8 m/s
      alt = Math.max(0, 664 - (t - 27) * 8.2);
    }
    const pressurePa = Math.round(altitudeToPressure(alt));
    points.push({
      step: step++,
      pressurePa,
      estAltitudeM: Number(alt.toFixed(1)),
    });
  }
  return points;
}

/**
 * Parses a judge-provided pressure profile file (CSV or TXT with pressures in Pa).
 */
export function parsePressureProfileFile(text: string): SimProfilePoint[] {
  const lines = text.split(/\r?\n/);
  const points: SimProfilePoint[] = [];
  let step = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    // Match either plain number (e.g. "101325") or "CMD,1000,SIMP,101325" or "101325,..."
    const tokens = line.split(/[,\s;]+/);
    let foundPa: number | null = null;
    for (let i = tokens.length - 1; i >= 0; i--) {
      const n = Number(tokens[i]);
      if (!Number.isNaN(n) && n >= 50000 && n <= 120000) {
        foundPa = n;
        break;
      }
    }
    if (foundPa !== null) {
      points.push({
        step: step++,
        pressurePa: Math.round(foundPa),
        estAltitudeM: Number(pressureToAltitude(foundPa).toFixed(1)),
      });
    }
  }
  return points;
}

export interface SimulatorCallbacks {
  onContainerPacket: (pkt: ContainerTelemetry) => void;
  onPqPacket: (pkt: PocketQubeTelemetry) => void;
}

/**
 * High-fidelity CanSat 2027 physics + protocol simulator.
 * Runs at 4 Hz tick (250 ms) and enforces exact rate behaviors:
 * - Container: 4 Hz -> drops to 1 Hz 5s after PQ release -> stops on landing
 * - PocketQube: OFF until release -> powers on at 90% peak altitude -> 4 Hz
 * - Solar panels deploy automatically 5s after PQ power-on (C6)
 */
export class CanSatFlightSimulator {
  private timer: number | null = null;
  private teamId: string;
  private callbacks: SimulatorCallbacks;

  // Container state
  private cTime = 0;
  private cPacketCount = 0;
  private cGsRxCount = 0;
  private cCmdCount = 0;
  private cMode: MissionMode = 'F';
  private cSimEnabled = false;
  private cArmed = false;
  private cAlt = 0;
  private cPeakAlt = 0;
  private cPressure = SEA_LEVEL_PA;
  private cTemp = 24.2;
  private cBattV = 8.32;
  private cBattI = 185;
  private cMechState = 0x00;
  private cState: ContainerFlightState = 'LAUNCH_PAD';
  private cCmdEcho = 'BOOT_OK';
  private cSimPressurePa: number | null = null;
  private cReleaseTime: number | null = null;
  private cLanded = false;
  private cTickCounter = 0;

  // Flight script phase
  private flightLaunched = false;
  private flightClock = 0;

  // PocketQube state
  private pqPowered = false;
  private pqTime = 0;
  private pqPacketCount = 0;
  private pqGsRxCount = 0;
  private pqCmdCount = 0;
  private pqMode: MissionMode = 'F';
  private pqSimEnabled = false;
  private pqAlt = 0;
  private pqPressure = SEA_LEVEL_PA;
  private pqTemp = 23.8;
  private pqBattV = 4.18;
  private pqBattI = 210;
  private pqMechState = 0x00;
  private pqCmdEcho = 'PQ_BOOT';
  private pqSimPressurePa: number | null = null;
  private pqTargetYaw = 0; // Due North (-Y)
  private pqCurrentYaw = 18;
  private pqLat = 37.229573; // Virginia Tech / launch field sample
  private pqLon = -80.413939;
  private pqLanded = false;

  constructor(teamId: string, callbacks: SimulatorCallbacks) {
    this.teamId = teamId;
    this.callbacks = callbacks;
  }

  setTeamId(teamId: string) {
    this.teamId = teamId;
  }

  start() {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => this.tick(), 250); // 4 Hz
  }

  stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  reset() {
    this.cTime = 0;
    this.cPacketCount = 0;
    this.cGsRxCount = 0;
    this.cCmdCount = 0;
    this.cMode = 'F';
    this.cSimEnabled = false;
    this.cArmed = false;
    this.cAlt = 0;
    this.cPeakAlt = 0;
    this.cPressure = SEA_LEVEL_PA;
    this.cTemp = 24.2;
    this.cBattV = 8.32;
    this.cBattI = 185;
    this.cMechState = 0x00;
    this.cState = 'LAUNCH_PAD';
    this.cCmdEcho = 'RESET_OK';
    this.cSimPressurePa = null;
    this.cReleaseTime = null;
    this.cLanded = false;
    this.cTickCounter = 0;

    this.flightLaunched = false;
    this.flightClock = 0;

    this.pqPowered = false;
    this.pqTime = 0;
    this.pqPacketCount = 0;
    this.pqGsRxCount = 0;
    this.pqCmdCount = 0;
    this.pqMode = 'F';
    this.pqSimEnabled = false;
    this.pqAlt = 0;
    this.pqPressure = SEA_LEVEL_PA;
    this.pqTemp = 23.8;
    this.pqBattV = 4.18;
    this.pqBattI = 210;
    this.pqMechState = 0x00;
    this.pqCmdEcho = 'PQ_BOOT';
    this.pqSimPressurePa = null;
    this.pqTargetYaw = 0;
    this.pqCurrentYaw = 18;
    this.pqLat = 37.229573;
    this.pqLon = -80.413939;
    this.pqLanded = false;
  }

  triggerLaunch() {
    if (this.cLanded) this.reset();
    this.cArmed = true;
    this.flightLaunched = true;
    this.flightClock = 0;
    this.cState = 'ASCENT';
    this.cCmdEcho = 'LAUNCH_DETECT';
  }

  /**
   * Handle ground-station commands addressed to Container or PocketQube.
   */
  handleCommand(target: 'CONTAINER' | 'POCKETQUBE' | 'BOTH', rawCmd: string) {
    const cmd = rawCmd.trim().toUpperCase().replace(/,/g, '_');

    const applyContainer = () => {
      this.cCmdCount += 1;
      this.cCmdEcho = cmd;

      if (cmd === 'CAL') {
        this.cAlt = 0;
        this.cPressure = SEA_LEVEL_PA;
      } else if (cmd === 'ARM') {
        this.cArmed = true;
      } else if (cmd.startsWith('SET_TIME')) {
        // UTC synced
      } else if (cmd === 'SIM_ENABLE' || cmd === 'SIM ENABLE') {
        this.cSimEnabled = true;
      } else if (cmd === 'SIM_ACTIVATE' || cmd === 'SIM ACTIVATE') {
        if (this.cSimEnabled) {
          this.cMode = 'S';
        }
      } else if (cmd === 'SIM_DISABLE' || cmd === 'SIM DISABLE') {
        this.cSimEnabled = false;
        this.cMode = 'F';
        this.cSimPressurePa = null;
      } else if (cmd.startsWith('SIMP')) {
        const val = parseFloat(cmd.replace(/[^0-9.]/g, ''));
        if (!Number.isNaN(val) && this.cMode === 'S') {
          this.cSimPressurePa = val;
        }
      } else if (cmd.includes('MEC') && cmd.includes('DEPLOY')) {
        this.cMechState |= 0x01;
      } else if (cmd.includes('MEC') && cmd.includes('RELEASE')) {
        this.cMechState |= 0x03;
        this.releasePocketQube();
      }
    };

    const applyPq = () => {
      // Allow commanding PQ even on bench/FRR or once powered
      if (!this.pqPowered && (cmd.includes('MEC') || cmd.includes('SIM') || cmd.includes('POWER'))) {
        this.pqPowered = true;
      }
      this.pqCmdCount += 1;
      this.pqCmdEcho = cmd;

      if (cmd === 'SIM_ENABLE' || cmd === 'SIM ENABLE') {
        this.pqSimEnabled = true;
      } else if (cmd === 'SIM_ACTIVATE' || cmd === 'SIM ACTIVATE') {
        if (this.pqSimEnabled) {
          this.pqMode = 'S';
        }
      } else if (cmd === 'SIM_DISABLE' || cmd === 'SIM DISABLE') {
        this.pqSimEnabled = false;
        this.pqMode = 'F';
        this.pqSimPressurePa = null;
      } else if (cmd.startsWith('SIMP')) {
        const val = parseFloat(cmd.replace(/[^0-9.]/g, ''));
        if (!Number.isNaN(val) && this.pqMode === 'S') {
          this.pqSimPressurePa = val;
        }
      } else if (cmd.includes('BOOM')) {
        this.pqMechState |= 0x04; // Bit 2 = boom
      } else if (cmd.includes('VIDEO_ON') || cmd.includes('CAM_ON')) {
        this.pqMechState |= 0x08; // Bit 3 = camera recording
      } else if (cmd.includes('VIDEO_OFF') || cmd.includes('CAM_OFF')) {
        this.pqMechState &= ~0x08;
      } else if (cmd.includes('SOLAR1')) {
        this.pqMechState |= 0x01;
      } else if (cmd.includes('SOLAR2')) {
        this.pqMechState |= 0x02;
      } else if (cmd.startsWith('ROTATE_CAM')) {
        const match = cmd.match(/-?\d+/);
        if (match) {
          const delta = parseInt(match[0], 10);
          this.pqTargetYaw = (this.pqTargetYaw + delta + 360) % 360;
        }
      }
    };

    if (target === 'CONTAINER' || target === 'BOTH') applyContainer();
    if (target === 'POCKETQUBE' || target === 'BOTH') applyPq();
  }

  private releasePocketQube() {
    if (this.pqPowered) return;
    this.cState = 'PQ_RELEASE';
    this.cMechState |= 0x03; // Bit 0 deploy mech + Bit 1 PQ released
    this.cReleaseTime = this.cTime;
    this.pqPowered = true;
    this.pqTime = 0;
    this.pqAlt = this.cAlt;
    this.pqPressure = this.cPressure;
    this.pqMechState = 0x08; // Auto-start video per Note C (PQ16)
    this.pqCmdEcho = 'PQ_PWR_ON';
  }

  private tick() {
    const dt = 0.25;
    this.cTime += dt;
    this.cTickCounter += 1;

    const prevCAlt = this.cAlt;

    // Update Container physics
    if (this.cMode === 'S' && this.cSimPressurePa !== null) {
      this.cPressure = this.cSimPressurePa;
      this.cAlt = Math.max(0, pressureToAltitude(this.cPressure));
      if (this.cAlt > this.cPeakAlt) this.cPeakAlt = this.cAlt;
      if (this.cAlt > 15 && this.cState === 'LAUNCH_PAD') {
        this.cState = 'ASCENT';
      } else if (this.cState === 'ASCENT' && this.cAlt < this.cPeakAlt - 5) {
        this.cState = 'APOGEE';
      } else if (
        this.cState === 'APOGEE' &&
        this.cPeakAlt > 100 &&
        this.cAlt <= this.cPeakAlt * 0.9
      ) {
        this.releasePocketQube();
      }
    } else if (this.flightLaunched && !this.cLanded) {
      this.flightClock += dt;
      if (this.flightClock <= 14) {
        // Ascent to 672 m AGL
        const p = this.flightClock / 14;
        this.cAlt = 672 * Math.sin((p * Math.PI) / 2);
        this.cPeakAlt = Math.max(this.cPeakAlt, this.cAlt);
        this.cState = 'ASCENT';
      } else if (this.flightClock <= 16) {
        this.cState = 'APOGEE';
        this.cAlt = Math.max(0, this.cAlt - 1.2 * dt);
      } else {
        // Container descent ~10.2 m/s (CTR5: 10 ± 3 m/s)
        this.cAlt = Math.max(0, this.cAlt - 10.2 * dt);
        if (!this.pqPowered && this.cAlt <= this.cPeakAlt * 0.9) {
          this.releasePocketQube();
        }
        if (this.cAlt <= 0.2) {
          this.cAlt = 0;
          this.cLanded = true;
        }
      }
      this.cPressure = altitudeToPressure(this.cAlt) + (Math.random() - 0.5) * 4;
    } else {
      // Idle on pad
      this.cAlt = Math.max(0, (Math.random() - 0.5) * 0.2);
      this.cPressure = altitudeToPressure(this.cAlt) + (Math.random() - 0.5) * 3;
    }

    // Container thermal & power
    this.cTemp = 24.2 - this.cAlt * 0.0065 + (Math.random() - 0.5) * 0.15;
    this.cBattV = Math.max(7.2, this.cBattV - 0.0002);
    this.cBattI =
      (this.cState === 'PQ_RELEASE' ? 245 : 185) + (Math.random() - 0.5) * 12;

    // Rate check: Container transmits 4 Hz normally, drops to 1 Hz 5s after PQ release (CTR16), stops on landing
    const is1Hz =
      this.cReleaseTime !== null && this.cTime - this.cReleaseTime >= 5.0;
    const shouldEmitContainer =
      !this.cLanded && (!is1Hz || this.cTickCounter % 4 === 0);

    if (shouldEmitContainer) {
      this.cPacketCount += 1;
      this.cGsRxCount += 1;
      const cDescent = (prevCAlt - this.cAlt) / (is1Hz ? 1.0 : dt);

      this.callbacks.onContainerPacket({
        ID: `${this.teamId}C`,
        MISSION_TIME: Number(this.cTime.toFixed(3)),
        PACKET_COUNT: this.cPacketCount,
        COMMAND_COUNT: this.cCmdCount,
        MODE: this.cMode,
        ALTITUDE: Number(this.cAlt.toFixed(1)),
        PRESSURE: Math.round(this.cPressure),
        TEMPERATURE: Number(this.cTemp.toFixed(1)),
        BATT_V: Number(this.cBattV.toFixed(2)),
        BATT_I: Math.round(this.cBattI),
        MECH_STATE: this.cMechState,
        STATE: this.cState,
        CMD_ECHO: this.cCmdEcho,
        _receivedAt: Date.now(),
        _gsRxCount: this.cGsRxCount,
        _descentRate: Number(Math.max(-60, Math.min(40, cDescent)).toFixed(2)),
      });
    }

    // Update PocketQube (4 Hz once powered at release)
    if (this.pqPowered) {
      const prevPqAlt = this.pqAlt;
      this.pqTime += dt;

      // C6: Solar panels auto-deploy 5s after power-on
      if (this.pqTime >= 5.0 && (this.pqMechState & 0x03) !== 0x03) {
        this.pqMechState |= 0x03;
      }

      if (this.pqMode === 'S' && this.pqSimPressurePa !== null) {
        this.pqPressure = this.pqSimPressurePa;
        this.pqAlt = Math.max(0, pressureToAltitude(this.pqPressure));
      } else if (!this.pqLanded) {
        // C13: PQ descent rate 3-5 m/s (~4.1 m/s)
        this.pqAlt = Math.max(0, this.pqAlt - 4.1 * dt);
        this.pqPressure = altitudeToPressure(this.pqAlt) + (Math.random() - 0.5) * 3;
        if (this.pqAlt <= 0.1) {
          this.pqAlt = 0;
          this.pqLanded = true;
        }
      }

      // Smoothly converge camera yaw toward target yaw
      let diff = ((this.pqTargetYaw - this.pqCurrentYaw + 540) % 360) - 180;
      this.pqCurrentYaw = (this.pqCurrentYaw + diff * 0.14 + 360) % 360;

      const roll = this.pqLanded ? 1.2 : Math.sin(this.pqTime * 0.9) * 8.5;
      const pitch = this.pqLanded ? -0.8 : Math.cos(this.pqTime * 0.7) * 6.2;
      const yaw = this.pqCurrentYaw;

      // Drift GPS track slightly ESE while descending
      if (!this.pqLanded) {
        this.pqLat += 0.0000045 + (Math.random() - 0.5) * 0.000001;
        this.pqLon += 0.0000072 + (Math.random() - 0.5) * 0.000001;
      }

      const solar1Deployed = (this.pqMechState & 0x01) !== 0;
      const solar2Deployed = (this.pqMechState & 0x02) !== 0;
      const solar1V = solar1Deployed
        ? 5.24 + Math.sin(this.pqTime * 0.5) * 0.18
        : 0.08;
      const solar2V = solar2Deployed
        ? 5.18 + Math.cos(this.pqTime * 0.5) * 0.16
        : 0.06;

      this.pqTemp = 23.8 - this.pqAlt * 0.0065 + (Math.random() - 0.5) * 0.15;
      this.pqBattV = Math.max(3.6, this.pqBattV - 0.00015 + (solar1Deployed ? 0.0001 : 0));
      const camOn = (this.pqMechState & 0x08) !== 0;
      this.pqBattI = (camOn ? 325 : 215) + (Math.random() - 0.5) * 14;

      this.pqPacketCount += 1;
      this.pqGsRxCount += 1;
      const pqDescent = (prevPqAlt - this.pqAlt) / dt;

      const nowDate = new Date();
      const gnssTime = nowDate.toISOString().substring(11, 19);

      const yawRad = (yaw * Math.PI) / 180;
      const rollRad = (roll * Math.PI) / 180;
      const pitchRad = (pitch * Math.PI) / 180;

      this.callbacks.onPqPacket({
        ID: `${this.teamId}P`,
        MODE: this.pqMode,
        MISSION_TIME: Number(this.pqTime.toFixed(3)),
        PACKET_COUNT: this.pqPacketCount,
        COMMAND_COUNT: this.pqCmdCount,
        ALTITUDE: Number(this.pqAlt.toFixed(1)),
        TEMPERATURE: Number(this.pqTemp.toFixed(1)),
        PRESSURE: Math.round(this.pqPressure),
        VOLTAGE: Number(this.pqBattV.toFixed(2)),
        CURRENT: Math.round(this.pqBattI),
        GNSS_TIME: gnssTime,
        GNSS_ALTITUDE: Number((this.pqAlt + 632.0).toFixed(1)),
        GNSS_LATITUDE: Number(this.pqLat.toFixed(6)),
        GNSS_LONGITUDE: Number(this.pqLon.toFixed(6)),
        GNSS_SATS: this.pqTime < 2 ? 6 : 11,
        ROT_RATE_X: Number((Math.cos(this.pqTime * 0.9) * 5.2).toFixed(1)),
        ROT_RATE_Y: Number((-Math.sin(this.pqTime * 0.7) * 4.1).toFixed(1)),
        ROT_RATE_Z: Number((diff * 0.4).toFixed(1)),
        ACCEL_X: Number((-9.81 * Math.sin(pitchRad)).toFixed(3)),
        ACCEL_Y: Number((9.81 * Math.sin(rollRad) * Math.cos(pitchRad)).toFixed(3)),
        ACCEL_Z: Number((9.81 * Math.cos(rollRad) * Math.cos(pitchRad)).toFixed(3)),
        // CanSat 2027 right-handed (X=East, Y=South, Z=Down): North horizontal field is -Y at Yaw=0°
        MAG_X: Math.round(240 * Math.sin(yawRad)),
        MAG_Y: Math.round(-240 * Math.cos(yawRad)),
        MAG_Z: 410,
        SOLAR_1: Number(solar1V.toFixed(2)),
        SOLAR_2: Number(solar2V.toFixed(2)),
        MECH_STATE: this.pqMechState,
        CMD_ECHO: this.pqCmdEcho,
        IMAGE_STABILIZATION: `PID_ERR_${Math.abs(diff).toFixed(1)}DEG`,
        SCIENCE_EXP: `UV_${(2.4 + this.pqAlt * 0.002).toFixed(2)}`,
        _receivedAt: Date.now(),
        _gsRxCount: this.pqGsRxCount,
        _descentRate: Number(pqDescent.toFixed(2)),
        _roll: Number(roll.toFixed(1)),
        _pitch: Number(pitch.toFixed(1)),
        _yaw: Number(yaw.toFixed(1)),
      });
    }
  }
}
