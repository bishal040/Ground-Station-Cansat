import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CommandLogEntry,
  CommandTarget,
  ContainerTelemetry,
  LinkSource,
  PocketQubeTelemetry,
  RadioConfig,
  SimModeState,
  SimProfilePoint,
} from './types/telemetry';
import {
  CanSatFlightSimulator,
  generateDefaultPressureProfile,
} from './services/flightSimulator';
import { SerialLinkService } from './services/serialLink';
import { parseTelemetryLine } from './services/telemetryParser';
import { exportBothToDirectoryOrDownload, formatHexMech } from './services/csvExporter';
import {
  deleteSession,
  listSessions,
  loadSessionById,
  saveSessionSnapshot,
  SessionSummary,
} from './services/sessionStore';
import { ContainerDashboard } from './components/dashboard/ContainerDashboard';
import { PocketQubeDashboard } from './components/dashboard/PocketQubeDashboard';
import { MissionAlarmStrip } from './components/dashboard/MissionAlarmStrip';
import { TelemetryChart } from './components/charts/TelemetryChart';
import { CommandConsole } from './components/panels/CommandConsole';
import { SimulationPanel } from './components/panels/SimulationPanel';
import { RadioConfigPanel } from './components/panels/RadioConfigPanel';
import { MissionChecklistPanel } from './components/panels/MissionChecklistPanel';
import { LivePacketLog, RawLogLine } from './components/panels/LivePacketLog';
import {
  Rocket,
  Radio,
  Cpu,
  Terminal,
  Activity,
  Settings,
  ClipboardCheck,
  Sun,
  Moon,
  Usb,
  Download,
  RotateCcw,
  LayoutDashboard,
} from 'lucide-react';

