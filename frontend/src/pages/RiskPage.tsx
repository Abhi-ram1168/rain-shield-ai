import React, { useState, useEffect } from 'react';
import { Sliders, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { RiskData } from '../types';
import { RiskBadge } from '../components/RiskBadge';
import { ExplainabilityList } from '../components/ExplainabilityList';
import { DataAdequacyBar } from '../components/DataAdequacyBar';

interface RiskPageProps {
  selectedLocationId: number;
  refreshTick?: number;
}

export const RiskPage: React.FC<RiskPageProps> = ({
  selectedLocationId,
  refreshTick = 0,
}) => {
  const [risk, setRisk] = useState<RiskData | null>(null);
  const [recalculating, setRecalculating] = useState(false);

  const [weights, setWeights] = useState({
    rainfall_intensity: 30,
    cumulative_rainfall: 15,
    elevation: 15,
    drainage: 15,
    soil_saturation: 10,
    historical_flooding: 10,
    water_proximity: 5,
  });

  const loadRiskData = async () => {
    try {
      const riskRes = await api.getRisk(selectedLocationId);
      setRisk(riskRes);
    } catch (err) {
      console.error('Error loading flood risk:', err);
    }
  };

  useEffect(() => {
    loadRiskData();
  }, [selectedLocationId, refreshTick]);

  const handleRecalculate = async () => {
    try {
      setRecalculating(true);
      const updated = await api.recalculateRisk(selectedLocationId, weights);
      setRisk(updated);
    } catch (err) {
      console.error('Error recalculating risk:', err);
    } finally {
      setRecalculating(false);
    }
  };

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const score = risk?.inundation_risk_score ?? risk?.flood_probability ?? 0;
  const depthMin = risk?.depth_estimate?.estimated_depth_min_cm ?? 0;
  const depthMax = risk?.depth_estimate?.estimated_depth_max_cm ?? 2;
  const uncertainty = risk?.depth_estimate?.uncertainty_cm ?? 2;

  const weightDefs: { key: keyof typeof weights; label: string; desc: string }[] = [
    { key: 'rainfall_intensity', label: 'Rainfall Intensity', desc: 'Live surface precipitation rate (mm/hr)' },
    { key: 'cumulative_rainfall', label: 'Cumulative Rain', desc: '24h antecedent accumulation + 3h forecast' },
    { key: 'elevation', label: 'Elevation & Slope', desc: 'DEM altitude & basin slope retention' },
    { key: 'drainage', label: 'Drainage Deficiency', desc: 'Stormwater network discharge headroom' },
    { key: 'soil_saturation', label: 'Soil Saturation', desc: 'Volumetric topsoil moisture content' },
    { key: 'historical_flooding', label: 'Historical Flooding', desc: 'Basin inundation recurrence frequency' },
    { key: 'water_proximity', label: 'Water Proximity', desc: 'River channel distance & GloFAS discharge' },
  ];

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2C4F]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold font-mono text-white">
              Progressive Inundation Risk Scoring Engine
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
              Hydrological Decision Support
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Multi-parameter scoring balancing meteorological forcing, DEM slope, soil moisture, river discharge, and urban drainage.
          </p>
        </div>

        {risk && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Risk Severity:</span>
            <RiskBadge level={risk.risk_level} size="md" />
          </div>
        )}
      </div>

      {/* Risk KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <span className="text-xs font-mono uppercase text-slate-400">Inundation Risk Score</span>
          <div className="text-3xl font-mono font-bold text-red-400 mt-1">
            {score}
            <span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Normalized multi-parameter score</p>
        </div>

        <div className="p-5 rounded-xl bg-[#0F1A34] border border-cyan-500/30">
          <span className="text-xs font-mono uppercase text-slate-400">Estimated Depth Range</span>
          <div className="text-2xl font-mono font-bold text-cyan-300 mt-1">
            {depthMin}–{depthMax} <span className="text-sm font-normal text-slate-400">cm</span>
          </div>
          <p className="text-[11px] text-amber-300 mt-1 font-mono">Uncertainty: ±{uncertainty} cm</p>
        </div>

        <div className="p-5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <span className="text-xs font-mono uppercase text-slate-400">Resolution Mode</span>
          <div className="text-xl font-mono font-bold text-white mt-1">
            {risk?.prediction_resolution || 'ZONE LEVEL'}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Based on DEM &amp; drainage GIS availability</p>
        </div>

        <div className="p-5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <span className="text-xs font-mono uppercase text-slate-400">Prediction Confidence</span>
          <div className="text-3xl font-mono font-bold text-emerald-400 mt-1">
            {risk?.overall_confidence ?? 85}%
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Data-adequacy calibrated confidence</p>
        </div>
      </div>

      {/* Explainability & Data Adequacy Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ExplainabilityList
          factors={risk?.top_factors}
          contributions={risk?.contributions}
          inundationRiskScore={score}
          riskLevel={risk?.risk_level}
        />

        <DataAdequacyBar
          adequacy={risk?.data_adequacy || {}}
          predictionResolution={risk?.prediction_resolution}
          confidencePercent={risk?.overall_confidence}
        />
      </div>

      {/* Interactive Configurable Weight Matrix */}
      <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2C4F] pb-3 mb-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              Interactive Hydrological Weight Calibration
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Adjust driver weights and recalculate live inundation score on the backend (normalized automatically)
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-emerald-400 font-bold">
              Raw Sum: {totalWeight}%
            </span>
            <button
              onClick={handleRecalculate}
              disabled={recalculating}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold font-mono text-xs transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
              {recalculating ? 'Recalculating...' : 'Apply & Recalculate'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {weightDefs.map((item) => (
            <div key={item.key} className="p-3 rounded-lg bg-[#132042] border border-[#1E2C4F]/60 space-y-2">
              <div className="flex justify-between font-medium text-slate-300">
                <span>{item.label}</span>
                <span className="font-mono font-bold text-cyan-400">{weights[item.key]}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                value={weights[item.key]}
                onChange={(e) =>
                  setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                }
                className="w-full accent-cyan-400"
              />
              <div className="text-[10px] text-slate-400">{item.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
