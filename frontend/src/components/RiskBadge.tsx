import React from 'react';

interface RiskBadgeProps {
  level: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const RiskBadge: React.FC<RiskBadgeProps> = ({ level, size = 'md', className = '' }) => {
  const norm = (level || 'LOW').toUpperCase();

  const colors: Record<string, string> = {
    LOW: 'bg-emerald-950/80 text-emerald-400 border-emerald-500/30',
    MEDIUM: 'bg-amber-950/80 text-amber-400 border-amber-500/30',
    HIGH: 'bg-orange-950/80 text-orange-400 border-orange-500/30',
    CRITICAL: 'bg-red-950/80 text-red-400 border-red-500/40 animate-pulse',
    GREEN: 'bg-emerald-950/80 text-emerald-400 border-emerald-500/30',
    YELLOW: 'bg-amber-950/80 text-amber-400 border-amber-500/30',
    ORANGE: 'bg-orange-950/80 text-orange-400 border-orange-500/30',
    RED: 'bg-red-950/80 text-red-400 border-red-500/40 animate-pulse',
  };

  const sizeClasses: Record<string, string> = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1 font-semibold tracking-wide',
    lg: 'text-sm px-3.5 py-1.5 font-bold tracking-wider',
  };

  const badgeColor = colors[norm] || colors.LOW;
  const sizeClass = sizeClasses[size];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border ${badgeColor} ${sizeClass} uppercase font-mono shadow-sm ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {norm}
    </span>
  );
};
