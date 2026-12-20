import React, { useState } from 'react';
import { CheckSquare, Square, ClipboardCheck } from 'lucide-react';

interface ChecklistItem {
  id: string;
  phase: string;
  req: string;
  text: string;
}

const LAUNCH_OPS_ITEMS: ChecklistItem[] = [
  { id: 'c1', phase: 'Before Check-in', req: 'X2/X3/X6', text: 'Confirm organizer-assigned ESP-NOW channel and unicast MAC addresses (no broadcast)' },
  { id: 'c2', phase: 'Before Check-in', req: 'F3', text: 'Sync Container UTC time within 1 second via SET_TIME command' },
  { id: 'c3', phase: 'Before Check-in', req: 'GS12', text: 'Verify Sunlight Readability mode (dark text on light background, ≥14 pt, bold traces)' },
  { id: 'c4', phase: 'At the Round', req: 'CTR15', text: 'Judge powers container on → confirm 4 Hz Container telemetry link before pad' },
  { id: 'c5', phase: 'During Flight', req: 'CAL', text: 'Send CAL command to Container when requested by ground-station judge' },
  { id: 'c6', phase: 'During Flight', req: 'ARM', text: 'Send ARM command to Container when requested by judge' },
  { id: 'c7', phase: 'During Flight', req: 'C3/C4/C5', text: 'Confirm PocketQube release at 90% peak altitude and 4 Hz PQ telemetry start' },
  { id: 'c8', phase: 'During Flight', req: 'C6', text: 'Confirm Solar Panels 1 & 2 deploy +5s after PQ power-up (MECH_STATE + SOLAR_1/2)' },
  { id: 'c9', phase: 'During Flight', req: 'PQ11/C9', text: 'Send DEPLOY BOOM command and verify MECH_STATE Bit 2' },
  { id: 'c10', phase: 'During Flight', req: 'PQ17/C11', text: 'Send ROTATE_CAM command after 30 s of flight in judge-specified direction' },
  { id: 'c11', phase: 'After Flight', req: 'GS13', text: 'Export Flight_<TEAM>C.csv and Flight_<TEAM>P.csv directly to judge USB drive' },
  { id: 'c12', phase: 'After Flight', req: 'GS13', text: 'Verify CSV files in Excel with telemetry-scoring judge and initial score sheet' },
];

export const MissionChecklistPanel: React.FC = () => {
  const [checked, setChecked] = useState<Record<string, boolean>>({
    c3: true,
  });

  const toggle = (id: string) =>
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));

  const doneCount = Object.values(checked).filter(Boolean).length;

  return (
    <div className="gs-panel p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--gs-border)] pb-2.5">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-blue-700" />
          <div>
            <h3 className="text-[18px] font-extrabold text-[var(--gs-ink)]">
              Launch-Day & FRR Ground Station Operations Checklist
            </h3>
            <p className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
              CanSat 2027 Mission Operations Sequence (Sections 12 & 13)
            </p>
          </div>
        </div>
        <span className="font-mono-num text-[14px] font-extrabold px-3 py-1 rounded-full bg-[var(--gs-accent-bg)] text-[var(--gs-accent)]">
          {doneCount} / {LAUNCH_OPS_ITEMS.length} COMPLETED
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {LAUNCH_OPS_ITEMS.map((item) => {
          const isDone = !!checked[item.id];
          return (
            <button
              key={item.id}
              onClick={() => toggle(item.id)}
              className={`text-left flex items-start gap-3 p-3 rounded-lg border-[1.5px] cursor-pointer transition ${
                isDone
                  ? 'bg-[var(--gs-good-bg)]/45 border-emerald-600/60'
                  : 'bg-[var(--gs-surface-alt)] border-[var(--gs-border)] hover:border-[var(--gs-border-strong)]'
              }`}
            >
              {isDone ? (
                <CheckSquare className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <Square className="w-5 h-5 text-[var(--gs-ink-subtle)] shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[11px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-[var(--gs-surface)] border border-[var(--gs-border)] text-[var(--gs-ink-muted)]">
                    {item.phase}
                  </span>
                  <span className="font-mono-num text-[11px] font-extrabold text-[var(--gs-accent)]">
                    {item.req}
                  </span>
                </div>
                <div
                  className={`text-[14px] font-bold leading-snug ${
                    isDone ? 'line-through text-[var(--gs-ink-muted)]' : 'text-[var(--gs-ink)]'
                  }`}
                >
                  {item.text}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
