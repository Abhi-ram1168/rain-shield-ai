import React from 'react';
import { DataAdequacyDetails } from '../types';
import { AlertCircle, CheckCircle2, XCircle, ArrowRight, Activity, ShieldAlert } from 'lucide-react';

interface DataAdequacyProps {
  adequacy: DataAdequacyDetails | Record<string, any>;
  predictionResolution?: string;
  confidencePercent?: number;
  compact?: boolean;
}

export const DataAdequacyBar: React.FC<DataAdequacyProps> = ({
  adequacy,
  predictionResolution = 'ZONE LEVEL',
  confidencePercent,
  compact = false,
}) => {
  if (!adequacy) return null;

  // 8 Channels specified in Section 3
  const channels = [
    { key: 'rainfall', label: 'Rainfall Data', weight: '20%' },
    { key: 'radar', label: 'Radar Data', weight: '15%' },
    { key: 'satellite', label: 'Satellite Data', weight: '15%' },
    { key: 'weather_station', label: 'Weather Station', weight: '15%' },
    { key: 'nwp', label: 'NWP Model', weight: '10%' },
    { key: 'terrain', label: 'Terrain / DEM', weight: '10%' },
    { key: 'drainage', label: 'Drainage GIS', weight: '10%' },
    { key: 'historical', label: 'Historical Flood', weight: '5%' },
  ];

  const overallAdequacy = adequacy.overall_adequacy ?? 82.0;
  const overallConfidence = confidencePercent ?? adequacy.overall_confidence ?? 84.0;
  const isDrainageMissing =
    adequacy.drainage === null || adequacy.drainage === undefined || adequacy.drainage === 0;

  return (
    <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F] flex flex-col justify-between">
      <div>
        {/* Header with 3 Key Metrics from Section 3 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E2C4F] pb-3 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                Multi-Source Data Adequacy & Progressive Resolution
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Continuous telemetry verification across 8 independent channels
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            <div className="text-right">
              <span className="text-slate-400 text-[10px]">Data Adequacy:</span>
              <div
                className={`font-bold text-sm ${
                  overallAdequacy >= 80
                    ? 'text-emerald-400'
                    : overallAdequacy >= 65
                    ? 'text-amber-400'
                    : 'text-red-400'
                }`}
              >
                {overallAdequacy}%
              </div>
            </div>

            <div className="text-right">
              <span className="text-slate-400 text-[10px]">Confidence:</span>
              <div className="font-bold text-sm text-cyan-400">{overallConfidence}%</div>
            </div>

            <div className="text-right">
              <span className="text-slate-400 text-[10px]">Resolution:</span>
              <div className="font-bold text-sm text-white px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800">
                {predictionResolution}
              </div>
            </div>
          </div>
        </div>

        {/* 5-STEP LINEAGE FLOW (SECTION 3: DATA -> QUALITY -> ADEQUACY -> RESOLUTION -> CONFIDENCE) */}
        <div className="mb-4 p-2.5 rounded-lg bg-[#0B132B] border border-[#1E2C4F] text-[10px] font-mono">
          <div className="text-slate-400 text-[9px] uppercase tracking-wider mb-1.5 flex items-center gap-1 font-bold">
            <span>Data Lineage Pipeline:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-slate-300">
            <span className="px-2 py-1 rounded bg-[#132042] border border-cyan-800/50 text-cyan-300 font-bold shrink-0">
              1. 8 DATA FEEDS
            </span>
            <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />
            <span className="px-2 py-1 rounded bg-[#132042] border border-slate-700 text-slate-300 shrink-0">
              2. QUALITY QC
            </span>
            <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />
            <span className="px-2 py-1 rounded bg-[#132042] border border-slate-700 text-amber-300 shrink-0">
              3. ADEQUACY ({overallAdequacy}%)
            </span>
            <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />
            <span className="px-2 py-1 rounded bg-cyan-950 border border-cyan-600 text-cyan-200 font-bold shrink-0">
              4. {predictionResolution}
            </span>
            <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />
            <span className="px-2 py-1 rounded bg-emerald-950 border border-emerald-600 text-emerald-300 font-bold shrink-0">
              5. CONF ({overallConfidence}%)
            </span>
          </div>
        </div>

        {/* Dynamic Degradation Notice if Drainage is Missing */}
        {isDrainageMissing && (
          <div className="mb-3 flex items-start gap-2.5 rounded-lg bg-amber-950/40 p-3 border border-amber-600/40 text-xs text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-300">
                Drainage GIS Unavailable &bull; Spatial Resolution Downgraded
              </p>
              <p className="text-[11px] text-amber-200/80 mt-0.5 leading-relaxed">
                Municipal stormwater vector network unavailable &rarr; Data adequacy decreased to{' '}
                <strong className="text-white">{overallAdequacy}%</strong> &rarr; Confidence
                penalized by 12% &rarr; <strong>LOCALIZED</strong> street resolution disabled &rarr;{' '}
                <strong>ZONE/AREA LEVEL</strong> prediction enforced.
              </p>
            </div>
          </div>
        )}

        {/* 8 Channels Grid */}
        <div className={`grid ${compact ? 'grid-cols-2 gap-2' : 'grid-cols-2 sm:grid-cols-4 gap-2.5'}`}>
          {channels.map(({ key, label, weight }) => {
            const val = adequacy[key];
            const isUnavailable = val === null || val === undefined;

            let colorClass = 'bg-emerald-500';
            let textColor = 'text-emerald-400';
            if (isUnavailable) {
              colorClass = 'bg-slate-700';
              textColor = 'text-slate-500';
            } else if (val < 75) {
              colorClass = 'bg-amber-500';
              textColor = 'text-amber-400';
            }

            return (
              <div key={key} className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60">
                <div className="flex items-center justify-between gap-1 text-[11px] mb-1">
                  <span className="text-slate-300 font-medium leading-tight">{label}</span>
                  <span className="font-mono text-[10px] shrink-0">
                    {isUnavailable ? (
                      <span className="text-rose-400 font-semibold flex items-center gap-0.5">
                        <XCircle className="w-2.5 h-2.5" /> N/A
                      </span>
                    ) : (
                      <span className={`font-semibold ${textColor}`}>{val}%</span>
                    )}
                  </span>
                </div>
                <div className="w-full bg-[#0A1226] rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
                    style={{ width: `${isUnavailable ? 0 : Math.min(100, val)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[9px] text-slate-400 mt-1 font-mono">
                  <span>Weight: {weight}</span>
                  <span className={isUnavailable ? 'text-rose-400' : 'text-slate-400'}>
                    {isUnavailable ? 'Missing' : 'Active'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-[#1E2C4F] flex items-center justify-between text-[10px] text-slate-400 font-mono">
        <span>Channel Missing Penalty: -12% if Drainage GIS absent</span>
        <span className="text-cyan-400">Resolution-Bound Uncertainty</span>
      </div>
    </div>
  );
};
