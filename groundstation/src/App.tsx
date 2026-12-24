import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { CockpitSidebar } from './components/cockpit/CockpitSidebar';
import { CockpitAnalyticsGrid } from './components/cockpit/CockpitAnalyticsGrid';
import { CommandConsole } from './components/panels/CommandConsole';
import { SimulationPanel } from './components/panels/SimulationPanel';
import { RadioConfigPanel } from './components/panels/RadioConfigPanel';
import { MissionChecklistPanel } from './components/panels/MissionChecklistPanel';
import { RawLogLine } from './components/panels/LivePacketLog';
import {
  Rocket,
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
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

type ActiveView = 'cockpit' | 'simulation' | 'radio' | 'commands' | 'checklist';

const RADIO_CONFIG_STORAGE_KEY = 'cansat2027_radio_config_v1';

const DEFAULT_RADIO_CONFIG: RadioConfig = {
  teamId: '1001',
  channel: 6,
  gsMac: 'A4:CF:12:8B:31:01',
  containerMac: 'A4:CF:12:8B:31:02',
  pqMac: 'A4:CF:12:8B:31:03',
  strictTeamFilter: true,
  includeScienceExp: true,
  backupRadioEnabled: false,
  backupRadioBand: '900 MHz',
};

function loadSavedRadioConfig(): RadioConfig {
  try {
    const raw = window.localStorage.getItem(RADIO_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_RADIO_CONFIG;
    const parsed = JSON.parse(raw) as Partial<RadioConfig>;
    return { ...DEFAULT_RADIO_CONFIG, ...parsed };
  } catch {
    return DEFAULT_RADIO_CONFIG;
  }
}

export function App() {
  const [activeView, setActiveView] = useState<ActiveView>('cockpit');
  const [focusNode, setFocusNode] = useState<'ALL' | 'CONTAINER' | 'POCKETQUBE'>('ALL');
  const [logOpen, setLogOpen] = useState<boolean>(false);

  // GS12 Default: Sunlight-readable Diganta Light Theme + Strict 14pt+ Sunlight Toggle
  const [darkTheme, setDarkTheme] = useState<boolean>(false);
  const [gs12Strict, setGs12Strict] = useState<boolean>(false);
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

  // Live raw packet / event log
  const [rawLog, setRawLog] = useState<RawLogLine[]>([]);

  // Radio & Team Config (X1-X6) persisted in localStorage
  const [radioConfig, setRadioConfig] = useState<RadioConfig>(loadSavedRadioConfig);

  useEffect(() => {
    try {
      window.localStorage.setItem(RADIO_CONFIG_STORAGE_KEY, JSON.stringify(radioConfig));
    } catch {
      // ignore storage quota errors
    }
  }, [radioConfig]);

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

  const simStateRef = useRef<SimModeState>(simState);
  simStateRef.current = simState;

  const simulatorRef = useRef<CanSatFlightSimulator | null>(null);
  const serialRef = useRef<SerialLinkService>(new SerialLinkService());
  const latestContainerRef = useRef<ContainerTelemetry | null>(null);
  const latestPqRef = useRef<PocketQubeTelemetry | null>(null);
  const radioConfigRef = useRef<RadioConfig>(radioConfig);
  radioConfigRef.current = radioConfig;

  useEffect(() => {
    document.documentElement.classList.toggle('theme-dark', darkTheme && !gs12Strict);
    document.documentElement.classList.toggle('gs12-strict', gs12Strict);
  }, [darkTheme, gs12Strict]);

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

  useEffect(() => {
    listSessions().then(setSavedSessions).catch(() => {});
  }, []);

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

  useEffect(() => {
    simulatorRef.current?.setTeamId(radioConfig.teamId || '1001');
  }, [radioConfig.teamId]);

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

  // 1 Hz SIMP Uplink Streamer (GS8) — side-effect-safe outside React state updater
  useEffect(() => {
    if (!simState.running || !simState.activated) return;

    const timer = window.setInterval(() => {
      const cur = simStateRef.current;
      if (!cur.running || cur.currentIndex >= cur.profile.length) {
        setSimState((prev) => ({ ...prev, running: false }));
        return;
      }
      const pt = cur.profile[cur.currentIndex];
      const nextIdx = cur.currentIndex + 1;
      void sendCommand(simTarget, `SIMP_${pt.pressurePa}`);
      setSimState((prev) => ({
        ...prev,
        currentIndex: nextIdx,
        lastSentPressure: pt.pressurePa,
        running: nextIdx < prev.profile.length,
      }));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [simState.running, simState.activated, simTarget, sendCommand]);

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
  const latestLog = rawLog.length > 0 ? rawLog[rawLog.length - 1] : null;

  const navItems: {
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'cockpit', label: 'Cockpit', icon: LayoutDashboard },
    { id: 'simulation', label: 'Sim Mode', icon: Activity },
    { id: 'radio', label: 'Radio/CSV', icon: Settings },
    { id: 'commands', label: 'Cmd Log', icon: Terminal },
    { id: 'checklist', label: 'Checklist', icon: ClipboardCheck },
  ];

  const linkIndicatorText =
    linkSource === 'SIMULATOR'
      ? 'SIM'
      : serialConnected
      ? cStale && pStale
        ? 'STALE'
        : 'LIVE'
      : 'OFFLINE';

  const linkIndicatorColor =
    linkSource === 'SIMULATOR'
      ? 'text-amber-600'
      : serialConnected && !(cStale && pStale)
      ? 'text-emerald-600'
      : 'text-red-600';

  return (
    <div
      className={`min-h-screen flex flex-col bg-[var(--gs-bg)] relative ${
        gs12Strict ? '' : 'xl:h-screen xl:overflow-hidden'
      }`}
    >
      {/* Single Unified Diganta Header Bar (~46px) */}
      <header className="shrink-0 bg-[var(--gs-surface)] border-b-2 border-[var(--gs-border)] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand + Team + Compact Nav Pills */}
          <div className="flex items-center gap-2">
            <span className="text-[19px] font-extrabold tracking-tight text-blue-700 leading-none">
              BRACU DIGANTA
            </span>
            <span className="font-mono-num text-[13px] font-extrabold px-1.5 py-0.5 rounded bg-[var(--gs-accent-bg)] text-[var(--gs-accent)]">
              {radioConfig.teamId} · CH{radioConfig.channel}
            </span>

            <div className="flex items-center gap-0.5 bg-[var(--gs-surface-alt)] p-0.5 rounded border border-[var(--gs-border)]">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveView(item.id)}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-[13px] font-extrabold cursor-pointer transition ${
                      active
                        ? 'bg-blue-700 text-white'
                        : 'text-[var(--gs-ink-muted)] hover:text-[var(--gs-ink)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Diganta Status Cards */}
          <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
            <div className="diganta-status-card !py-0.5 !px-2 !text-[13px]" title="Container TX / GS RX">
              C:{latestC ? `${latestC.PACKET_COUNT}/${latestC._gsRxCount}` : '0/0'} ({cRateHz.toFixed(0)}Hz)
            </div>
            <div className="diganta-status-card !py-0.5 !px-2 !text-[13px]" title="PocketQube TX / GS RX">
              P:{latestP ? `${latestP.PACKET_COUNT}/${latestP._gsRxCount}` : '0/0'} ({pqRateHz.toFixed(0)}Hz)
            </div>
            <div className="diganta-status-card !py-0.5 !px-2 !text-[13px]">
              UTC {utcNow}
            </div>
            <div className="diganta-status-card !py-0.5 !px-2 !text-[13px] text-blue-700">
              {latestC ? latestC.STATE : 'LAUNCH_PAD'}
            </div>
          </div>

          {/* Right: Link Controls + Launch + Focus Mode */}
          <div className="flex flex-wrap items-center gap-1.5">
            {activeView === 'cockpit' && (
              <div className="flex rounded border border-[var(--gs-border-strong)] overflow-hidden bg-[var(--gs-surface-alt)]">
                {(
                  [
                    { id: 'ALL', label: 'C+P' },
                    { id: 'CONTAINER', label: 'C' },
                    { id: 'POCKETQUBE', label: 'P' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setFocusNode(opt.id)}
                    className={`px-2 py-0.5 text-[12.5px] font-extrabold cursor-pointer ${
                      focusNode === opt.id
                        ? 'bg-blue-700 text-white'
                        : 'text-[var(--gs-ink-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex rounded border border-[var(--gs-border-strong)] overflow-hidden bg-[var(--gs-surface-alt)]">
              <button
                onClick={() => setLinkSource('SIMULATOR')}
                className={`px-2 py-0.5 text-[12.5px] font-extrabold cursor-pointer ${
                  linkSource === 'SIMULATOR'
                    ? 'bg-blue-700 text-white'
                    : 'text-[var(--gs-ink-muted)]'
                }`}
              >
                Sim
              </button>
              <button
                onClick={() => setLinkSource('SERIAL')}
                className={`px-2 py-0.5 text-[12.5px] font-extrabold cursor-pointer flex items-center gap-0.5 ${
                  linkSource === 'SERIAL'
                    ? 'bg-blue-700 text-white'
                    : 'text-[var(--gs-ink-muted)]'
                }`}
              >
                <Usb className="w-3 h-3" />
                USB
              </button>
            </div>

            {linkSource === 'SIMULATOR' ? (
              <>
                <button
                  onClick={() => simulatorRef.current?.triggerLaunch()}
                  className="diganta-btn-success !text-[13px] px-2.5 py-0.5 flex items-center gap-1"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  Launch
                </button>
                <button
                  onClick={handleResetMission}
                  className="diganta-btn !text-[13px] px-2 py-0.5"
                  title="Reset mission"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <select
                  value={baudRate}
                  onChange={(e) => setBaudRate(Number(e.target.value))}
                  disabled={serialConnected}
                  className="px-1.5 py-0.5 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[12.5px] font-extrabold"
                >
                  <option value={115200}>115200</option>
                  <option value={921600}>921600</option>
                </select>
                <button
                  onClick={handleToggleSerial}
                  className={`!text-[13px] px-2.5 py-0.5 ${
                    serialConnected ? 'diganta-btn-danger' : 'diganta-btn-success'
                  }`}
                >
                  {serialConnected ? 'Disconnect' : 'Connect'}
                </button>
              </>
            )}

            <button
              onClick={() => {
                setGs12Strict((g) => {
                  const next = !g;
                  if (next) setDarkTheme(false);
                  return next;
                });
              }}
              className={`!text-[13px] px-2 py-0.5 ${
                gs12Strict ? 'diganta-btn-warn' : 'diganta-btn'
              }`}
              title="Toggle GS12 Strict Sunlight Mode (≥14 pt font, ultra-high contrast, extra-bold plot traces)"
            >
              14pt+
            </button>

            <button
              onClick={() => {
                setGs12Strict(false);
                setDarkTheme((d) => !d);
              }}
              className="diganta-btn !text-[13px] px-2 py-0.5"
              title="Toggle GS12 Sunlight Light vs Lab Dark"
            >
              {darkTheme ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <span className={`font-mono-num text-[13px] font-extrabold ${linkIndicatorColor}`}>
              ● {linkIndicatorText}
            </span>
          </div>
        </div>

        {serialError && (
          <div className="mt-1 bg-[var(--gs-danger-bg)] text-[var(--gs-danger)] text-[13px] font-extrabold px-3 py-1 rounded text-center">
            Serial Link Error: {serialError}
          </div>
        )}
      </header>

      {/* Main Content Area: Exact Remaining Viewport Height (Zero Vertical Scroll in Cockpit) */}
      <main
        className={`flex-1 min-h-0 p-2 flex flex-col overflow-y-auto ${
          gs12Strict ? '' : 'xl:overflow-hidden'
        }`}
      >
        {activeView === 'cockpit' && (
          <div className="flex-1 min-h-0 flex flex-col xl:flex-row gap-2">
            <CockpitSidebar
              teamId={radioConfig.teamId}
              latestC={latestC}
              latestP={latestP}
              cStale={cStale}
              pStale={pStale}
              radioConfig={radioConfig}
              onSendCommand={sendCommand}
            />
            <CockpitAnalyticsGrid
              containerPackets={containerPackets}
              pqPackets={pqPackets}
              darkTheme={darkTheme && !gs12Strict}
              gs12Strict={gs12Strict}
              windowSeconds={windowSeconds}
              emaSmoothing={emaSmoothing}
              focusNode={focusNode}
            />
          </div>
        )}

        {activeView === 'simulation' && (
          <div className="flex-1 min-h-0 overflow-y-auto max-w-[1400px] w-full mx-auto">
            <SimulationPanel
              simState={simState}
              simTarget={simTarget}
              onChangeTarget={setSimTarget}
              onSimEnable={() => {
                void sendCommand(simTarget, 'SIM_ENABLE');
                setSimState((s) => ({ ...s, enabled: true }));
              }}
              onSimActivate={() => {
                void sendCommand(simTarget, 'SIM_ACTIVATE');
                setSimState((s) => ({ ...s, activated: true }));
              }}
              onSimDisable={() => {
                void sendCommand(simTarget, 'SIM_DISABLE');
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
          </div>
        )}

        {activeView === 'radio' && (
          <div className="flex-1 min-h-0 overflow-y-auto max-w-[1400px] w-full mx-auto">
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
          </div>
        )}

        {activeView === 'commands' && (
          <div className="flex-1 min-h-0 overflow-y-auto max-w-[1400px] w-full mx-auto">
            <CommandConsole
              teamId={radioConfig.teamId}
              onSendCommand={sendCommand}
              commandLog={commandLog}
            />
          </div>
        )}

        {activeView === 'checklist' && (
          <div className="flex-1 min-h-0 overflow-y-auto max-w-[1400px] w-full mx-auto">
            <MissionChecklistPanel />
          </div>
        )}
      </main>

      {/* Expandable Floating Packet Log Overlay (Never Pushes Main Grid Off-Screen) */}
      {logOpen && (
        <div className="fixed bottom-[42px] left-2 right-2 z-40 rounded-lg bg-[#0F172A] text-[#F1F5F9] border-2 border-slate-600 shadow-2xl p-2.5 h-[190px] flex flex-col">
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-700 text-[13px] font-extrabold">
            <span>Live Raw Packet & Command Stream ({rawLog.length})</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRawLog([])}
                className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white cursor-pointer"
              >
                Clear
              </button>
              <button
                onClick={() => setLogOpen(false)}
                className="px-2 py-0.5 rounded bg-blue-700 hover:bg-blue-600 text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto font-mono-num text-[12px] leading-relaxed">
            {rawLog.length === 0 ? (
              <div className="text-slate-400">Waiting for telemetry packets...</div>
            ) : (
              rawLog.map((line) => (
                <div key={line.id} className="whitespace-nowrap truncate">
                  <span className="text-slate-400">[{line.time}]</span>{' '}
                  <span
                    className={
                      line.source === 'C'
                        ? 'text-blue-400 font-bold'
                        : line.source === 'P'
                        ? 'text-emerald-400 font-bold'
                        : 'text-amber-400 font-bold'
                    }
                  >
                    [{line.source}]
                  </span>{' '}
                  {line.text}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Single Compact Diganta Footer Bar (~40px) */}
      <footer className="shrink-0 bg-[var(--gs-surface)] border-t-2 border-[var(--gs-border)] px-2.5 py-1.5 flex items-center justify-between gap-2">
        {/* Live Single-Line Packet Ticker (Click to Expand Full Terminal) */}
        <button
          onClick={() => setLogOpen((o) => !o)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left px-2 py-0.5 rounded bg-[#1F2937] text-[#F3F4F6] font-mono-num text-[12.5px] cursor-pointer hover:bg-[#111827]"
          title="Click to expand raw packet terminal"
        >
          <Terminal className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span className="truncate">
            {latestLog
              ? `[${latestLog.time}] [${latestLog.source}] ${latestLog.text}`
              : 'Packet Log: Waiting for telemetry...'}
          </span>
          {logOpen ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 ml-auto" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 shrink-0 ml-auto" />
          )}
        </button>

        {/* Footer Controls + USB CSV Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={windowSeconds ?? 'ALL'}
            onChange={(e) =>
              setWindowSeconds(e.target.value === 'ALL' ? null : Number(e.target.value))
            }
            className="px-2 py-0.5 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] font-mono-num text-[13px] font-extrabold"
            title="Plot time window"
          >
            <option value={60}>60s</option>
            <option value={120}>120s</option>
            <option value="ALL">Full</option>
          </select>

          <button
            onClick={() => setEmaSmoothing((e) => !e)}
            className={`!text-[13px] px-2 py-0.5 ${
              emaSmoothing ? 'diganta-btn-primary' : 'diganta-btn'
            }`}
          >
            EMA:{emaSmoothing ? 'ON' : 'OFF'}
          </button>

          <button
            onClick={() => setRawLog([])}
            className="diganta-btn !text-[13px] px-2.5 py-0.5"
          >
            Clear Log
          </button>

          <button
            onClick={handleQuickExport}
            className="diganta-btn-primary !text-[13px] px-3 py-0.5 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSVs ({containerPackets.length}C / {pqPackets.length}P)
          </button>
        </div>
      </footer>
    </div>
  );
}

export default App;
