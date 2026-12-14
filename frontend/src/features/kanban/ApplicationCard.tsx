import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import type { Application, Status } from '../../lib/pb-types';
import { validateStatusTransition } from '../../hooks/application-helpers';
import { salary, daysSince } from '../../lib/utils';

const CARD_STATUS_OPTIONS: Status[] = [
  'Wishlist',
  'Applied',
  'Viewed',
  'Screening',
  'Interview',
  'Offer',
  'Rejected',
  'Ghosted',
];

export interface ApplicationCardProps {
  application: Application;
  onClick: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
  onMoveStatus?: (nextStatus: Status) => void;
}

export const ApplicationCard: React.FC<ApplicationCardProps> = ({
  application: a,
  onClick,
  draggable = false,
  onDragStart,
  onDragEnd,
  onMoveStatus,
}) => {
  const formattedSalary = salary(a);

  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`horizonx-card group relative hover:border-zinc-300 dark:hover:border-zinc-700 p-3.5 shadow-2xs hover:shadow-xs transition-all duration-150 select-none ${
        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      }`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onClick();
      }}
    >
      {/* Top row: Company avatar monogram + Quick Action */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/70 dark:border-white/[0.08] text-zinc-800 dark:text-zinc-200 font-bold text-xs flex items-center justify-center flex-shrink-0 font-mono">
            {a.company[0]?.toUpperCase() || 'C'}
          </div>
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate tracking-tight">
            {a.company}
          </span>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 opacity-60 group-hover:opacity-100 transition-opacity"
          aria-label="Opsi lamaran"
        >
          <MoreHorizontal size={14} />
        </button>
      </div>

      {/* Role Title */}
      <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight mt-2.5 mb-1.5 line-clamp-1">
        {a.position}
      </h4>

      {/* Tags row */}
      <div className="flex items-center gap-1.5 flex-wrap my-2">
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-100/80 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 border border-zinc-200/60 dark:border-white/[0.06]">
          {a.mode}
        </span>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-100/80 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 border border-zinc-200/60 dark:border-white/[0.06] truncate max-w-[110px]">
          {a.location}
        </span>
        {a.jobSource && (
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
            {a.jobSource}
          </span>
        )}
        {a.status === 'Viewed' && (
          <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
            Dilihat HR
          </span>
        )}
      </div>

      {/* Card Footer: Salary + Touch/Keyboard Quick-Move + Time elapsed */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-white/[0.06] text-[11px]">
        <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200 truncate">
          {formattedSalary}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {onMoveStatus && (
            <select
              aria-label={`Pindah tahap ${a.company} ${a.position}`}
              value={a.status}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                e.stopPropagation();
                const next = e.target.value as Status;
                if (next !== a.status) onMoveStatus(next);
              }}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 cursor-pointer"
              title="Pindah tahap lamaran (ramah layar sentuh & keyboard)"
            >
              {CARD_STATUS_OPTIONS.map((opt) => {
                const blocked = opt !== a.status && Boolean(validateStatusTransition(a.status, opt));
                return (
                  <option key={opt} value={opt} disabled={blocked}>
                    {opt}
                  </option>
                );
              })}
            </select>
          )}
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
            {daysSince(a.sentAt)}d lalu
          </span>
        </div>
      </div>
    </article>
  );
};
