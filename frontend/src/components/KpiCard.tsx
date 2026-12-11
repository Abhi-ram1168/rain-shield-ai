import React from 'react';

interface KpiCardProps {
  title: string;
  value: string | number;
  unit?: string;
  subtitle?: string;
  icon: React.ReactNode;
  statusColor?: 'cyan' | 'emerald' | 'amber' | 'orange' | 'red' | 'slate';
  badge?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  unit,
  subtitle,
  icon,
  statusColor = 'cyan',
  badge,
}) => {
  const borderColors = {
    cyan: 'border-cyan-500/20 hover:border-cyan-500/40',
    emerald: 'border-emerald-500/20 hover:border-emerald-500/40',
    amber: 'border-amber-500/20 hover:border-amber-500/40',
    orange: 'border-orange-500/20 hover:border-orange-500/40',
    red: 'border-red-500/30 hover:border-red-500/50 bg-red-950/10',
    slate: 'border-slate-700/50 hover:border-slate-600',
  };

  const textColors = {
    cyan: 'text-cyan-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    orange: 'text-orange-400',
    red: 'text-red-400',
    slate: 'text-slate-300',
  };

  return (
    <div
      className={`rounded-lg bg-[#0F1A34] p-4 border transition-all duration-200 shadow-sm relative overflow-hidden ${borderColors[statusColor]}`}
    >
      <div className="flex items-start justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {title}
        </span>
        <div className={`p-1.5 rounded-md bg-[#162347] ${textColors[statusColor]}`}>
          {icon}
        </div>
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-2xl font-bold font-mono tracking-tight text-white">
          {value}
        </span>
        {unit && (
          <span className="text-xs font-mono font-medium text-slate-400">
            {unit}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        {subtitle && <span className="text-slate-400 truncate">{subtitle}</span>}
        {badge && (
          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#1A2A54] text-slate-300 font-semibold border border-slate-700/60">
            {badge}
          </span>
        )}
      </div>
    </div>
  );
};
