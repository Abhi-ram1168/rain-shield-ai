import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Waves,
  Activity,
  Layers,
  Thermometer,
  Droplets,
  Wind,
  Gauge,
  Radio,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../services/api';
import { DashboardData, LocationData } from '../types';
import { RiskBadge } from '../components/RiskBadge';
import { DataAdequacyBar } from '../components/DataAdequacyBar';
import { ExplainabilityList } from '../components/ExplainabilityList';
import { LiveControlBar } from '../components/LiveControlBar';
import { RiskMap } from '../maps/RiskMap';

interface DashboardPageProps {
  selectedLocationId: number;
  onSelectLocationId?: (id: number) => void;
  refreshTick?: number;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  selectedLocationId,
  onSelectLocationId,
  refreshTick = 0,
}) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [locations, setLocations] = useState<LocationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [dashRes, locsRes] = await Promise.all([
        api.getDashboard(selectedLocationId),
        api.getLocations(),
      ]);
      setData(dashRes);
      setLocations(locsRes);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to RAIN-SHIELD AI backend');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedLocationId, refreshTick]);

  const handleLocationClick = (locId: number) => {
    if (onSelectLocationId) {
      onSelectLocationId(locId);
    }
  };

  if (loading && !data) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-12 h-12 rounded-full border-4 border-cyan-500/20 border-t-cyan-500 animate-spin mb-4" />
        <p className="text-sm font-mono text-cyan-400">Syncing Live Meteorological &amp; Hydrological Telemetry...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-8">
        <div className="rounded-xl border border-red-500/40 bg-red-950/20 p-6 text-center max-w-lg mx-auto">
          <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <h3 className="font-bold text-white text-base mb-1">Backend Connection Degraded</h3>
          <p className="text-xs text-slate-300 mb-4">{error}</p>
          <button
            onClick={loadData}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const {
    kpi,
    weather,
    risk,
    high_risk_locations,
    rainfall_forecast,
    location,
    shelters = [],
    hospitals = [],
    roads = [],
    river_discharge_m3s,
    radar_tile_url,
    system_status,
  } = data;

  const currentScore = kpi.inundation_risk_score ?? kpi.flood_probability ?? 0;
  const depthMin = kpi.estimated_depth_min_cm ?? risk.depth_estimate?.estimated_depth_min_cm ?? 0;
  const depthMax = kpi.estimated_depth_max_cm ?? risk.depth_estimate?.estimated_depth_max_cm ?? 2;
  const uncertainty = kpi.uncertainty_cm ?? risk.depth_estimate?.uncertainty_cm ?? 2;

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto space-y-5">
      <LiveControlBar
        selectedLocationId={location.id}
        selectedLocationName={`${location.name} (${location.city})`}
        onDataUpdated={loadData}
        simulationActive={data.simulation_active}
        providersActive={system_status?.providers_active || []}
        lastSync={system_status?.last_live_sync}
      />

      {/* TOP KPI STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
              Monitored Sector
            </span>
            <div className="font-mono font-bold text-white text-sm truncate mt-0.5">
              {location.name}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {location.city} &bull; {location.zone_code}
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#1E2C4F] flex items-center justify-between">
            <span className="text-[10px] text-cyan-400 font-mono font-bold">
              {kpi.prediction_resolution}
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              Pop: {location.population_exposure.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                Inundation Risk
              </span>
              <RiskBadge level={kpi.risk_level} size="sm" />
            </div>
            <div
              className={`text-2xl sm:text-3xl font-mono font-bold mt-1 ${
                currentScore >= 75
                  ? 'text-red-400'
                  : currentScore >= 50
                  ? 'text-orange-400'
                  : currentScore >= 25
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {currentScore}
              <span className="text-xs font-normal text-slate-400">/100</span>
            </div>
          </div>
          <div className="text-[10px] text-slate-400 pt-1 border-t border-[#1E2C4F] flex justify-between">
            <span>Risk Tier:</span>
            <strong className="text-slate-200 font-mono">{kpi.risk_level}</strong>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
              Live Precipitation
            </span>
            <div className="text-2xl sm:text-3xl font-mono font-bold text-cyan-400 mt-1">
              {kpi.rainfall_intensity}{' '}
              <span className="text-xs font-normal text-slate-400">mm/hr</span>
            </div>
          </div>
          <div className="text-[10px] text-slate-400 pt-1 border-t border-[#1E2C4F] flex justify-between">
            <span>24h Total:</span>
            <span className="text-cyan-300 font-mono">{weather.cumulative_rainfall_24h} mm</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0F1A34] border border-cyan-500/30 flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
              Estimated Depth
            </span>
            <div className="text-xl sm:text-2xl font-mono font-bold text-white mt-1">
              {depthMin}–{depthMax} <span className="text-xs font-normal text-slate-400">cm</span>
            </div>
          </div>
          <div className="text-[10px] text-slate-400 pt-1 border-t border-[#1E2C4F] flex justify-between">
            <span>Uncertainty:</span>
            <span className="text-amber-300 font-mono font-bold">±{uncertainty} cm</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
              Model Confidence
            </span>
            <div className="text-2xl sm:text-3xl font-mono font-bold text-emerald-400 mt-1">
              {kpi.confidence}%
            </div>
          </div>
          <div className="text-[10px] text-slate-400 pt-1 border-t border-[#1E2C4F] flex justify-between">
            <span>Adequacy:</span>
            <strong className="text-emerald-300 font-mono">{kpi.data_adequacy}%</strong>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
              Lead Time
            </span>
            <div className="text-2xl sm:text-3xl font-mono font-bold text-amber-400 mt-1">
              {risk.lead_time_minutes} <span className="text-xs font-normal text-slate-400">min</span>
            </div>
          </div>
          <div className="text-[10px] text-slate-400 pt-1 border-t border-[#1E2C4F] flex justify-between">
            <span>Heavy Rain Prob:</span>
            <span className="text-amber-300 font-mono">{kpi.heavy_rain_probability}%</span>
          </div>
        </div>
      </div>

      {/* LIVE METEOROLOGICAL TELEMETRY RIBBON */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="px-3 py-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Thermometer className="w-3.5 h-3.5 text-amber-400" /> Temp
          </span>
          <span className="font-mono font-bold text-white">{weather.temperature}°C</span>
        </div>
        <div className="px-3 py-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Droplets className="w-3.5 h-3.5 text-cyan-400" /> Humidity
          </span>
          <span className="font-mono font-bold text-white">{weather.humidity}%</span>
        </div>
        <div className="px-3 py-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5 text-indigo-400" /> Wind
          </span>
          <span className="font-mono font-bold text-white">{weather.wind_speed} km/h</span>
        </div>
        <div className="px-3 py-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-emerald-400" /> Pressure MSL
          </span>
          <span className="font-mono font-bold text-white">{weather.pressure} hPa</span>
        </div>
        <div className="px-3 py-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-cyan-400" /> Radar
          </span>
          <span className="font-mono font-bold text-white">{weather.radar_reflectivity} dBZ</span>
        </div>
        <div className="px-3 py-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Waves className="w-3.5 h-3.5 text-blue-400" /> River Flow
          </span>
          <span className="font-mono font-bold text-cyan-300">
            {river_discharge_m3s !== null && river_discharge_m3s !== undefined
              ? `${river_discharge_m3s} m³/s`
              : `${location.distance_to_water}m`}
          </span>
        </div>
      </div>

      {/* HERO GIS RISK MAP & EXPLAINABLE FACTORS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] p-3 sm:p-4 flex flex-col space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2C4F] pb-2.5">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                Interactive GIS Inundation &amp; Live Radar Map
              </h3>
              {radar_tile_url && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                  Live Radar Overlay
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Click any zone polygon to inspect hydrology
            </span>
          </div>

          <RiskMap
            locations={locations}
            selectedLocation={location}
            riskData={risk}
            weatherData={weather}
            shelters={shelters}
            hospitals={hospitals}
            roads={roads}
            allLocationsSummary={high_risk_locations}
            radarTileUrl={radar_tile_url}
            onSelectLocation={(loc) => handleLocationClick(loc.id)}
            heightClass="h-[520px] lg:h-[640px]"
            showInspectorPanel={false}
          />

          <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
            <span className="text-slate-400 font-mono text-[10px] shrink-0">Monitored Sectors:</span>
            {locations.map((loc) => (
              <button
                key={loc.id}
                onClick={() => handleLocationClick(loc.id)}
                className={`px-2.5 py-1 rounded-md font-mono text-[11px] whitespace-nowrap border transition-all ${
                  loc.id === location.id
                    ? 'bg-cyan-600 text-white border-cyan-400 font-bold shadow-sm'
                    : 'bg-[#132042] text-slate-300 border-[#1E2C4F] hover:border-slate-500'
                }`}
              >
                {loc.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <ExplainabilityList
            factors={risk.top_factors}
            contributions={risk.contributions}
            inundationRiskScore={currentScore}
            riskLevel={kpi.risk_level}
          />

          <div className="p-4 rounded-xl bg-[#0F1A34] border border-cyan-500/30 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-2">
              <span className="text-xs font-mono uppercase font-bold text-cyan-300 flex items-center gap-1.5">
                <Waves className="w-4 h-4 text-cyan-400" />
                Inundation Depth Envelope
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                <strong className="text-white">{kpi.prediction_resolution}</strong>
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#070D1E] border border-slate-700/60 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono text-slate-400 block uppercase">Estimated Depth</span>
                <div className="text-2xl font-mono font-bold text-white mt-0.5">
                  {depthMin}–{depthMax} <span className="text-xs font-normal text-slate-400">cm</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-mono text-slate-400 block uppercase">Uncertainty</span>
                <div className="text-base font-mono font-bold text-amber-400 mt-0.5">
                  ±{uncertainty} cm
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              {risk.depth_estimate?.disclaimer}
            </p>
          </div>
        </div>
      </div>

      {/* DATA ADEQUACY & FORECAST CHART */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <DataAdequacyBar
          adequacy={risk.data_adequacy}
          predictionResolution={kpi.prediction_resolution}
          confidencePercent={kpi.confidence}
        />

        <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3 border-b border-[#1E2C4F] pb-2.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                Multi-Horizon Rainfall Forecast (+1h to +6h)
              </h3>
              <p className="text-[11px] text-slate-400">Random Forest Ensemble + Live Open-Meteo NWP</p>
            </div>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
              Live NWP + ML
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rainfall_forecast} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="rainGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="intensityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F97316" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#F97316" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1A2A52" />
                <XAxis dataKey="time" stroke="#64748B" fontSize={11} fontStyle="mono" />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070D1E',
                    borderColor: '#1E2C4F',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rainfall"
                  name="Accumulated Rain (mm)"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#rainGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="intensity"
                  name="Hourly Rate (mm/hr)"
                  stroke="#F97316"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#intensityGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-[#1E2C4F]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" /> Cumulative Forecast (mm)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" /> Hourly Rate (mm/hr)
            </span>
          </div>
        </div>
      </div>

      {/* LOCATION COMPARISON TABLE */}
      <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 border-b border-[#1E2C4F] pb-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              Monitored Catchments &amp; Live Risk Ranking
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Click any sector to focus the GIS map and inspect live telemetry
            </p>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {high_risk_locations.length} Active Zones
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#132042] text-slate-400 font-mono uppercase text-[10px] border-b border-[#1E2C4F]">
              <tr>
                <th className="p-2.5">Rank</th>
                <th className="p-2.5">Zone Name</th>
                <th className="p-2.5">City</th>
                <th className="p-2.5">Inundation Risk</th>
                <th className="p-2.5">Risk Level</th>
                <th className="p-2.5">Estimated Depth</th>
                <th className="p-2.5">Rain (3h)</th>
                <th className="p-2.5">Population</th>
                <th className="p-2.5">Resolution</th>
                <th className="p-2.5">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2A52] text-slate-300">
              {high_risk_locations.map((item, idx) => {
                const isCurrent = item.location_id === location.id;
                const score = item.inundation_risk_score ?? item.flood_probability;

                return (
                  <tr
                    key={item.location_id}
                    onClick={() => handleLocationClick(item.location_id)}
                    className={`cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-cyan-950/30 font-semibold border-l-4 border-l-cyan-400'
                        : 'hover:bg-[#15244C]'
                    }`}
                  >
                    <td className="p-2.5 font-mono font-bold text-cyan-400">#{idx + 1}</td>
                    <td className="p-2.5 font-medium text-white flex items-center gap-1.5">
                      {isCurrent && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />}
                      {item.name}
                    </td>
                    <td className="p-2.5 text-slate-400">{item.city}</td>
                    <td className="p-2.5 font-mono font-bold text-white">
                      <span className={score >= 75 ? 'text-red-400' : score >= 50 ? 'text-orange-300' : 'text-slate-200'}>
                        {score}/100
                      </span>
                    </td>
                    <td className="p-2.5">
                      <RiskBadge level={item.risk_level} size="sm" />
                    </td>
                    <td className="p-2.5 font-mono text-cyan-300 font-medium">
                      {item.estimated_depth_range || '0–2 cm'}
                    </td>
                    <td className="p-2.5 font-mono">{item.rainfall} mm</td>
                    <td className="p-2.5 font-mono text-slate-400">{item.population.toLocaleString()}</td>
                    <td className="p-2.5 font-mono text-[10px] text-cyan-300">{item.resolution}</td>
                    <td className="p-2.5 font-mono text-emerald-400">{item.confidence}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
