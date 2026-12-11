import React, { useState } from 'react';
import {
  CloudLightning,
  RotateCcw,
  AlertOctagon,
  Radio,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Truck,
  Cross,
  Building2,
  Sliders,
} from 'lucide-react';
import { api } from '../services/api';
import { RiskBadge } from './RiskBadge';
import { SimulationResponse } from '../types';

interface LiveControlBarProps {
  selectedLocationId: number;
  selectedLocationName: string;
  onDataUpdated: () => void;
  simulationActive?: boolean;
  providersActive?: string[];
  lastSync?: string | null;
}

export const LiveControlBar: React.FC<LiveControlBarProps> = ({
  selectedLocationId,
  selectedLocationName,
  onDataUpdated,
  simulationActive = false,
  providersActive = [],
  lastSync,
}) => {
  const [syncing, setSyncing] = useState(false);
  const [stressLoading, setStressLoading] = useState(false);
  const [showStressPanel, setShowStressPanel] = useState(simulationActive);
  const [expandedResponse, setExpandedResponse] = useState(true);
  const [simData, setSimData] = useState<SimulationResponse | null>(null);

  const handleSyncLive = async () => {
    try {
      setSyncing(true);
      await api.syncLiveWeather();
      onDataUpdated();
    } catch (err) {
      console.error('Live sync error:', err);
    } finally {
      setSyncing(false);
    }
  };

  const handleRunStressTest = async () => {
    try {
      setStressLoading(true);
      const res = await api.simulateHeavyRainfall(selectedLocationId, 142, 46);
      setSimData(res);
      setShowStressPanel(true);
      onDataUpdated();
    } catch (err) {
      console.error('Stress test error:', err);
    } finally {
      setStressLoading(false);
    }
  };

  const handleRestoreLive = async () => {
    try {
      setStressLoading(true);
      await api.resetSimulation();
      setSimData(null);
      setShowStressPanel(false);
      onDataUpdated();
    } catch (err) {
      console.error('Restore live baseline error:', err);
    } finally {
      setStressLoading(false);
    }
  };

  const before = simData?.before || {};
  const event = simData?.event || {};
  const after = simData?.after || {};
  const systemResp = simData?.system_response || {};

  return (
    <div className="mb-5 rounded-xl border border-[#1E2C4F] bg-gradient-to-r from-[#0B1633] via-[#0F1E42] to-[#0A142E] p-4 shadow-lg">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        {/* Live Telemetry Summary */}
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-emerald-950/70 text-emerald-400 border border-emerald-700/50 shrink-0">
            <Radio className="w-4 h-4 animate-pulse" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-300 font-bold border border-emerald-700/50">
                LIVE MULTI-SOURCE FEED
              </span>
              {simulationActive || showStressPanel ? (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-red-900/80 text-red-200 border border-red-500/60 font-bold animate-pulse flex items-center gap-1">
                  <AlertOctagon className="w-3 h-3" /> CLOUDBURST STRESS-TEST ACTIVE
                </span>
              ) : (
                <span className="text-[11px] font-mono text-slate-400">
                  {providersActive.length > 0
                    ? providersActive.join(' • ')
                    : 'Open-Meteo NWP • GloFAS Hydrology • RainViewer Radar'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Monitoring <strong className="text-slate-200">{selectedLocationName}</strong>
              {lastSync && (
                <>
                  {' '}
                  &bull; Last telemetry sync:{' '}
                  <span className="font-mono text-cyan-300">
                    {new Date(lastSync).toLocaleTimeString('en-IN')}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Operational Actions */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 font-mono">
          <button
            onClick={handleSyncLive}
            disabled={syncing || stressLoading}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs tracking-wide transition-all border border-cyan-400/40 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'SYNCING...' : 'SYNC LIVE DATA'}
          </button>

          {!simulationActive && !showStressPanel ? (
            <button
              onClick={handleRunStressTest}
              disabled={stressLoading || syncing}
              title="Stress-test this catchment against a 46 mm/hr cloudburst surge"
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142247] hover:bg-red-950/80 text-slate-200 hover:text-red-200 font-semibold text-xs tracking-wide border border-[#233970] hover:border-red-500/50 transition-all disabled:opacity-50"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              {stressLoading ? 'RUNNING...' : 'STORM STRESS-TEST'}
            </button>
          ) : (
            <button
              onClick={handleRestoreLive}
              disabled={stressLoading || syncing}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs tracking-wide border border-red-400/40 transition-all disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {stressLoading ? 'RESTORING...' : 'EXIT STRESS-TEST & SYNC LIVE'}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Stress-Test Impact Panel (only shown during stress-test) */}
      {(showStressPanel || simulationActive) && simData && (
        <div className="mt-4 pt-4 border-t border-[#1C2F63]/80 space-y-4 font-sans">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#091126] border border-slate-700/60">
              <div className="flex items-center justify-between border-b border-slate-700/50 pb-2 mb-2">
                <span className="font-mono text-[10px] uppercase font-bold text-slate-400">
                  LIVE BASELINE
                </span>
                <RiskBadge level={before.risk_level || 'LOW'} size="sm" />
              </div>
              <div className="space-y-1 text-slate-300 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Rainfall:</span>
                  <span className="font-mono font-bold text-white">{before.rainfall ?? 0} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Inundation Risk:</span>
                  <span className="font-mono font-bold text-amber-400">{before.inundation_risk_score ?? 0}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Drainage Capacity:</span>
                  <span className="font-mono">{before.drainage_capacity ?? 0}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Estimated Depth:</span>
                  <span className="font-mono">{before.depth_range || '0–2 cm'}</span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#151D3B] border border-cyan-500/40">
              <div className="flex items-center justify-between border-b border-cyan-800/60 pb-2 mb-2">
                <span className="font-mono text-[10px] uppercase font-bold text-cyan-300 flex items-center gap-1">
                  <CloudLightning className="w-3.5 h-3.5 text-cyan-400" />
                  CLOUDBURST FORCING
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700">
                  +{event.rainfall_spike_mm ?? 142} mm
                </span>
              </div>
              <div className="space-y-1 text-slate-200 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Rain Intensity:</span>
                  <span className="font-mono font-bold text-red-400">{event.rainfall_intensity_mm_hr ?? 46} mm/hr</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">NWP Forcing:</span>
                  <span className="font-mono font-bold text-indigo-300">{event.nwp_forecast_mm ?? 150} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Soil Saturation:</span>
                  <span className="font-mono font-bold text-amber-300">{event.soil_saturation_surge}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Drainage Choke:</span>
                  <span className="font-mono font-bold text-red-300">{event.drainage_choke}</span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/60">
              <div className="flex items-center justify-between border-b border-red-800/60 pb-2 mb-2">
                <span className="font-mono text-[10px] uppercase font-bold text-red-300 flex items-center gap-1">
                  <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
                  PROJECTED IMPACT
                </span>
                <RiskBadge level={after.risk_level || 'CRITICAL'} size="sm" />
              </div>
              <div className="space-y-1 text-red-200 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-red-300/70">Inundation Risk:</span>
                  <span className="font-mono font-bold text-red-300">{after.inundation_risk_score}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-red-300/70">Estimated Depth:</span>
                  <span className="font-mono font-bold text-white">{after.depth_range}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-red-300/70">Confidence:</span>
                  <span className="font-mono text-emerald-300">{after.confidence}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-red-300/70">Alert Level:</span>
                  <span className="font-mono font-bold text-red-400">{after.alert_level} ALERT</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#091126] border border-[#1E2C4F] text-xs">
            <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-2 mb-2 font-mono">
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold text-red-400">
                  AUTOMATED RESPONSE PROTOCOL
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-red-950 text-red-300 border border-red-700 font-bold">
                  {systemResp.evacuation_priority || 'P1 — IMMEDIATE'}
                </span>
              </div>
              <button
                onClick={() => setExpandedResponse(!expandedResponse)}
                className="text-slate-400 hover:text-white"
              >
                {expandedResponse ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {expandedResponse && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] pt-1">
                <div className="p-2.5 rounded-lg bg-[#0F1A34] border border-[#1E2C4F]">
                  <span className="font-mono text-[10px] text-red-400 font-bold uppercase flex items-center gap-1 mb-1">
                    <Truck className="w-3 h-3" /> Arterials Closed
                  </span>
                  <ul className="space-y-0.5 text-slate-300">
                    {systemResp.roads_requiring_closure?.map((r, i) => (
                      <li key={i} className="truncate">&bull; {r}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-2.5 rounded-lg bg-[#0F1A34] border border-[#1E2C4F]">
                  <span className="font-mono text-[10px] text-red-400 font-bold uppercase flex items-center gap-1 mb-1">
                    <Cross className="w-3 h-3" /> Hospitals Alerted
                  </span>
                  <ul className="space-y-0.5 text-slate-300">
                    {systemResp.hospitals_at_risk?.map((h, i) => (
                      <li key={i} className="truncate">&bull; {h}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-2.5 rounded-lg bg-[#0F1A34] border border-[#1E2C4F]">
                  <span className="font-mono text-[10px] text-emerald-400 font-bold uppercase flex items-center gap-1 mb-1">
                    <Building2 className="w-3 h-3" /> Shelters Activated
                  </span>
                  <ul className="space-y-0.5 text-slate-300">
                    {systemResp.shelters_activated?.map((s, i) => (
                      <li key={i} className="truncate">&bull; {s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
