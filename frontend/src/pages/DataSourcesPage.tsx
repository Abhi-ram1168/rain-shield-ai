import React, { useState, useEffect } from 'react';
import {
  Radio,
  KeyRound,
  RefreshCw,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { api } from '../services/api';
import { DataSourceItem, ProviderConfigData } from '../types';

interface DataSourcesPageProps {
  refreshTick?: number;
}

export const DataSourcesPage: React.FC<DataSourcesPageProps> = ({ refreshTick = 0 }) => {
  const [sources, setSources] = useState<DataSourceItem[]>([]);
  const [config, setConfig] = useState<ProviderConfigData | null>(null);
  const [owmKeyInput, setOwmKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadDataSources = async () => {
    try {
      const [srcRes, cfgRes] = await Promise.all([
        api.getDataSources(),
        api.getProviderConfig(),
      ]);
      setSources(srcRes);
      setConfig(cfgRes);
    } catch (err) {
      console.error('Error fetching data sources:', err);
    }
  };

  useEffect(() => {
    loadDataSources();
  }, [refreshTick]);

  const handleSyncNow = async () => {
    try {
      setSyncing(true);
      setStatusMsg(null);
      const res = await api.syncLiveWeather();
      setStatusMsg(`Synced ${res.synced_locations}/${res.total_locations} zones via ${res.providers_active.join(', ')}.`);
      await loadDataSources();
    } catch (err: any) {
      setStatusMsg(`Sync error: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingKey(true);
      setStatusMsg(null);
      const res = await api.saveProviderConfig(owmKeyInput);
      setConfig(res.config);
      setOwmKeyInput('');
      setStatusMsg(
        res.config.openweather_configured
          ? 'OpenWeatherMap API key saved and live stations synced.'
          : 'OpenWeatherMap API key cleared; using Open-Meteo, GloFAS & RainViewer feeds.'
      );
      await loadDataSources();
    } catch (err: any) {
      setStatusMsg(`Failed to save API key: ${err.message}`);
    } finally {
      setSavingKey(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2C4F]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold font-mono text-white">
              Live Multi-Source Telemetry &amp; Data Connectors
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/60">
              LIVE PIPELINE
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time meteorological, hydrological, radar, terrain, and GIS channels powering RAIN-SHIELD AI.
          </p>
        </div>

        <button
          onClick={handleSyncNow}
          disabled={syncing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-mono font-bold text-xs transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing All Feeds...' : 'Sync All Live Feeds'}
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 font-mono flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Active Data Feeds Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {sources.map((src) => {
          const isLive = src.status === 'LIVE';
          return (
            <div
              key={src.id}
              className="p-4 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between mb-2">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#162347] text-cyan-400 font-bold uppercase">
                    {src.category}
                  </span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase flex items-center gap-1 ${
                      isLive
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-600/40'
                        : 'bg-cyan-950/80 text-cyan-300 border border-cyan-600/40'
                    }`}
                  >
                    {isLive && <Radio className="w-2.5 h-2.5 animate-pulse" />}
                    {src.status}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-white font-mono">{src.name}</h3>
                <p className="text-xs text-slate-400 mt-1">{src.details}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#1E2C4F]/70 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Quality Score:</span>
                  <span className="font-mono font-bold text-emerald-400">{src.quality_percent}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Ingested Records:</span>
                  <span className="font-mono text-white">{src.record_count.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Connector Mode:</span>
                  <span className="font-mono text-cyan-300 font-bold">{src.mode}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 pt-1">
                  <span>Last Synced:</span>
                  <span className="font-mono text-slate-300">
                    {new Date(src.last_updated).toLocaleTimeString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Optional External API Key Enrichment */}
      <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E2C4F] pb-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              Weather Provider Configuration &amp; Optional API Key
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Open-Meteo NWP, GloFAS Flood API, RainViewer Radar, and Copernicus DEM run live with zero API keys. Optionally connect an OpenWeatherMap key for redundant surface AWS station telemetry.
            </p>
          </div>
          <span
            className={`text-xs font-mono px-2.5 py-1 rounded font-bold ${
              config?.openweather_configured
                ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
                : 'bg-[#132042] text-slate-300 border border-[#1E2C4F]'
            }`}
          >
            {config?.openweather_configured
              ? `OWM Key Active (${config.openweather_key_masked})`
              : 'Zero-Key Live Mode'}
          </span>
        </div>

        <form onSubmit={handleSaveKey} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-mono text-slate-300 mb-1">
              OpenWeatherMap API Key (Optional)
            </label>
            <input
              type="password"
              value={owmKeyInput}
              onChange={(e) => setOwmKeyInput(e.target.value)}
              placeholder="Paste OpenWeatherMap API key (or leave blank to clear)"
              className="w-full px-3 py-2 rounded-lg bg-[#070D1E] border border-[#1E2C4F] text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <button
            type="submit"
            disabled={savingKey}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs transition-all disabled:opacity-50"
          >
            {savingKey ? 'Saving & Syncing...' : 'Save Key & Re-Sync'}
          </button>
        </form>

        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[11px]">
          {(config?.built_in_live_providers || []).map((p, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F] flex items-center gap-2 text-slate-300"
            >
              <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{p}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
