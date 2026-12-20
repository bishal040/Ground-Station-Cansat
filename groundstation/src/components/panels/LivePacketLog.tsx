import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Trash2, Terminal } from 'lucide-react';

export interface RawLogLine {
  id: string;
  time: string;
  source: 'C' | 'P' | 'CMD' | 'SYS';
  text: string;
}

interface LivePacketLogProps {
  lines: RawLogLine[];
  onClear: () => void;
}

export const LivePacketLog: React.FC<LivePacketLogProps> = ({ lines, onClear }) => {
  const [expanded, setExpanded] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);
  const [filter, setFilter] = useState<'ALL' | 'C' | 'P' | 'CMD'>('ALL');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const visibleLines =
    filter === 'ALL' ? lines : lines.filter((l) => l.source === filter);

  useEffect(() => {
    if (!paused && expanded && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleLines.length, paused, expanded]);

  const badgeStyle: Record<RawLogLine['source'], string> = {
    C: 'bg-blue-700 text-white',
    P: 'bg-emerald-700 text-white',
    CMD: 'bg-amber-600 text-white',
    SYS: 'bg-slate-600 text-white',
  };

  return (
    <div className="sticky bottom-0 z-20 bg-[var(--gs-surface)] border-t-2 border-[var(--gs-border)] shadow-md">
      <div className="max-w-[1680px] mx-auto px-4">
        {/* Compact Dock Bar */}
        <div className="py-1.5 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => setExpanded((e) => !e)}
            className="flex items-center gap-2 text-[13px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
          >
            <Terminal className="w-4 h-4 text-blue-700" />
            <span>Live Raw Packet & Command Stream</span>
            <span className="font-mono-num text-[12px] px-2 py-0.5 rounded bg-[var(--gs-surface-alt)] border border-[var(--gs-border)] text-[var(--gs-ink-muted)]">
              {lines.length} entries
            </span>
            {expanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </button>

          {/* Latest preview when collapsed */}
          {!expanded && lines.length > 0 && (
            <div className="hidden lg:block flex-1 mx-4 font-mono-num text-[12px] font-bold text-[var(--gs-ink-muted)] truncate">
              [{lines[lines.length - 1].time}] {lines[lines.length - 1].text}
            </div>
          )}

          {/* Controls */}
          <div className="flex items-center gap-1.5">
            {expanded && (
              <>
                <div className="flex rounded border border-[var(--gs-border-strong)] overflow-hidden text-[12px] font-extrabold">
                  {(['ALL', 'C', 'P', 'CMD'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`px-2 py-0.5 cursor-pointer ${
                        filter === f
                          ? 'bg-blue-700 text-white'
                          : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-muted)]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setPaused((p) => !p)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[12px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
                >
                  {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  {paused ? 'Resume' : 'Pause'}
                </button>
                <button
                  onClick={onClear}
                  className="flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] text-[12px] font-extrabold text-[var(--gs-ink)] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </>
            )}
          </div>
        </div>

        {/* Expanded Stream Panel */}
        {expanded && (
          <div
            ref={scrollRef}
            className="mb-2.5 h-[140px] overflow-y-auto rounded-lg bg-[#0F172A] text-[#F1F5F9] p-2.5 font-mono-num text-[12px] leading-relaxed border border-slate-700"
          >
            {visibleLines.length === 0 ? (
              <div className="text-slate-400">Waiting for telemetry packets or commands...</div>
            ) : (
              visibleLines.map((line) => (
                <div key={line.id} className="flex items-start gap-2 whitespace-nowrap">
                  <span className="text-slate-400 shrink-0">[{line.time}]</span>
                  <span
                    className={`px-1.5 rounded text-[10px] font-extrabold shrink-0 ${badgeStyle[line.source]}`}
                  >
                    {line.source}
                  </span>
                  <span className="truncate">{line.text}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
