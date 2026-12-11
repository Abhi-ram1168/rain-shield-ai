import React, { useState, useEffect } from 'react';
import {
  Clock,
  CheckCircle,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { AlertData, AlertLifecycleStage } from '../types';
import { RiskBadge } from '../components/RiskBadge';

interface AlertsPageProps {
  refreshTick?: number;
}

const LIFECYCLE_STEPS: { stage: AlertLifecycleStage; label: string; desc: string }[] = [
  { stage: 'PREDICTION', label: 'PREDICTION', desc: 'ML & NWP Rainfall Model Convergence' },
  { stage: 'ALERT_GENERATED', label: 'ALERT GENERATED', desc: 'Hydrological Inundation Threshold Evaluated' },
  { stage: 'AUTHORITY_ACKNOWLEDGED', label: 'AUTHORITY ACKNOWLEDGED', desc: 'Control Room Operator Notified' },
  { stage: 'ACTION_RECOMMENDED', label: 'ACTION RECOMMENDED', desc: 'Standard Operating Procedure Dispatched' },
  { stage: 'RESOLVED', label: 'RESOLVED', desc: 'Inundation Recession & Normalcy Restored' },
];

export const AlertsPage: React.FC<AlertsPageProps> = ({ refreshTick = 0 }) => {
  const [alerts, setAlerts] = useState<AlertData[]>([]);
  const [filterLevel, setFilterLevel] = useState<string>('ALL');
  const [transitioningId, setTransitioningId] = useState<number | null>(null);

  const loadAlerts = async () => {
    try {
      const res = await api.getAlerts(filterLevel === 'ALL' ? undefined : filterLevel);
      setAlerts(res);
    } catch (err) {
      console.error('Error fetching alerts:', err);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [filterLevel, refreshTick]);

  const handleAdvanceStage = async (alert: AlertData, nextStage: AlertLifecycleStage) => {
    try {
      setTransitioningId(alert.id);
      await api.transitionAlertStage(alert.id, nextStage);
      await loadAlerts();
    } catch (err) {
      console.error('Error transitioning alert:', err);
    } finally {
      setTransitioningId(null);
    }
  };

  const getStageIndex = (stage: AlertLifecycleStage): number => {
    const idx = LIFECYCLE_STEPS.findIndex((s) => s.stage === stage);
    return idx >= 0 ? idx : 1;
  };

  const formatTimestamp = (rawIso?: string | null) => {
    if (!rawIso) return null;
    try {
      const d = new Date(rawIso);
      return d.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return null;
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2C4F]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold font-mono text-white">
              Early Warning Dispatches &amp; Alert Lifecycle Engine
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
              5-Stage Response Protocol
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Automated multi-level meteorological alerts tracked through formal disaster authority response milestones.
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-[#0F1A34] rounded-lg border border-[#1E2C4F] text-xs">
          {['ALL', 'RED', 'ORANGE', 'YELLOW', 'GREEN'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setFilterLevel(lvl)}
              className={`px-2.5 py-1 rounded font-mono font-medium transition-all ${
                filterLevel === lvl
                  ? 'bg-cyan-600 text-white font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        {alerts.length === 0 ? (
          <div className="p-12 text-center rounded-xl bg-[#0F1A34] border border-[#1E2C4F] text-slate-400 text-sm">
            No alerts found for filter: {filterLevel}
          </div>
        ) : (
          alerts.map((alert) => {
            const currentStageIdx = getStageIndex(alert.lifecycle_stage);
            const score = alert.inundation_risk_score ?? alert.flood_probability;
            const depthMin = alert.estimated_depth_min_cm ?? 0;
            const depthMax = alert.estimated_depth_max_cm ?? 2;

            return (
              <div
                key={alert.id}
                className={`p-5 rounded-xl border transition-all ${
                  alert.level === 'RED'
                    ? 'bg-red-950/20 border-red-500/50 shadow-md shadow-red-950/20'
                    : alert.level === 'ORANGE'
                    ? 'bg-orange-950/20 border-orange-500/40'
                    : 'bg-[#0F1A34] border-[#1E2C4F]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E2C4F] pb-3 mb-4">
                  <div className="flex items-center gap-3">
                    <RiskBadge level={alert.level} size="lg" />
                    <div>
                      <h3 className="text-base font-bold text-white font-mono">{alert.title}</h3>
                      <div className="text-xs text-slate-400 mt-0.5">
                        Sector: <span className="text-slate-200 font-semibold">{alert.location_name}</span> &bull; Lead Time:{' '}
                        <span className="font-mono text-cyan-400 font-bold">{alert.lead_time_minutes} min</span>
                        &bull; Resolution: <span className="font-mono text-cyan-300">{alert.resolution}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                    <div className="text-right">
                      <span className="text-slate-400 text-[10px]">Inundation Risk:</span>
                      <div className="font-bold text-sm text-red-400">{score}/100</div>
                    </div>

                    <div className="text-right">
                      <span className="text-slate-400 text-[10px]">Estimated Depth:</span>
                      <div className="font-bold text-sm text-cyan-300">{depthMin}–{depthMax} cm</div>
                    </div>

                    <div className="text-right">
                      <span className="text-slate-400 text-[10px]">Confidence:</span>
                      <div className="font-bold text-sm text-emerald-400">{alert.confidence}%</div>
                    </div>
                  </div>
                </div>

                <div className="mb-5 p-4 rounded-xl bg-[#091126] border border-[#1E2C4F]">
                  <div className="flex items-center justify-between mb-3 text-xs font-mono text-slate-400">
                    <span className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-cyan-400" />
                      Alert Lifecycle Progression
                    </span>
                    <span>
                      Current Status: <strong className="text-white">{alert.lifecycle_stage}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1 font-mono">
                    {LIFECYCLE_STEPS.map((step, idx) => {
                      const isCompleted = idx <= currentStageIdx;
                      const isCurrent = idx === currentStageIdx;
                      const timeStr = formatTimestamp(alert.lifecycle_timestamps?.[step.stage]);

                      return (
                        <div
                          key={step.stage}
                          className={`p-2.5 rounded-lg border transition-all ${
                            isCurrent
                              ? 'bg-cyan-950/60 border-cyan-500 text-cyan-300 shadow-md shadow-cyan-950/40'
                              : isCompleted
                              ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-400'
                              : 'bg-[#111D38] border-slate-800 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] mb-1">
                            <span className="font-bold">0{idx + 1}</span>
                            {isCurrent ? (
                              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                            ) : isCompleted ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <span className="text-slate-600">&bull;</span>
                            )}
                          </div>
                          <div className="font-bold text-[11px] truncate">{step.label}</div>
                          <div className="text-[9px] text-slate-400 mt-1 leading-tight line-clamp-2">
                            {step.desc}
                          </div>
                          {timeStr ? (
                            <div className="text-[9px] font-bold text-cyan-400 mt-1.5 pt-1 border-t border-slate-700/50 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" /> {timeStr}
                            </div>
                          ) : (
                            <div className="text-[9px] text-slate-600 mt-1.5 pt-1 border-t border-slate-800">
                              Pending
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 pt-3 border-t border-[#1E2C4F] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-slate-400 text-[11px]">Response Controls:</span>
                    <div className="flex items-center gap-2">
                      {currentStageIdx < 2 && (
                        <button
                          onClick={() => handleAdvanceStage(alert, 'AUTHORITY_ACKNOWLEDGED')}
                          disabled={transitioningId === alert.id}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] uppercase transition-all disabled:opacity-50"
                        >
                          Acknowledge Alert &rarr;
                        </button>
                      )}
                      {currentStageIdx === 2 && (
                        <button
                          onClick={() => handleAdvanceStage(alert, 'ACTION_RECOMMENDED')}
                          disabled={transitioningId === alert.id}
                          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-[11px] uppercase transition-all disabled:opacity-50"
                        >
                          Dispatch SOP Action &rarr;
                        </button>
                      )}
                      {currentStageIdx === 3 && (
                        <button
                          onClick={() => handleAdvanceStage(alert, 'RESOLVED')}
                          disabled={transitioningId === alert.id}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] uppercase transition-all disabled:opacity-50"
                        >
                          Mark Incident Resolved &#10003;
                        </button>
                      )}
                      {currentStageIdx === 4 && (
                        <span className="text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle className="w-4 h-4" /> Incident Fully Resolved
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed mb-4">{alert.reason}</p>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2 font-mono">
                    Standard Operating Procedures &bull; Recommended Actions:
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    {alert.recommended_actions.map((act, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded bg-[#0B132B]/80 border border-[#1E2C4F]/50 flex items-start gap-2 text-slate-300"
                      >
                        <span className="text-cyan-400 font-bold">&bull;</span>
                        <span>{act}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
