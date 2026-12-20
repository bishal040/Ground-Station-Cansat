import React, { useState } from 'react';
import { ContainerTelemetry, PocketQubeTelemetry, RadioConfig } from '../../types/telemetry';
import {
  buildContainerCsv,
  buildPocketQubeCsv,
  exportBothToDirectoryOrDownload,
  getContainerFilename,
  getPocketQubeFilename,
  triggerDownload,
} from '../../services/csvExporter';
import { Download, HardDrive, Radio, AlertTriangle, CheckCircle2, Database, Trash2, FolderOpen } from 'lucide-react';
import { SessionSummary } from '../../services/sessionStore';

interface RadioConfigPanelProps {
  config: RadioConfig;
  onChangeConfig: (next: RadioConfig) => void;
  rejectedForeignCount: number;
  containerPackets: ContainerTelemetry[];
  pqPackets: PocketQubeTelemetry[];
  savedSessions: SessionSummary[];
  currentSessionId: string;
  onLoadSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
}

function isBroadcastMac(mac: string): boolean {
  const clean = mac.trim().toUpperCase().replace(/[^0-9A-F]/g, '');
  return clean === 'FFFFFFFFFFFF';
}

export const RadioConfigPanel: React.FC<RadioConfigPanelProps> = ({
  config,
  onChangeConfig,
  rejectedForeignCount,
  containerPackets,
  pqPackets,
  savedSessions,
  currentSessionId,
  onLoadSession,
  onDeleteSession,
}) => {
  const [lineEnding, setLineEnding] = useState<'\r' | '\r\n'>('\r');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const hasBroadcastViolation =
    isBroadcastMac(config.gsMac) ||
    isBroadcastMac(config.containerMac) ||
    isBroadcastMac(config.pqMac);

  const handleExportBoth = async () => {
    try {
      const res = await exportBothToDirectoryOrDownload(
        config.teamId,
        containerPackets,
        pqPackets,
        config.includeScienceExp,
        lineEnding
      );
      setExportStatus(
        res.method === 'usb-dir'
          ? `Saved ${res.files.join(' & ')} directly to selected folder / USB drive.`
          : `Downloaded ${res.files.join(' & ')}.`
      );
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setExportStatus(`Export error: ${(err as Error).message}`);
      }
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* CSV Export Center (GS13) */}
      <div className="gs-panel p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--gs-border)] pb-2.5">
          <div>
            <h3 className="text-[18px] font-extrabold text-[var(--gs-ink)]">
              Telemetry Data Files & USB Export (GS13)
            </h3>
            <p className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
              ASCII CSV · Exact CanSat 2027 headers · No commas in data fields · Single CR termination
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-extrabold text-[var(--gs-ink-subtle)]">
              Line Terminator:
            </span>
            <select
              value={lineEnding}
              onChange={(e) => setLineEnding(e.target.value as '\r' | '\r\n')}
              className="px-2.5 py-1 rounded border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] font-mono-num text-[13px] font-bold text-[var(--gs-ink)]"
            >
              <option value={'\r'}>Single CR (\r) — Spec</option>
              <option value={'\r\n'}>CRLF (\r\n) — Windows</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="gs-panel-alt p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono-num text-[16px] font-extrabold text-[var(--gs-ink)]">
                {getContainerFilename(config.teamId)}
              </div>
              <div className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
                {containerPackets.length} Container packets recorded (13 columns)
              </div>
            </div>
            <button
              onClick={() =>
                triggerDownload(
                  getContainerFilename(config.teamId),
                  buildContainerCsv(containerPackets, lineEnding)
                )
              }
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] hover:bg-blue-50 text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export C
            </button>
          </div>

          <div className="gs-panel-alt p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono-num text-[16px] font-extrabold text-[var(--gs-ink)]">
                {getPocketQubeFilename(config.teamId)}
              </div>
              <div className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
                {pqPackets.length} PocketQube packets recorded (
                {config.includeScienceExp ? '30' : '29'} columns)
              </div>
            </div>
            <button
              onClick={() =>
                triggerDownload(
                  getPocketQubeFilename(config.teamId),
                  buildPocketQubeCsv(pqPackets, config.includeScienceExp, lineEnding)
                )
              }
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] hover:bg-blue-50 text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export P
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-[14px] font-bold text-[var(--gs-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeScienceExp}
              onChange={(e) =>
                onChangeConfig({ ...config, includeScienceExp: e.target.checked })
              }
              className="w-4 h-4 accent-blue-700"
            />
            Append optional <code>SCIENCE_EXP</code> column at end of PocketQube CSV
          </label>

          <button
            onClick={handleExportBoth}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[15px] font-extrabold cursor-pointer shadow-sm"
          >
            <HardDrive className="w-4 h-4" />
            Save Both CSVs to USB Thumb Drive
          </button>
        </div>

        {exportStatus && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--gs-good-bg)] text-[var(--gs-good)] text-[13px] font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {exportStatus}
          </div>
        )}
      </div>

      {/* ESP-NOW Radio & MAC Configuration (X1–X6) */}
      <div className="gs-panel p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--gs-border)] pb-2.5">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-blue-700" />
            <h3 className="text-[18px] font-extrabold text-[var(--gs-ink)]">
              ESP-NOW Radio & Team Filter Configuration (X1–X6)
            </h3>
          </div>
          <span className="font-mono-num text-[12px] font-extrabold px-2.5 py-1 rounded bg-[var(--gs-surface-alt)] border border-[var(--gs-border)] text-[var(--gs-ink-muted)]">
            X4 Rejected Foreign Packets: {rejectedForeignCount}
          </span>
        </div>

        {hasBroadcastViolation && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-[var(--gs-danger-bg)] border border-red-600 text-[var(--gs-danger)] text-[14px] font-extrabold">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            X6 COMPLIANCE VIOLATION: Broadcast MAC (FF:FF:FF:FF:FF:FF) is strictly prohibited!
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)] mb-1">
              Team ID (4 Digits)
            </label>
            <input
              type="text"
              maxLength={4}
              value={config.teamId}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  teamId: e.target.value.replace(/\D/g, '').slice(0, 4),
                })
              }
              className="w-full px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[16px] font-extrabold text-[var(--gs-ink)]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)] mb-1">
              Assigned ESP-NOW Channel (X2)
            </label>
            <select
              value={config.channel}
              onChange={(e) =>
                onChangeConfig({ ...config, channel: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[16px] font-extrabold text-[var(--gs-ink)]"
            >
              {Array.from({ length: 13 }, (_, i) => i + 1).map((ch) => (
                <option key={ch} value={ch}>
                  Channel {ch} (2.4 GHz)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <label className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg border-[1.5px] border-[var(--gs-border)] bg-[var(--gs-surface-alt)] text-[14px] font-extrabold text-[var(--gs-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={config.strictTeamFilter}
                onChange={(e) =>
                  onChangeConfig({ ...config, strictTeamFilter: e.target.checked })
                }
                className="w-4 h-4 accent-blue-700"
              />
              Strict X4 Team-Only Filter ({config.teamId}C / {config.teamId}P)
            </label>
          </div>

          <div>
            <label className="block text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)] mb-1">
              Ground Station MAC (X3 Peer)
            </label>
            <input
              type="text"
              value={config.gsMac}
              onChange={(e) => onChangeConfig({ ...config, gsMac: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[15px] font-bold text-[var(--gs-ink)]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)] mb-1">
              Container Node MAC ({config.teamId}C)
            </label>
            <input
              type="text"
              value={config.containerMac}
              onChange={(e) =>
                onChangeConfig({ ...config, containerMac: e.target.value.toUpperCase() })
              }
              className="w-full px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[15px] font-bold text-[var(--gs-ink)]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)] mb-1">
              PocketQube Node MAC ({config.teamId}P)
            </label>
            <input
              type="text"
              value={config.pqMac}
              onChange={(e) => onChangeConfig({ ...config, pqMac: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg border-[1.5px] border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[15px] font-bold text-[var(--gs-ink)]"
            />
          </div>
        </div>
      </div>

      {/* Crash-Safe Persisted Flight Sessions (IndexedDB) */}
      <div className="gs-panel p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--gs-border)] pb-2.5">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-700" />
            <div>
              <h3 className="text-[17px] font-extrabold text-[var(--gs-ink)]">
                Crash-Safe Flight Session Archive (Auto-Saved)
              </h3>
              <p className="text-[12px] font-semibold text-[var(--gs-ink-muted)]">
                All received telemetry is continuously persisted to local IndexedDB so accidental refreshes never lose flight data.
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[12px] font-extrabold px-2.5 py-1 rounded bg-[var(--gs-surface-alt)] border border-[var(--gs-border)] text-[var(--gs-ink-muted)]">
            {savedSessions.length} saved session(s)
          </span>
        </div>

        {savedSessions.length === 0 ? (
          <div className="text-[13px] font-semibold text-[var(--gs-ink-subtle)] py-3 text-center">
            No archived flight sessions yet. Packets are auto-saved every 2 seconds.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {savedSessions.slice(0, 8).map((s) => {
              const isCurrent = s.id === currentSessionId;
              return (
                <div
                  key={s.id}
                  className={`gs-panel-alt p-3 flex items-center justify-between gap-2 ${
                    isCurrent ? 'border-blue-600/70' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)]">
                        TEAM {s.teamId} · {new Date(s.createdAt).toLocaleTimeString()}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-blue-700 text-white">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] font-semibold text-[var(--gs-ink-muted)]">
                      Container: {s.containerCount} pkts · PocketQube: {s.pqCount} pkts
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isCurrent && (
                      <button
                        onClick={() => onLoadSession(s.id)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface)] text-[12px] font-extrabold text-[var(--gs-ink)] cursor-pointer hover:bg-blue-50"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        Load
                      </button>
                    )}
                    <button
                      onClick={() => onDeleteSession(s.id)}
                      title="Delete archived session"
                      className="p-1.5 rounded border border-[var(--gs-border)] bg-[var(--gs-surface)] text-[var(--gs-danger)] cursor-pointer hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
