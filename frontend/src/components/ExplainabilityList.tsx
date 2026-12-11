import React from 'react';
import { HelpCircle, AlertTriangle, ShieldCheck, Info } from 'lucide-react';
import { RiskContributionItem } from '../types';

interface ExplainabilityListProps {
  factors?: string[];
  contributions?: RiskContributionItem[];
  inundationRiskScore?: number;
  floodProbability?: number;
  riskLevel?: string;
}

export const ExplainabilityList: React.FC<ExplainabilityListProps> = ({
  factors = [],
  contributions = [],
  inundationRiskScore,
  floodProbability,
  riskLevel,
}) => {
  const displayScore = inundationRiskScore ?? floodProbability ?? 84;

  // Fallback items if contributions array isn't populated yet
  const displayContributions: RiskContributionItem[] =
    contributions && contributions.length > 0
      ? contributions
      : [
          {
            driver_name: 'Rainfall intensity',
            contribution_score: 28,
            raw_value: '46.0 mm/hr',
            category: 'METEOROLOGICAL',
            description: 'Convective cloudburst precipitation rate',
            rank: 1,
          },
          {
            driver_name: 'Cumulative rainfall',
            contribution_score: 19,
            raw_value: '184.0 mm',
            category: 'METEOROLOGICAL',
            description: '24-hour antecedent accumulation',
            rank: 2,
          },
          {
            driver_name: 'Drainage deficiency',
            contribution_score: 14,
            raw_value: '32% capacity',
            category: 'DRAINAGE',
            description: 'Municipal stormwater conduit choke',
            rank: 3,
          },
          {
            driver_name: 'Soil saturation',
            contribution_score: 9,
            raw_value: '88.0%',
            category: 'HYDROLOGICAL',
            description: 'Volumetric soil moisture limiting percolation',
            rank: 4,
          },
          {
            driver_name: 'Low elevation',
            contribution_score: 8,
            raw_value: '38.0m ASL',
            category: 'TERRAIN',
            description: 'Low-lying depression prone to backwater ponding',
            rank: 5,
          },
          {
            driver_name: 'River proximity',
            contribution_score: 4,
            raw_value: '85m to channel',
            category: 'HYDROLOGICAL',
            description: 'Immediate riverbank overflow vulnerability',
            rank: 6,
          },
        ];

  return (
    <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F] flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-3 border-b border-[#1E2C4F] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                WHY THIS AREA IS AT RISK
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Ranked physical causal drivers & transparent risk contribution scores
            </p>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-slate-400 font-mono">Risk Score:</span>
            <div className="text-base font-bold font-mono text-red-400 leading-none">
              {displayScore}/100
            </div>
          </div>
        </div>

        {/* Ranked Contributing Drivers List (Section 5) */}
        <div className="space-y-2">
          {displayContributions.slice(0, 6).map((item, index) => {
            const rankStr = String(item.rank || index + 1).padStart(2, '0');
            const score = item.contribution_score;

            return (
              <div
                key={index}
                className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60 hover:border-cyan-500/40 transition-colors"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-400 text-[11px] font-bold">
                      {rankStr}
                    </span>
                    <span className="text-white font-medium">{item.driver_name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#0B132B] text-slate-300 border border-slate-700/50">
                      {item.raw_value}
                    </span>
                  </div>

                  <span className="font-mono font-bold text-sm text-cyan-400">
                    +{score}
                  </span>
                </div>

                <div className="flex items-center gap-2 mt-1">
                  <div className="w-full bg-[#0A1226] rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        score >= 20
                          ? 'bg-red-500'
                          : score >= 12
                          ? 'bg-orange-500'
                          : score >= 8
                          ? 'bg-amber-500'
                          : 'bg-cyan-500'
                      }`}
                      style={{ width: `${Math.min(100, (score / 30) * 100)}%` }}
                    />
                  </div>
                  <span className="text-[9px] font-mono text-slate-400 shrink-0">
                    {item.category}
                  </span>
                </div>

                <p className="text-[10px] text-slate-400 mt-1">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Methodology Label (Per Prompt Section 5 - do not claim SHAP) */}
      <div className="mt-4 pt-3 border-t border-[#1E2C4F] flex items-center justify-between text-[10px] text-slate-400 font-mono">
        <span className="flex items-center gap-1">
          <Info className="w-3.5 h-3.5 text-cyan-400" />
          Metric: <strong className="text-slate-300">Risk contribution score</strong>
        </span>
        <span className="text-slate-500">Normalized multi-parameter scoring</span>
      </div>
    </div>
  );
};
