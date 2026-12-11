import React, { useState, useEffect } from 'react';
import {
  Menu,
  Clock,
  AlertTriangle,
  MapPin,
  Radio,
  XCircle,
  RefreshCw,
  Plus,
  X,
} from 'lucide-react';
import { LocationData, SystemStatusInfo } from '../types';
import { api } from '../services/api';

interface HeaderProps {
  onToggleSidebar: () => void;
  locations: LocationData[];
  selectedLocationId: number;
  onSelectLocation: (id: number) => void;
  activeAlertsCount?: number;
  onDataSynced?: () => void;
  onLocationAdded?: (newLoc: LocationData) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  locations = [],
  selectedLocationId,
  onSelectLocation,
  activeAlertsCount = 0,
  onDataSynced,
  onLocationAdded,
}) => {
  const [timeStr, setTimeStr] = useState<string>('');
  const [healthStatus, setHealthStatus] = useState<SystemStatusInfo | null>(null);
  const [backendError, setBackendError] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);

  // Add City / Zone modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [drainageCap, setDrainageCap] = useState(65);
  const [hasDrainage, setHasDrainage] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) + ' IST'
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const checkHealth = async () => {
    try {
      const res = await api.getHealth();
      setHealthStatus(res);
      setBackendError(false);
    } catch {
      setBackendError(true);
    }
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleQuickSync = async () => {
    try {
      setSyncing(true);
      await api.syncLiveWeather();
      await checkHealth();
      if (onDataSynced) onDataSynced();
    } catch (err) {
      console.error('Quick live sync failed:', err);
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    try {
      setCreating(true);
      setCreateErr(null);
      const created = await api.createLocation({
        city_query: cityQuery.trim(),
        zone_name: zoneName.trim() || undefined,
        drainage_capacity: drainageCap,
        has_drainage_network: hasDrainage,
      });
      setAddModalOpen(false);
      setCityQuery('');
      setZoneName('');
      if (onLocationAdded) onLocationAdded(created);
    } catch (err: any) {
      setCreateErr(err.message || 'Could not resolve city.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 min-h-16 bg-[#070D1E]/95 backdrop-blur-md border-b border-[#162347] px-4 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Mobile Toggle & Zone Selector */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-lg bg-[#111D38] text-slate-300 hover:text-white border border-[#1E2C4F] lg:hidden"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 bg-[#0F1A34] px-3 py-1.5 rounded-lg border border-[#1E2C4F]">
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-xs text-slate-400 hidden sm:inline">Monitored Zone:</span>
            <select
              value={selectedLocationId}
              onChange={(e) => onSelectLocation(Number(e.target.value))}
              className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer pr-1"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id} className="bg-[#0F1A34] text-white">
                  {loc.name} ({loc.city})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111D38] hover:bg-[#192A52] text-cyan-300 border border-[#1E2C4F] hover:border-cyan-500/40 text-xs font-mono font-semibold transition-all"
            title="Monitor any new city or catchment live"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Monitor City</span>
          </button>
        </div>

        {/* Right: Live Operational Status Bar */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {!backendError ? (
            <div className="flex items-center gap-1.5 text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-1 rounded-md font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>SYSTEM ONLINE</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-red-300 bg-red-950/80 border border-red-500/80 px-2.5 py-1 rounded-md font-bold animate-pulse">
              <XCircle className="w-3.5 h-3.5 text-red-400" />
              <span>BACKEND OFFLINE</span>
            </div>
          )}

          <div className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded bg-[#111D38] border border-[#1E2C4F] text-slate-300 text-[11px]">
            <span className={`w-1.5 h-1.5 rounded-full ${healthStatus?.ml_ready ? 'bg-cyan-400' : 'bg-amber-400'}`} />
            <span>ML READY</span>
          </div>

          <button
            onClick={handleQuickSync}
            disabled={syncing}
            title="Refresh live weather, radar, and river discharge telemetry"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold uppercase transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'SYNCING' : healthStatus?.data_mode || 'LIVE TELEMETRY'}</span>
          </button>

          {activeAlertsCount > 0 && (
            <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded bg-red-950/60 border border-red-500/40 text-red-300 text-[11px]">
              <AlertTriangle className="w-3 h-3 text-red-400" />
              <span>{activeAlertsCount} ALERTS</span>
            </div>
          )}

          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F1A34] border border-[#1E2C4F] text-slate-400 text-[11px]">
            <Clock className="w-3 h-3 text-slate-400" />
            <span>{timeStr}</span>
          </div>
        </div>
      </header>

      {/* Add Live City / Catchment Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-[#0F1A34] border border-[#1E2C4F] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-3">
              <div>
                <h3 className="text-sm font-bold font-mono text-white">Add Live Monitored Zone</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Resolves coordinates, DEM elevation, live NWP weather & GloFAS river discharge automatically.
                </p>
              </div>
              <button onClick={() => setAddModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLocation} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-mono mb-1">City / Town Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Bengaluru, Kolkata, Pune, Patna, Kochi"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070D1E] border border-[#1E2C4F] text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-mono mb-1">Catchment / Ward Label (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g., Bellandur Lake Basin"
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070D1E] border border-[#1E2C4F] text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-mono mb-1">Drainage Capacity ({drainageCap}%)</label>
                  <input
                    type="range"
                    min={15}
                    max={95}
                    value={drainageCap}
                    onChange={(e) => setDrainageCap(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <label className="flex items-center gap-2 text-slate-300 mt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasDrainage}
                    onChange={(e) => setHasDrainage(e.target.checked)}
                    className="rounded bg-[#070D1E] border-[#1E2C4F] text-cyan-500"
                  />
                  <span>Stormwater GIS Available</span>
                </label>
              </div>

              {createErr && (
                <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-500/40 text-red-300 text-[11px]">
                  {createErr}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg bg-[#142247] text-slate-300 hover:text-white font-mono"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold font-mono disabled:opacity-50"
                >
                  {creating ? 'Resolving & Syncing...' : 'Add & Sync Live'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