type ActiveTab =
  | 'overview'
  | 'container'
  | 'pocketqube'
  | 'commands'
  | 'simulation'
  | 'radio'
  | 'checklist';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  // GS12 Default: Sunlight-readable high-contrast Light Theme
  const [darkTheme, setDarkTheme] = useState<boolean>(false);
  const [emaSmoothing, setEmaSmoothing] = useState<boolean>(false);
  const [windowSeconds, setWindowSeconds] = useState<number | null>(120);
  const [utcNow, setUtcNow] = useState<string>(() =>
    new Date().toISOString().substring(11, 19)
  );

  // Crash-safe IndexedDB flight session tracking
  const [sessionId, setSessionId] = useState<string>(() => `flight_${Date.now()}`);
  const [sessionCreatedAt, setSessionCreatedAt] = useState<string>(() =>
    new Date().toISOString()
  );
  const [savedSessions, setSavedSessions] = useState<SessionSummary[]>([]);

  // Stale link watchdog (> 3s without packet)
  const [cStale, setCStale] = useState<boolean>(false);
  const [pStale, setPStale] = useState<boolean>(false);

  // Live raw packet / event log (capped at 250 lines for UI speed)
  const [rawLog, setRawLog] = useState<RawLogLine[]>([]);

  // Radio & Team Config (X1-X6)
  const [radioConfig, setRadioConfig] = useState<RadioConfig>({
    teamId: '1001',
    channel: 6,
    gsMac: 'A4:CF:12:8B:31:01',
    containerMac: 'A4:CF:12:8B:31:02',
    pqMac: 'A4:CF:12:8B:31:03',
    strictTeamFilter: true,
    includeScienceExp: true,
    backupRadioEnabled: false,
    backupRadioBand: '900 MHz',
  });

  // Link source: Built-in Mission Simulator vs Real USB Web Serial
  const [linkSource, setLinkSource] = useState<LinkSource>('SIMULATOR');
  const [serialConnected, setSerialConnected] = useState<boolean>(false);
  const [baudRate, setBaudRate] = useState<number>(115200);
  const [serialError, setSerialError] = useState<string | null>(null);

  // Telemetry Buffers (full mission retained for GS13 CSV export)
  const [containerPackets, setContainerPackets] = useState<ContainerTelemetry[]>([]);
  const [pqPackets, setPqPackets] = useState<PocketQubeTelemetry[]>([]);
  const [rejectedForeignCount, setRejectedForeignCount] = useState<number>(0);

  // Live packet rates (Hz)
  const cRxTimestamps = useRef<number[]>([]);
  const pqRxTimestamps = useRef<number[]>([]);
  const [cRateHz, setCRateHz] = useState<number>(0);
  const [pqRateHz, setPqRateHz] = useState<number>(0);

  // Command Log
  const [commandLog, setCommandLog] = useState<CommandLogEntry[]>([]);

  // Simulation Mode State (GS7, GS8, GS16)
  const [simTarget, setSimTarget] = useState<CommandTarget>('BOTH');
  const [simState, setSimState] = useState<SimModeState>(() => ({
    enabled: false,
    activated: false,
    running: false,
    profileName: 'CanSat2027_670m_Standard_Profile.csv',
    profile: generateDefaultPressureProfile(),
    currentIndex: 0,
    lastSentPressure: null,
  }));

  const simulatorRef = useRef<CanSatFlightSimulator | null>(null);
  const serialRef = useRef<SerialLinkService>(new SerialLinkService());
  const latestContainerRef = useRef<ContainerTelemetry | null>(null);
  const latestPqRef = useRef<PocketQubeTelemetry | null>(null);
  const radioConfigRef = useRef<RadioConfig>(radioConfig);
  radioConfigRef.current = radioConfig;

  // Apply theme class to document root
  useEffect(() => {
    document.documentElement.classList.toggle('theme-dark', darkTheme);
  }, [darkTheme]);

  // 1 Hz UTC clock + Hz rate calculator + 3s stale link watchdog
  useEffect(() => {
    const id = window.setInterval(() => {
      setUtcNow(new Date().toISOString().substring(11, 19));
      const now = Date.now();
      cRxTimestamps.current = cRxTimestamps.current.filter((t) => now - t <= 3000);
      pqRxTimestamps.current = pqRxTimestamps.current.filter((t) => now - t <= 3000);
      setCRateHz(cRxTimestamps.current.length / 3);
      setPqRateHz(pqRxTimestamps.current.length / 3);

      const lastC = latestContainerRef.current;
      const lastP = latestPqRef.current;
      setCStale(lastC !== null && now - lastC._receivedAt > 3000);
      setPStale(lastP !== null && now - lastP._receivedAt > 3000);
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  // Load saved IndexedDB session list on mount
  useEffect(() => {
    listSessions().then(setSavedSessions).catch(() => {});
  }, []);

  // Auto-persist active flight session to IndexedDB every 2 seconds (GS13 crash safety)
  const containerPacketsRef = useRef<ContainerTelemetry[]>(containerPackets);
  containerPacketsRef.current = containerPackets;
  const pqPacketsRef = useRef<PocketQubeTelemetry[]>(pqPackets);
  pqPacketsRef.current = pqPackets;

  useEffect(() => {
    const id = window.setInterval(() => {
      if (
        containerPacketsRef.current.length === 0 &&
        pqPacketsRef.current.length === 0
      ) {
        return;
      }
      saveSessionSnapshot({
        id: sessionId,
        createdAt: sessionCreatedAt,
        updatedAt: new Date().toISOString(),
        teamId: radioConfigRef.current.teamId || '1001',
        containerPackets: containerPacketsRef.current,
        pqPackets: pqPacketsRef.current,
      })
        .then(() => listSessions())
        .then(setSavedSessions)
        .catch(() => {});
    }, 2000);
    return () => window.clearInterval(id);
  }, [sessionId, sessionCreatedAt]);

  const appendRawLog = useCallback((source: RawLogLine['source'], text: string) => {
    const entry: RawLogLine = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toISOString().substring(11, 19),
      source,
      text,
    };
    setRawLog((prev) => [...prev.slice(-249), entry]);
  }, []);

  const ingestContainer = useCallback(
    (pkt: ContainerTelemetry) => {
      cRxTimestamps.current.push(Date.now());
      latestContainerRef.current = pkt;
      setContainerPackets((prev) => [...prev, pkt]);
      appendRawLog(
        'C',
        `${pkt.ID},${pkt.MISSION_TIME.toFixed(3)},${pkt.PACKET_COUNT},${pkt.COMMAND_COUNT},${pkt.MODE},${pkt.ALTITUDE.toFixed(1)},${Math.round(pkt.PRESSURE)},${pkt.TEMPERATURE.toFixed(1)},${pkt.BATT_V.toFixed(2)},${Math.round(pkt.BATT_I)},${formatHexMech(pkt.MECH_STATE)},${pkt.STATE},${pkt.CMD_ECHO}`
      );
    },
    [appendRawLog]
  );

  const ingestPq = useCallback(
    (pkt: PocketQubeTelemetry) => {
      pqRxTimestamps.current.push(Date.now());
      latestPqRef.current = pkt;
      setPqPackets((prev) => [...prev, pkt]);
      appendRawLog(
        'P',
        `${pkt.ID},${pkt.MODE},${pkt.MISSION_TIME.toFixed(3)},${pkt.PACKET_COUNT},${pkt.ALTITUDE.toFixed(1)}m,${pkt.TEMPERATURE.toFixed(1)}C,${pkt.VOLTAGE.toFixed(2)}V,SOL(${pkt.SOLAR_1.toFixed(2)}/${pkt.SOLAR_2.toFixed(2)}V),YAW=${pkt._yaw.toFixed(1)}°,${formatHexMech(pkt.MECH_STATE)},${pkt.CMD_ECHO}`
      );
    },
    [appendRawLog]
  );

  // Initialize & run built-in physics simulator when linkSource === 'SIMULATOR'
  useEffect(() => {
    if (linkSource !== 'SIMULATOR') {
      simulatorRef.current?.stop();
      return;
    }

    const sim = new CanSatFlightSimulator(radioConfigRef.current.teamId, {
      onContainerPacket: ingestContainer,
      onPqPacket: ingestPq,
    });
    simulatorRef.current = sim;
    sim.start();

    return () => {
      sim.stop();
    };
  }, [linkSource, ingestContainer, ingestPq]);

  // Keep simulator teamId synced
  useEffect(() => {
    simulatorRef.current?.setTeamId(radioConfig.teamId || '1001');
  }, [radioConfig.teamId]);

  // Unified Command Dispatcher (X5: unicast addressed to Team C / P)
  const sendCommand = useCallback(
    async (target: CommandTarget, command: string) => {
      const cleanCmd = command.trim().toUpperCase().replace(/,/g, '_');
      const team = radioConfigRef.current.teamId || '1001';
      const targetId =
        target === 'CONTAINER'
          ? `${team}C`
          : target === 'POCKETQUBE'
          ? `${team}P`
          : `${team}C+${team}P`;

      let status: 'SENT' | 'ACKED' | 'FAILED' = 'SENT';

      if (linkSource === 'SIMULATOR') {
        simulatorRef.current?.handleCommand(target, cleanCmd);
        status = 'ACKED';
      } else {
        try {
          if (target === 'BOTH') {
            await serialRef.current.sendCommand(`CMD,${team}C,${cleanCmd}`);
            await serialRef.current.sendCommand(`CMD,${team}P,${cleanCmd}`);
          } else {
            await serialRef.current.sendCommand(`CMD,${targetId},${cleanCmd}`);
          }
          status = 'SENT';
        } catch {
          status = 'FAILED';
        }
      }

      setCommandLog((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString().substring(11, 19),
          target,
          targetId,
          command: cleanCmd,
          status,
        },
        ...prev.slice(0, 199),
      ]);
      appendRawLog('CMD', `TX -> ${targetId}: ${cleanCmd} [${status}]`);
    },
    [linkSource, appendRawLog]
  );

  // 1 Hz SIMP Uplink Streamer (GS8)
  useEffect(() => {
    if (!simState.running || !simState.activated) return;

    const timer = window.setInterval(() => {
      setSimState((prev) => {
        if (!prev.running || prev.currentIndex >= prev.profile.length) {
          return { ...prev, running: false };
        }
        const pt = prev.profile[prev.currentIndex];
        sendCommand(simTarget, `SIMP_${pt.pressurePa}`);
        const nextIdx = prev.currentIndex + 1;
        return {
          ...prev,
          currentIndex: nextIdx,
          lastSentPressure: pt.pressurePa,
          running: nextIdx < prev.profile.length,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [simState.running, simState.activated, simTarget, sendCommand]);

  // Connect / Disconnect Web Serial
  const handleToggleSerial = async () => {
    setSerialError(null);
    if (serialConnected) {
      await serialRef.current.disconnect();
      setSerialConnected(false);
      return;
    }
    try {
      await serialRef.current.connect(
        baudRate,
        (line) => {
          const cfg = radioConfigRef.current;
          const parsed = parseTelemetryLine(
            line,
            cfg.teamId,
            cfg.strictTeamFilter,
            latestContainerRef.current,
            latestPqRef.current,
            latestContainerRef.current?._gsRxCount ?? 0,
            latestPqRef.current?._gsRxCount ?? 0
          );
          if (parsed.kind === 'CONTAINER') ingestContainer(parsed.packet);
          else if (parsed.kind === 'POCKETQUBE') ingestPq(parsed.packet);
          else if (parsed.kind === 'REJECTED_TEAM') {
            setRejectedForeignCount((c) => c + 1);
          }
        },
        (reason) => {
          setSerialConnected(false);
          if (reason) setSerialError(reason);
        }
      );
      setLinkSource('SERIAL');
      setSerialConnected(true);
    } catch (err) {
      setSerialError(err instanceof Error ? err.message : 'Failed to open serial port');
    }
  };

  const handleResetMission = () => {
    setContainerPackets([]);
    setPqPackets([]);
    latestContainerRef.current = null;
    latestPqRef.current = null;
    setCommandLog([]);
    setRawLog([]);
    setRejectedForeignCount(0);
    setSessionId(`flight_${Date.now()}`);
    setSessionCreatedAt(new Date().toISOString());
    simulatorRef.current?.reset();
    setSimState((prev) => ({
      ...prev,
      enabled: false,
      activated: false,
      running: false,
      currentIndex: 0,
      lastSentPressure: null,
    }));
  };

  const handleLoadSession = async (id: string) => {
    const loaded = await loadSessionById(id);
    if (!loaded) return;
    setSessionId(loaded.id);
    setSessionCreatedAt(loaded.createdAt);
    setContainerPackets(loaded.containerPackets);
    setPqPackets(loaded.pqPackets);
    latestContainerRef.current =
      loaded.containerPackets[loaded.containerPackets.length - 1] ?? null;
    latestPqRef.current = loaded.pqPackets[loaded.pqPackets.length - 1] ?? null;
    appendRawLog(
      'SYS',
      `Restored session ${loaded.id} (${loaded.containerPackets.length} C / ${loaded.pqPackets.length} P packets)`
    );
  };

  const handleDeleteSession = async (id: string) => {
    await deleteSession(id);
    const updated = await listSessions();
    setSavedSessions(updated);
  };

  const handleQuickExport = async () => {
    await exportBothToDirectoryOrDownload(
      radioConfig.teamId,
      containerPackets,
      pqPackets,
      radioConfig.includeScienceExp,
      '\r'
    );
  };

  const latestC =
    containerPackets.length > 0 ? containerPackets[containerPackets.length - 1] : null;
  const latestP = pqPackets.length > 0 ? pqPackets[pqPackets.length - 1] : null;

  const combinedAltSeries = useMemo(
    () => [
      {
        label: `Container (${radioConfig.teamId}C)`,
        color: '#1D4ED8',
        data: containerPackets.map((p) => ({ t: p.MISSION_TIME, v: p.ALTITUDE })),
        decimals: 1,
      },
      {
        label: `PocketQube (${radioConfig.teamId}P)`,
        color: '#059669',
        data: pqPackets.map((p) => ({
          t: latestC ? p.MISSION_TIME + (latestC.MISSION_TIME - p.MISSION_TIME) : p.MISSION_TIME,
          v: p.ALTITUDE,
        })),
        decimals: 1,
      },
    ],
    [containerPackets, pqPackets, radioConfig.teamId, latestC]
  );

  // Align PQ timeline cleanly to Container mission clock on overview chart
  const overviewAltSeries = useMemo(() => {
    const pqStartOffset =
      containerPackets.length > 0 && pqPackets.length > 0
        ? Math.max(
            0,
            (pqPackets[0]._receivedAt - containerPackets[0]._receivedAt) / 1000
          )
        : 0;

    return [
      {
        label: `Container ${radioConfig.teamId}C`,
        color: '#1D4ED8',
        data: containerPackets.map((p) => ({ t: p.MISSION_TIME, v: p.ALTITUDE })),
        decimals: 1,
      },
      {
        label: `PocketQube ${radioConfig.teamId}P`,
        color: '#059669',
        data: pqPackets.map((p) => ({
          t: Number((pqStartOffset + p.MISSION_TIME).toFixed(2)),
          v: p.ALTITUDE,
        })),
        decimals: 1,
      },
    ];
  }, [containerPackets, pqPackets, radioConfig.teamId]);

  void combinedAltSeries;

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Mission Overview', icon: LayoutDashboard },
    { id: 'container', label: `Container (${radioConfig.teamId}C)`, icon: Radio },
    { id: 'pocketqube', label: `PocketQube (${radioConfig.teamId}P)`, icon: Cpu },
    { id: 'commands', label: 'Commands', icon: Terminal },
    { id: 'simulation', label: 'Simulation Mode', icon: Activity },
    { id: 'radio', label: 'Radio & CSV Export', icon: Settings },
    { id: 'checklist', label: 'Launch Checklist', icon: ClipboardCheck },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Mission Control Header */}
      <header className="sticky top-0 z-30 bg-[var(--gs-surface)] border-b-2 border-[var(--gs-border)] shadow-sm">
        <div className="max-w-[1680px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Team Badge */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-700 text-white flex items-center justify-center shadow-sm shrink-0">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[18px] font-extrabold tracking-tight text-[var(--gs-ink)] leading-none">
                  CanSat 2027 Ground Station
                </h1>
                <span className="font-mono-num text-[12px] font-extrabold px-2 py-0.5 rounded bg-[var(--gs-accent-bg)] text-[var(--gs-accent)]">
                  TEAM {radioConfig.teamId} · CH {radioConfig.channel}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-[12px] font-bold text-[var(--gs-ink-muted)]">
                <span className="font-mono-num">UTC {utcNow}</span>
                <span>·</span>
                <span>ESP-NOW Unicast</span>
                <span>·</span>
                <span className="text-[var(--gs-good)]">GS12 Sunlight Ready</span>
              </div>
            </div>
          </div>

          {/* Link & Flight Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Link Source Switch */}
            <div className="flex rounded-lg border-[1.5px] border-[var(--gs-border-strong)] overflow-hidden bg-[var(--gs-surface-alt)]">
              <button
                onClick={() => setLinkSource('SIMULATOR')}
                className={`px-3 py-1.5 text-[13px] font-extrabold cursor-pointer transition ${
                  linkSource === 'SIMULATOR'
                    ? 'bg-blue-700 text-white'
                    : 'text-[var(--gs-ink-muted)] hover:text-[var(--gs-ink)]'
                }`}
              >
                Flight Sim
              </button>
              <button
                onClick={() => setLinkSource('SERIAL')}
                className={`px-3 py-1.5 text-[13px] font-extrabold cursor-pointer transition flex items-center gap-1 ${
                  linkSource === 'SERIAL'
                    ? 'bg-blue-700 text-white'
                    : 'text-[var(--gs-ink-muted)] hover:text-[var(--gs-ink)]'
                }`}
              >
                <Usb className="w-3.5 h-3.5" />
                USB Serial
              </button>
            </div>

            {linkSource === 'SIMULATOR' ? (
              <>
                <button
                  onClick={() => simulatorRef.current?.triggerLaunch()}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[13px] font-extrabold cursor-pointer shadow-sm"
                >
                  <Rocket className="w-4 h-4" />
                  Launch Demo Flight
                </button>
                <button
                  onClick={handleResetMission}
                  title="Reset mission data"
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <select
                  value={baudRate}
                  onChange={(e) => setBaudRate(Number(e.target.value))}
                  disabled={serialConnected}
                  className="px-2 py-1.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] font-mono-num text-[13px] font-bold text-[var(--gs-ink)]"
                >
                  <option value={115200}>115200</option>
                  <option value={921600}>921600</option>
                </select>
                <button
                  onClick={handleToggleSerial}
                  className={`px-3.5 py-1.5 rounded-lg text-[13px] font-extrabold text-white cursor-pointer ${
                    serialConnected
                      ? 'bg-red-700 hover:bg-red-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {serialConnected ? 'Disconnect ESP32' : 'Connect ESP32 USB'}
                </button>
              </div>
            )}

            {/* Plot Time Window */}
            <select
              value={windowSeconds ?? 'ALL'}
              onChange={(e) =>
                setWindowSeconds(e.target.value === 'ALL' ? null : Number(e.target.value))
              }
              className="px-2.5 py-1.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)]"
              title="Real-time plot window"
            >
              <option value={60}>Window: 60s</option>
              <option value={120}>Window: 120s</option>
              <option value="ALL">Window: Full Flight</option>
            </select>

            {/* EMA Plot Smoothing Toggle (Display only; CSV always logs raw) */}
            <button
              onClick={() => setEmaSmoothing((e) => !e)}
              title="Toggle EMA display smoothing on charts (CSV always records raw values)"
              className={`px-2.5 py-1.5 rounded-lg border-[1.5px] text-[13px] font-extrabold cursor-pointer transition ${
                emaSmoothing
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[var(--gs-ink)]'
              }`}
            >
              EMA: {emaSmoothing ? 'ON' : 'OFF'}
            </button>

            {/* Quick CSV Export */}
            <button
              onClick={handleQuickExport}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] border-blue-700 bg-[var(--gs-accent-bg)] text-[var(--gs-accent)] hover:bg-blue-700 hover:text-white text-[13px] font-extrabold cursor-pointer transition"
            >
              <Download className="w-4 h-4" />
              Export CSVs
            </button>

            {/* Daylight / Dark Toggle */}
            <button
              onClick={() => setDarkTheme((d) => !d)}
              title="Toggle GS12 Sunlight Daylight vs Lab Dark theme"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              {darkTheme ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              {darkTheme ? 'Daylight' : 'Lab Dark'}
            </button>
          </div>
        </div>

        {serialError && (
          <div className="bg-[var(--gs-danger-bg)] text-[var(--gs-danger)] text-[13px] font-bold px-4 py-1.5 text-center border-t border-red-400">
            Serial Link Error: {serialError}
          </div>
        )}

        {/* Navigation Bar */}
        <nav className="max-w-[1680px] mx-auto px-4 flex items-center gap-1 overflow-x-auto border-t border-[var(--gs-border)] bg-[var(--gs-surface-alt)]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-extrabold border-b-[3px] whitespace-nowrap cursor-pointer transition ${
                  active
                    ? 'border-blue-700 text-[var(--gs-accent)] bg-[var(--gs-surface)]'
                    : 'border-transparent text-[var(--gs-ink-muted)] hover:text-[var(--gs-ink)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1680px] w-full mx-auto p-4 flex flex-col gap-4">
        {/* CanSat 2027 Real-Time Mission Alarm & Link Watchdog Strip */}
        <MissionAlarmStrip
          latestC={latestC}
          latestP={latestP}
          cStale={cStale}
          pStale={pStale}
          radioConfig={radioConfig}
        />

        {activeTab === 'overview' && (
          <div className="flex flex-col gap-4">
            {/* Dual-Node Executive Mission Strip */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Container Live Summary Card */}
              <div className="gs-panel p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-blue-700" />
                    <h2 className="text-[18px] font-extrabold text-[var(--gs-ink)]">
                      Container ({radioConfig.teamId}C)
                    </h2>
                  </div>
                  <span className="font-mono-num text-[13px] font-extrabold px-2.5 py-0.5 rounded bg-blue-700 text-white">
                    {latestC ? latestC.STATE : 'AWAITING LINK'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 font-mono-num">
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">Alt</div>
                    <div className="text-[20px] font-extrabold text-[var(--gs-ink)]">
                      {latestC ? `${latestC.ALTITUDE.toFixed(1)}m` : '—'}
                    </div>
                  </div>
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">Temp</div>
                    <div className="text-[20px] font-extrabold text-[var(--gs-ink)]">
                      {latestC ? `${latestC.TEMPERATURE.toFixed(1)}°` : '—'}
                    </div>
                  </div>
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">Batt</div>
                    <div className="text-[20px] font-extrabold text-[var(--gs-ink)]">
                      {latestC ? `${latestC.BATT_V.toFixed(2)}V` : '—'}
                    </div>
                  </div>
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">RX / Hz</div>
                    <div className="text-[17px] font-extrabold text-[var(--gs-ink)] whitespace-nowrap">
                      {latestC ? `${latestC._gsRxCount}` : '0'} · {cRateHz.toFixed(0)}Hz
                    </div>
                  </div>
                </div>
                {/* Quick Launch-Day Container Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => sendCommand('CONTAINER', 'CAL')}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[13px] font-extrabold cursor-pointer"
                  >
                    CAL
                  </button>
                  <button
                    onClick={() => sendCommand('CONTAINER', 'ARM')}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[13px] font-extrabold cursor-pointer"
                  >
                    ARM
                  </button>
                  <button
                    onClick={() => sendCommand('CONTAINER', 'MEC_RELEASE')}
                    className="px-3 py-1.5 rounded-lg border-[1.5px] border-red-600/60 bg-[var(--gs-danger-bg)] text-[var(--gs-danger)] text-[13px] font-extrabold cursor-pointer"
                  >
                    Release PQ
                  </button>
                  <button
                    onClick={() => setActiveTab('container')}
                    className="ml-auto text-[13px] font-extrabold text-[var(--gs-accent)] hover:underline cursor-pointer"
                  >
                    Open Full Container View →
                  </button>
                </div>
              </div>

              {/* PocketQube Live Summary Card */}
              <div className="gs-panel p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        latestP ? 'bg-emerald-600' : 'bg-slate-400'
                      }`}
                    />
                    <h2 className="text-[18px] font-extrabold text-[var(--gs-ink)]">
                      PocketQube ({radioConfig.teamId}P)
                    </h2>
                  </div>
                  <span
                    className={`font-mono-num text-[13px] font-extrabold px-2.5 py-0.5 rounded ${
                      latestP
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-muted)] border border-[var(--gs-border)]'
                    }`}
                  >
                    {latestP ? `ONLINE · ${pqRateHz.toFixed(0)} Hz` : 'OFF (STOWED)'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 font-mono-num">
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">Alt</div>
                    <div className="text-[20px] font-extrabold text-[var(--gs-ink)]">
                      {latestP ? `${latestP.ALTITUDE.toFixed(1)}m` : '—'}
                    </div>
                  </div>
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">Solar 1/2</div>
                    <div className="text-[18px] font-extrabold text-[var(--gs-ink)]">
                      {latestP ? `${latestP.SOLAR_1.toFixed(1)}/${latestP.SOLAR_2.toFixed(1)}V` : '—'}
                    </div>
                  </div>
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">Cam Yaw</div>
                    <div className="text-[20px] font-extrabold text-[var(--gs-ink)]">
                      {latestP ? `${latestP._yaw.toFixed(0)}°` : '—'}
                    </div>
                  </div>
                  <div className="gs-panel-alt p-2.5">
                    <div className="text-[11px] font-bold uppercase text-[var(--gs-ink-subtle)]">GNSS Sats</div>
                    <div className="text-[20px] font-extrabold text-[var(--gs-ink)]">
                      {latestP ? latestP.GNSS_SATS : '—'}
                    </div>
                  </div>
                </div>
                {/* Quick Launch-Day PQ Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => sendCommand('POCKETQUBE', 'MEC_BOOM')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[13px] font-extrabold cursor-pointer"
                  >
                    Deploy Boom
                  </button>
                  <button
                    onClick={() => sendCommand('POCKETQUBE', 'ROTATE_CAM_+45')}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[13px] font-extrabold cursor-pointer"
                  >
                    Cam +45°
                  </button>
                  <button
                    onClick={() => sendCommand('POCKETQUBE', 'VIDEO_ON')}
                    className="px-3 py-1.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[var(--gs-ink)] text-[13px] font-extrabold cursor-pointer"
                  >
                    Video ON
                  </button>
                  <button
                    onClick={() => setActiveTab('pocketqube')}
                    className="ml-auto text-[13px] font-extrabold text-[var(--gs-accent)] hover:underline cursor-pointer"
                  >
                    Open Full PocketQube View →
                  </button>
                </div>
              </div>
            </div>

            {/* Unified Altitude Profile (Container + PocketQube Separation) */}
            <TelemetryChart
              title="Mission Altitude Profile — Container & PocketQube Separation"
              unit="m"
              badgeText="90% Release @ ~605m"
              height={230}
              darkTheme={darkTheme}
              windowSeconds={windowSeconds}
              yMinFixed={0}
              series={overviewAltSeries}
            />

            {/* Full Container & PocketQube Dashboards Stacked Below for Single-Screen Monitoring (GS1) */}
            <ContainerDashboard
              packets={containerPackets}
              rxRateHz={cRateHz}
              darkTheme={darkTheme}
              windowSeconds={windowSeconds}
              emaSmoothing={emaSmoothing}
            />
            <PocketQubeDashboard
              packets={pqPackets}
              rxRateHz={pqRateHz}
              darkTheme={darkTheme}
              windowSeconds={windowSeconds}
              emaSmoothing={emaSmoothing}
            />
          </div>
        )}

        {activeTab === 'container' && (
          <ContainerDashboard
            packets={containerPackets}
            rxRateHz={cRateHz}
            darkTheme={darkTheme}
            windowSeconds={windowSeconds}
            emaSmoothing={emaSmoothing}
          />
        )}

        {activeTab === 'pocketqube' && (
          <PocketQubeDashboard
            packets={pqPackets}
            rxRateHz={pqRateHz}
            darkTheme={darkTheme}
            windowSeconds={windowSeconds}
            emaSmoothing={emaSmoothing}
          />
        )}

        {activeTab === 'commands' && (
          <CommandConsole
            teamId={radioConfig.teamId}
            onSendCommand={sendCommand}
            commandLog={commandLog}
          />
        )}

        {activeTab === 'simulation' && (
          <SimulationPanel
            simState={simState}
            simTarget={simTarget}
            onChangeTarget={setSimTarget}
            onSimEnable={() => {
              sendCommand(simTarget, 'SIM_ENABLE');
              setSimState((s) => ({ ...s, enabled: true }));
            }}
            onSimActivate={() => {
              sendCommand(simTarget, 'SIM_ACTIVATE');
              setSimState((s) => ({ ...s, activated: true }));
            }}
            onSimDisable={() => {
              sendCommand(simTarget, 'SIM_DISABLE');
              setSimState((s) => ({
                ...s,
                enabled: false,
                activated: false,
                running: false,
              }));
            }}
            onLoadProfile={(name: string, points: SimProfilePoint[]) =>
              setSimState((s) => ({
                ...s,
                profileName: name,
                profile: points,
                currentIndex: 0,
                running: false,
              }))
            }
            onStartStream={() => setSimState((s) => ({ ...s, running: true }))}
            onPauseStream={() => setSimState((s) => ({ ...s, running: false }))}
            onResetStream={() =>
              setSimState((s) => ({ ...s, running: false, currentIndex: 0 }))
            }
          />
        )}

        {activeTab === 'radio' && (
          <RadioConfigPanel
            config={radioConfig}
            onChangeConfig={setRadioConfig}
            rejectedForeignCount={rejectedForeignCount}
            containerPackets={containerPackets}
            pqPackets={pqPackets}
            savedSessions={savedSessions}
            currentSessionId={sessionId}
            onLoadSession={handleLoadSession}
            onDeleteSession={handleDeleteSession}
          />
        )}

        {activeTab === 'checklist' && <MissionChecklistPanel />}
      </main>

      {/* Collapsible Docked Live Raw Packet & Command Stream */}
      <LivePacketLog lines={rawLog} onClear={() => setRawLog([])} />
    </div>
  );
}

export default App;
