import React, { useState } from 'react';
import { CommandLogEntry, CommandTarget } from '../../types/telemetry';
import {
  Send,
  ShieldAlert,
  Clock,
  Sliders,
  Video,
  RotateCw,
  RotateCcw,
  Wrench,
  Terminal,
} from 'lucide-react';

interface CommandConsoleProps {
  teamId: string;
  onSendCommand: (target: CommandTarget, command: string) => void;
  commandLog: CommandLogEntry[];
}

export const CommandConsole: React.FC<CommandConsoleProps> = ({
  teamId,
  onSendCommand,
  commandLog,
}) => {
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [camAngle, setCamAngle] = useState<number>(45);
  const [customTarget, setCustomTarget] = useState<CommandTarget>('CONTAINER');
  const [customCmd, setCustomCmd] = useState<string>('');

  const handleGuardedAction = (
    key: string,
    target: CommandTarget,
    command: string
  ) => {
    if (confirmKey === key) {
      onSendCommand(target, command);
      setConfirmKey(null);
    } else {
      setConfirmKey(key);
      setTimeout(() => {
        setConfirmKey((prev) => (prev === key ? null : prev));
      }, 4000);
    }
  };

  const handleSyncUtc = () => {
    const utc = new Date().toISOString().substring(11, 19);
    onSendCommand('CONTAINER', `SET_TIME_${utc}`);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCmd.trim()) return;
    onSendCommand(customTarget, customCmd.trim().toUpperCase().replace(/,/g, '_'));
    setCustomCmd('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Container Command Card */}
        <div className="gs-panel p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[var(--gs-border)] pb-2.5">
            <div>
              <h3 className="text-[17px] font-extrabold text-[var(--gs-ink)]">
                Container Commands ({teamId}C)
              </h3>
              <p className="text-[12px] font-semibold text-[var(--gs-ink-muted)]">
                CTR17 · F3 UTC Sync · Judge-Directed CAL & ARM
              </p>
            </div>
            <span className="font-mono-num text-[12px] font-extrabold px-2.5 py-1 rounded bg-[var(--gs-accent-bg)] text-[var(--gs-accent)]">
              UNICAST {teamId}C
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={handleSyncUtc}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] hover:bg-blue-50 dark:hover:bg-slate-800 text-[14px] font-extrabold text-[var(--gs-ink)] cursor-pointer transition"
            >
              <Clock className="w-4 h-4 text-blue-700" />
              SET TIME (UTC)
            </button>

            <button
              onClick={() => onSendCommand('CONTAINER', 'CAL')}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-[1.5px] border-blue-700 bg-blue-700 hover:bg-blue-800 text-[14px] font-extrabold text-white cursor-pointer transition"
            >
              <Sliders className="w-4 h-4" />
              CAL (Zero Alt)
            </button>

            <button
              onClick={() => handleGuardedAction('ARM', 'CONTAINER', 'ARM')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-[1.5px] text-[14px] font-extrabold cursor-pointer transition ${
                confirmKey === 'ARM'
                  ? 'bg-amber-600 border-amber-700 text-white'
                  : 'bg-[var(--gs-warn-bg)] border-amber-600/60 text-[var(--gs-warn)] hover:bg-amber-200/70'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              {confirmKey === 'ARM' ? 'CONFIRM ARM?' : 'ARM LAUNCH'}
            </button>

            <button
              onClick={() => onSendCommand('CONTAINER', 'MEC_DEPLOY')}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] hover:bg-slate-200/70 text-[14px] font-extrabold text-[var(--gs-ink)] cursor-pointer transition"
            >
              <Wrench className="w-4 h-4" />
              MEC DEPLOY
            </button>
          </div>

          <button
            onClick={() =>
              handleGuardedAction('RELEASE', 'CONTAINER', 'MEC_RELEASE')
            }
            className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-[1.5px] text-[14px] font-extrabold cursor-pointer transition ${
              confirmKey === 'RELEASE'
                ? 'bg-red-700 border-red-800 text-white'
                : 'bg-[var(--gs-danger-bg)] border-red-600/60 text-[var(--gs-danger)] hover:bg-red-200/70'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            {confirmKey === 'RELEASE'
              ? 'CLICK AGAIN TO RELEASE POCKETQUBE'
              : 'MEC RELEASE POCKETQUBE (FRR / EMERGENCY)'}
          </button>
        </div>

        {/* PocketQube Command Card */}
        <div className="gs-panel p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[var(--gs-border)] pb-2.5">
            <div>
              <h3 className="text-[17px] font-extrabold text-[var(--gs-ink)]">
                PocketQube Commands ({teamId}P)
              </h3>
              <p className="text-[12px] font-semibold text-[var(--gs-ink-muted)]">
                PQ11 Boom · C7 Video · PQ17/18 Camera Rotation · GS17 Mechs
              </p>
            </div>
            <span className="font-mono-num text-[12px] font-extrabold px-2.5 py-1 rounded bg-[var(--gs-good-bg)] text-[var(--gs-good)]">
              UNICAST {teamId}P
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <button
              onClick={() => onSendCommand('POCKETQUBE', 'MEC_BOOM')}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border-[1.5px] border-emerald-700 bg-emerald-700 hover:bg-emerald-800 text-[14px] font-extrabold text-white cursor-pointer transition"
            >
              DEPLOY BOOM
            </button>
            <button
              onClick={() => onSendCommand('POCKETQUBE', 'VIDEO_ON')}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border-[1.5px] border-blue-700 bg-blue-700 hover:bg-blue-800 text-[14px] font-extrabold text-white cursor-pointer transition"
            >
              <Video className="w-4 h-4" />
              VIDEO ON
            </button>
            <button
              onClick={() => onSendCommand('POCKETQUBE', 'VIDEO_OFF')}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[14px] font-extrabold text-[var(--gs-ink)] cursor-pointer transition"
            >
              VIDEO OFF
            </button>
            <button
              onClick={() => onSendCommand('POCKETQUBE', 'MEC_SOLAR1')}
              className="px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              MEC SOLAR 1
            </button>
            <button
              onClick={() => onSendCommand('POCKETQUBE', 'MEC_SOLAR2')}
              className="px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              MEC SOLAR 2
            </button>
            <button
              onClick={() => onSendCommand('POCKETQUBE', 'ROTATE_CAM_0')}
              className="px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              CAM NORTH (0°)
            </button>
          </div>

          {/* Camera Rotation Controls (PQ17, PQ18) */}
          <div className="gs-panel-alt p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-extrabold text-[var(--gs-ink)]">
                Rotate Camera (°):
              </span>
              <input
                type="number"
                min={1}
                max={360}
                value={camAngle}
                onChange={(e) => setCamAngle(Number(e.target.value) || 0)}
                className="w-20 px-2.5 py-1.5 rounded border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[15px] font-extrabold text-[var(--gs-ink)]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  onSendCommand('POCKETQUBE', `ROTATE_CAM_-${Math.abs(camAngle)}`)
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[13px] font-extrabold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                CCW (-{Math.abs(camAngle)}°)
              </button>
              <button
                onClick={() =>
                  onSendCommand('POCKETQUBE', `ROTATE_CAM_+${Math.abs(camAngle)}`)
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[13px] font-extrabold cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                CW (+{Math.abs(camAngle)}°)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Custom Command Input + Live Command Log */}
      <div className="gs-panel p-4 flex flex-col gap-3">
        <form onSubmit={handleCustomSubmit} className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[14px] font-extrabold text-[var(--gs-ink)] mr-1">
            <Terminal className="w-4 h-4 text-blue-700" />
            Manual Command:
          </div>
          <select
            value={customTarget}
            onChange={(e) => setCustomTarget(e.target.value as CommandTarget)}
            className="px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[14px] font-bold text-[var(--gs-ink)]"
          >
            <option value="CONTAINER">Container ({teamId}C)</option>
            <option value="POCKETQUBE">PocketQube ({teamId}P)</option>
            <option value="BOTH">Both Nodes</option>
          </select>
          <input
            type="text"
            value={customCmd}
            onChange={(e) => setCustomCmd(e.target.value)}
            placeholder="e.g. SIM_ENABLE, MEC_BOOM, CAL (commas auto-sanitized)"
            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[14px] font-bold text-[var(--gs-ink)]"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[14px] font-extrabold cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Transmit
          </button>
        </form>

        {/* Log Table */}
        <div className="border-[1.5px] border-[var(--gs-border)] rounded-lg overflow-hidden">
          <div className="max-h-[240px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--gs-surface-alt)] sticky top-0 border-b border-[var(--gs-border)]">
                <tr className="text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">
                  <th className="py-2 px-3">UTC Time</th>
                  <th className="py-2 px-3">Target</th>
                  <th className="py-2 px-3">Command</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gs-border)] font-mono-num text-[13px] font-bold">
                {commandLog.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-5 text-center text-[var(--gs-ink-subtle)] font-sans font-semibold"
                    >
                      No commands transmitted yet.
                    </td>
                  </tr>
                ) : (
                  commandLog.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[var(--gs-surface-alt)]">
                      <td className="py-2 px-3 text-[var(--gs-ink-muted)]">
                        {entry.timestamp}
                      </td>
                      <td className="py-2 px-3 text-[var(--gs-ink)]">
                        {entry.targetId}
                      </td>
                      <td className="py-2 px-3 text-[var(--gs-accent)]">
                        {entry.command}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-extrabold ${
                            entry.status === 'FAILED'
                              ? 'bg-[var(--gs-danger-bg)] text-[var(--gs-danger)]'
                              : 'bg-[var(--gs-good-bg)] text-[var(--gs-good)]'
                          }`}
                        >
                          {entry.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
