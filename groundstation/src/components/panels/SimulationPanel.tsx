import React, { useRef } from 'react';
import { CommandTarget, SimModeState, SimProfilePoint } from '../../types/telemetry';
import {
  generateDefaultPressureProfile,
  parsePressureProfileFile,
} from '../../services/flightSimulator';
import { Play, Pause, RotateCcw, Upload, ShieldCheck, Activity } from 'lucide-react';

interface SimulationPanelProps {
  simState: SimModeState;
  simTarget: CommandTarget;
  onChangeTarget: (t: CommandTarget) => void;
  onSimEnable: () => void;
  onSimActivate: () => void;
  onSimDisable: () => void;
  onLoadProfile: (name: string, points: SimProfilePoint[]) => void;
  onStartStream: () => void;
  onPauseStream: () => void;
  onResetStream: () => void;
}

export const SimulationPanel: React.FC<SimulationPanelProps> = ({
  simState,
  simTarget,
  onChangeTarget,
  onSimEnable,
  onSimActivate,
  onSimDisable,
  onLoadProfile,
  onStartStream,
  onPauseStream,
  onResetStream,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parsePressureProfileFile(text);
    if (parsed.length > 0) {
      onLoadProfile(file.name, parsed);
    }
    e.target.value = '';
  };

  const progressPct =
    simState.profile.length > 0
      ? Math.min(100, (simState.currentIndex / simState.profile.length) * 100)
      : 0;

  const currentPoint =
    simState.profile[Math.min(simState.currentIndex, simState.profile.length - 1)] ?? null;

  return (
    <div className="flex flex-col gap-4">
      {/* Two-Step Simulation Activation (GS16 / F6) */}
      <div className="gs-panel p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--gs-border)] pb-2.5">
          <div>
            <h3 className="text-[18px] font-extrabold text-[var(--gs-ink)]">
              Simulation Mode Control (GS7 · GS8 · GS16 · F4–F6)
            </h3>
            <p className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
              Protected two-step entry: Send <strong>SIM ENABLE</strong> first, then{' '}
              <strong>SIM ACTIVATE</strong>. Streams <code>SIMP</code> at exactly 1 Hz.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full border-[1.5px] text-[13px] font-extrabold ${
              simState.activated
                ? 'bg-[var(--gs-warn-bg)] text-[var(--gs-warn)] border-amber-600/60'
                : simState.enabled
                ? 'bg-[var(--gs-accent-bg)] text-[var(--gs-accent)] border-blue-600/60'
                : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-muted)] border-[var(--gs-border)]'
            }`}
          >
            {simState.activated
              ? 'SIMULATION ACTIVE (MODE S)'
              : simState.enabled
              ? 'STEP 1 ARMED — READY TO ACTIVATE'
              : 'FLIGHT MODE (MODE F)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-extrabold text-[var(--gs-ink-muted)]">
              Target Node:
            </span>
            <select
              value={simTarget}
              onChange={(e) => onChangeTarget(e.target.value as CommandTarget)}
              className="px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[14px] font-bold text-[var(--gs-ink)]"
            >
              <option value="BOTH">Container + PocketQube</option>
              <option value="CONTAINER">Container Only</option>
              <option value="POCKETQUBE">PocketQube Only</option>
            </select>
          </div>

          <button
            onClick={onSimEnable}
            disabled={simState.activated}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg border-[1.5px] text-[14px] font-extrabold cursor-pointer transition disabled:opacity-50 ${
              simState.enabled
                ? 'bg-emerald-700 border-emerald-800 text-white'
                : 'bg-blue-700 hover:bg-blue-800 border-blue-800 text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            1. SIM ENABLE
          </button>

          <button
            onClick={onSimActivate}
            disabled={!simState.enabled || simState.activated}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border-[1.5px] border-amber-700 bg-amber-600 hover:bg-amber-700 text-white text-[14px] font-extrabold cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Activity className="w-4 h-4" />
            2. SIM ACTIVATE
          </button>

          <button
            onClick={onSimDisable}
            className="px-4 py-2 rounded-lg border-[1.5px] border-red-600/60 bg-[var(--gs-danger-bg)] text-[var(--gs-danger)] text-[14px] font-extrabold cursor-pointer hover:bg-red-200/70 transition"
          >
            SIM DISABLE (Return to F)
          </button>
        </div>
      </div>

      {/* Pressure Profile File & 1 Hz SIMP Uplink Streamer */}
      <div className="gs-panel p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-[16px] font-extrabold text-[var(--gs-ink)]">
              Pressure Profile File (1 Hz SIMP Uplink)
            </h4>
            <p className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
              Loaded: <span className="font-mono-num text-[var(--gs-ink)]">{simState.profileName}</span> ({simState.profile.length} samples · {simState.profile.length} s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] hover:bg-slate-200/70 text-[14px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Load Judge Profile (.csv/.txt)
            </button>
            <button
              onClick={() =>
                onLoadProfile(
                  'CanSat2027_670m_Standard_Profile.csv',
                  generateDefaultPressureProfile()
                )
              }
              className="px-3.5 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] hover:bg-slate-200/70 text-[14px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              Load Default 670m Profile
            </button>
          </div>
        </div>

        {/* Stream Controls & Live Status */}
        <div className="gs-panel-alt p-3.5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {!simState.running ? (
                <button
                  onClick={onStartStream}
                  disabled={!simState.activated || simState.profile.length === 0}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[14px] font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Play className="w-4 h-4" />
                  Start 1 Hz SIMP Stream
                </button>
              ) : (
                <button
                  onClick={onPauseStream}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[14px] font-extrabold cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                  Pause Stream
                </button>
              )}
              <button
                onClick={onResetStream}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] text-[14px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 font-mono-num">
              <div>
                <span className="text-[12px] font-bold uppercase text-[var(--gs-ink-subtle)] block">
                  Step
                </span>
                <span className="text-[18px] font-extrabold text-[var(--gs-ink)]">
                  {simState.currentIndex} / {simState.profile.length}
                </span>
              </div>
              <div>
                <span className="text-[12px] font-bold uppercase text-[var(--gs-ink-subtle)] block">
                  Next / Last SIMP
                </span>
                <span className="text-[18px] font-extrabold text-[var(--gs-accent)]">
                  {currentPoint ? `${currentPoint.pressurePa} Pa` : '—'}
                </span>
              </div>
              <div>
                <span className="text-[12px] font-bold uppercase text-[var(--gs-ink-subtle)] block">
                  Est. Altitude
                </span>
                <span className="text-[18px] font-extrabold text-[var(--gs-ink)]">
                  {currentPoint ? `${currentPoint.estAltitudeM.toFixed(1)} m` : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-3 rounded-full bg-[var(--gs-border)] overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
