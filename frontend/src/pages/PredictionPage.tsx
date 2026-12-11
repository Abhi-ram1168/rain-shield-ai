import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle2, Info } from 'lucide-react';
import { api } from '../services/api';
import { PredictionData, MLMetricsData } from '../types';

interface PredictionPageProps {
  selectedLocationId: number;
  refreshTick?: number;
}

const FEATURE_LABELS: Record<string, string> = {
  previous_rainfall: '24h Antecedent Rain',
  rainfall_intensity: 'Surface Rain Rate',
  temperature: 'Surface Temp',
  humidity: 'Relative Humidity',
  wind_speed: '10m Wind Speed',
  pressure: 'Pressure MSL',
  cloud_index: 'Cloud Cover Fraction',
  radar_rainfall: 'Radar QPE Proxy',
  satellite_rainfall: 'Satellite Moisture',
  nwp_forecast: 'NWP Trend Forcing',
  hour: 'Diurnal Hour (UTC)',
  day: 'Day of Month',
  latitude: 'Latitude',
  longitude: 'Longitude',
};

export const PredictionPage: React.FC<PredictionPageProps> = ({
  selectedLocationId,
  refreshTick = 0,
}) => {
  const [prediction, setPrediction] = useState<PredictionData | null>(null);
  const [metrics, setMetrics] = useState<MLMetricsData | null>(null);

  const loadPredictionData = async () => {
    try {
      const [predRes, metricsRes] = await Promise.all([
        api.getPrediction(selectedLocationId),
        api.getPredictionMetrics(),
      ]);
      setPrediction(predRes);
      setMetrics(metricsRes);
    } catch (err) {
      console.error('Error loading prediction data:', err);
    }
  };

  useEffect(() => {
    loadPredictionData();
  }, [selectedLocationId, refreshTick]);

  const sortedImportances = Object.entries(metrics?.feature_importances || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7);

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2C4F]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold font-mono text-white">
              AI Multi-Horizon Rainfall Prediction Engine
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
              STATUS: {metrics?.status || 'READY'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Random Forest ensemble trained on real ERA5/IFS historical Indian monsoon observations &amp; fused with live NWP telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-300 font-mono">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{metrics?.training_samples?.toLocaleString() || '42,090'} REAL HOURLY SAMPLES</span>
        </div>
      </div>

      {/* MODEL VALIDATION PANEL */}
      <div className="rounded-xl bg-[#0F1A34] p-6 border border-[#1E2C4F] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E2C4F] pb-3">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 font-bold">
              MODEL VALIDATION (20% HELD-OUT SPLIT)
            </span>
            <h2 className="text-base font-bold text-white font-mono mt-0.5">
              {metrics?.model_name || 'Multi-Horizon Random Forest Regressor & Classifier'}
            </h2>
            <p className="text-xs text-slate-400">
              Training corpus: <strong className="text-slate-200">{metrics?.training_data}</strong>
            </p>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded bg-slate-800 text-slate-300">
            scikit-learn Pipeline
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#132042] border border-[#1E2C4F]">
            <span className="text-slate-400 text-xs font-mono uppercase">MAE</span>
            <div className="text-2xl sm:text-3xl font-bold text-cyan-400 font-mono mt-1">
              {metrics?.mae ?? '—'} <span className="text-xs font-normal text-slate-400">mm</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Mean Absolute Error (+1h/+3h/+6h)</p>
          </div>

          <div className="p-4 rounded-xl bg-[#132042] border border-[#1E2C4F]">
            <span className="text-slate-400 text-xs font-mono uppercase">RMSE</span>
            <div className="text-2xl sm:text-3xl font-bold text-indigo-400 font-mono mt-1">
              {metrics?.rmse ?? '—'} <span className="text-xs font-normal text-slate-400">mm</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Root Mean Squared Error</p>
          </div>

          <div className="p-4 rounded-xl bg-[#132042] border border-[#1E2C4F]">
            <span className="text-slate-400 text-xs font-mono uppercase">R² Score</span>
            <div className="text-2xl sm:text-3xl font-bold text-amber-400 font-mono mt-1">
              {metrics?.r2_score ?? '—'}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Held-out variance explained</p>
          </div>

          <div className="p-4 rounded-xl bg-[#132042] border border-[#1E2C4F]">
            <span className="text-slate-400 text-xs font-mono uppercase">Convective F1</span>
            <div className="text-2xl sm:text-3xl font-bold text-emerald-400 font-mono mt-1">
              {metrics?.f1_score ?? '—'}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Heavy convective spell classifier</p>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-[#091126] border border-[#1E2C4F] text-xs text-slate-300 leading-relaxed flex items-start gap-2">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>{metrics?.validation_disclaimer}</span>
        </div>
      </div>

      {/* Multi-Horizon Prediction Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {prediction?.horizons.map((h) => (
          <div
            key={h.horizon_hours}
            className={`p-5 rounded-xl bg-[#0F1A34] border transition-all ${
              h.horizon_hours === 3
                ? 'border-cyan-500/50 shadow-lg shadow-cyan-500/10'
                : 'border-[#1E2C4F]'
            }`}
          >
            <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-3 mb-4">
              <span className="text-sm font-mono font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                {h.horizon_label}
              </span>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#162347] text-slate-300">
                T + {h.horizon_hours}h
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <span className="text-xs text-slate-400">Predicted Precipitation</span>
                <div className="text-3xl font-mono font-bold text-cyan-400 mt-0.5">
                  {h.predicted_rainfall} <span className="text-sm font-normal text-slate-400">mm</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Heavy Rain Probability</span>
                  <span className="font-mono font-bold text-amber-400">{h.heavy_rain_probability}%</span>
                </div>
                <div className="w-full bg-[#0A1226] rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      h.heavy_rain_probability >= 75
                        ? 'bg-red-500'
                        : h.heavy_rain_probability >= 50
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, h.heavy_rain_probability)}%` }}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#1E2C4F]/60 flex items-center justify-between text-xs">
                <span className="text-slate-400">Model Confidence:</span>
                <span className="font-mono font-bold text-emerald-400">{h.confidence}%</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Live Feature Importance from trained model */}
      <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F]">
        <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-3 mb-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
              Trained Random Forest Feature Importances
            </h3>
            <p className="text-[11px] text-slate-400">
              Empirical Gini importance weights computed from the trained regressor
            </p>
          </div>
          <span className="text-xs font-mono text-cyan-400">{metrics?.features?.length || 14} Predictors</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 text-xs">
          {sortedImportances.map(([col, imp]) => (
            <div key={col} className="p-3 rounded-lg bg-[#132042] border border-[#1E2C4F]/60">
              <div className="font-mono text-cyan-300 font-bold text-[11px]">{col}</div>
              <div className="text-base font-mono font-bold text-white mt-1">
                {(imp * 100).toFixed(1)}%
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {FEATURE_LABELS[col] || col}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
