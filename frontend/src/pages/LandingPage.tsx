import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  ArrowRight,
  CloudRain,
  Database,
  Cpu,
  Layers,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Activity,
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#070D1E] text-slate-100">
      {/* Top Operational Header Bar */}
      <div className="border-b border-[#162347] bg-[#0A1226] px-6 py-2.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3">
          <div className="font-mono text-cyan-400 font-bold tracking-wider">
            RAIN-SHIELD AI
          </div>
          <span className="text-slate-600">|</span>
          <div className="text-slate-300">
            Real-Time Rainfall &amp; Urban Inundation Intelligence
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-mono text-emerald-300 font-bold uppercase text-[10px] tracking-wider">
            LIVE TELEMETRY ACTIVE
          </span>
        </div>
      </div>

      {/* Hero Section */}
      <section className="relative px-6 py-20 lg:py-28 max-w-7xl mx-auto text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-medium mb-6">
          <ShieldAlert className="w-3.5 h-3.5" />
          AI/ML-Based Heavy Rainfall Early Warning &amp; Inundation Prediction System
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight font-mono text-white mb-4">
          RAIN-SHIELD AI
        </h1>

        <p className="text-xl sm:text-2xl font-semibold text-cyan-400 font-mono mb-6">
          &ldquo;Predict the rain. Map the risk. Warn before the flood.&rdquo;
        </p>

        <p className="text-base sm:text-lg text-slate-300 max-w-3xl mx-auto mb-10 leading-relaxed">
          An operational flood intelligence platform fusing live Open-Meteo NWP ensembles, RainViewer Doppler radar tiles, GloFAS river discharge feeds, Copernicus DEM elevation, and municipal stormwater drainage vectors into progressive-resolution early warnings.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            to="/dashboard"
            className="flex items-center gap-2 px-6 py-3.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-[#070D1E] font-bold text-sm font-mono tracking-wider transition-all shadow-lg shadow-cyan-500/20"
          >
            OPEN COMMAND CENTER
            <ArrowRight className="w-4 h-4" />
          </Link>

          <Link
            to="/map"
            className="flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#111D38] hover:bg-[#1A2A54] text-white border border-[#1E2C4F] font-semibold text-sm font-mono tracking-wider transition-all"
          >
            VIEW LIVE GIS RADAR MAP
            <MapPin className="w-4 h-4 text-cyan-400" />
          </Link>
        </div>
      </section>

      {/* Problem vs Solution */}
      <section className="px-6 py-16 bg-[#091126] border-y border-[#162347]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="p-8 rounded-xl bg-[#0F1A34] border border-red-500/30">
            <div className="flex items-center gap-2 text-red-400 font-mono font-bold text-sm uppercase mb-3">
              <AlertTriangle className="w-5 h-5" />
              The Operational Gap
            </div>
            <h3 className="text-xl font-bold text-white mb-3">
              Rainfall Forecasts Alone Do Not Prevent Urban Floods
            </h3>
            <p className="text-slate-300 text-sm leading-relaxed mb-4">
              Generic regional weather bulletins cannot tell municipal disaster teams which specific catchments will pond first or which arterial corridors will be submerged.
            </p>
            <ul className="space-y-2 text-xs text-slate-400">
              <li className="flex items-start gap-2">
                <span className="text-red-400 font-bold">&times;</span> Which low-lying wards will inundate first?
              </li>
              <li className="flex items-start gap-2">
                <span className="text-red-400 font-bold">&times;</span> Which hospital access roads and causeways will be cut off?
              </li>
              <li className="flex items-start gap-2">
                <span className="text-red-400 font-bold">&times;</span> How much lead time remains before stormwater outfalls overload?
              </li>
            </ul>
          </div>

          <div className="p-8 rounded-xl bg-[#0F1A34] border border-emerald-500/30">
            <div className="flex items-center gap-2 text-emerald-400 font-mono font-bold text-sm uppercase mb-3">
              <CheckCircle2 className="w-5 h-5" />
              The RAIN-SHIELD AI Pipeline
            </div>
            <h3 className="text-xl font-bold text-white mb-3">
              Live Progressive-Resolution Inundation Warning
            </h3>
            <p className="text-slate-300 text-sm leading-relaxed mb-4">
              Live atmospheric forcing is fused with terrain slope, soil moisture, river discharge, and stormwater drainage capacity to produce explainable flood risk scores and evacuation priorities.
            </p>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <span className="text-emerald-400 font-bold">&#10003;</span> Multi-horizon ML rainfall ensemble (+1h, +3h, +6h) trained on 42,000+ historical monsoon hours
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-400 font-bold">&#10003;</span> Live RainViewer Doppler radar overlay, GloFAS river discharge, and dynamic city monitoring
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-400 font-bold">&#10003;</span> Prioritized P1/P2/P3 evacuation matrix and 5-stage alert lifecycle tracking
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Architecture Flow */}
      <section className="px-6 py-16 max-w-7xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-xs font-mono uppercase tracking-widest text-cyan-400 font-semibold mb-2">
            INTEGRATED SYSTEM PIPELINE
          </h2>
          <p className="text-2xl font-bold text-white font-mono">
            How Live Telemetry Becomes Actionable Flood Intelligence
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
          {[
            { title: 'Radar & Satellite', sub: 'RainViewer + Cloud IR', icon: CloudRain },
            { title: 'NWP & Hydrology', sub: 'Open-Meteo + GloFAS', icon: Database },
            { title: 'AI Rainfall Model', sub: 'Random Forest Ensemble', icon: Cpu },
            { title: 'Data Adequacy', sub: '8-Channel Quality QC', icon: Activity },
            { title: 'Flood Risk Engine', sub: 'Progressive Hydrology', icon: Layers },
            { title: 'Authority Action', sub: 'P1 Evacuation & Alerts', icon: ShieldAlert },
          ].map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                className="p-4 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-col items-center justify-between"
              >
                <div className="w-10 h-10 rounded-lg bg-[#162347] text-cyan-400 flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold text-white font-mono mb-1">{step.title}</div>
                <div className="text-[11px] text-slate-400">{step.sub}</div>
                <div className="mt-3 text-[10px] font-mono text-cyan-500 font-bold">
                  STAGE 0{idx + 1}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="px-6 py-8 border-t border-[#162347] bg-[#070D1E] text-center text-xs text-slate-500 font-mono">
        <p>RAIN-SHIELD AI &bull; Heavy Rainfall Early Warning &amp; Urban Inundation Prediction Platform</p>
        <p className="mt-1 text-slate-600">Powered by FastAPI, scikit-learn, Open-Meteo NWP, GloFAS Flood API, RainViewer Radar, and Leaflet GIS.</p>
      </footer>
    </div>
  );
};
