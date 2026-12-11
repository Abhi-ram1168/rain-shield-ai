import React, { useState, useEffect } from 'react';
import { RiskMap } from '../maps/RiskMap';
import { api } from '../services/api';
import { LocationData, RiskData, AuthorityData, DashboardData, PredictionData } from '../types';
import { RiskBadge } from '../components/RiskBadge';
import { ExplainabilityList } from '../components/ExplainabilityList';
import { MapPin } from 'lucide-react';

interface MapPageProps {
  selectedLocationId: number;
  onSelectLocationId: (id: number) => void;
  refreshTick?: number;
}

export const MapPage: React.FC<MapPageProps> = ({
  selectedLocationId,
  onSelectLocationId,
  refreshTick = 0,
}) => {
  const [locations, setLocations] = useState<LocationData[]>([]);
  const [selectedLoc, setSelectedLoc] = useState<LocationData | null>(null);
  const [riskData, setRiskData] = useState<RiskData | null>(null);
  const [authorityData, setAuthorityData] = useState<AuthorityData | null>(null);
  const [dashData, setDashData] = useState<DashboardData | null>(null);
  const [predictionData, setPredictionData] = useState<PredictionData | null>(null);

  const loadMapData = async () => {
    try {
      const [locsRes, riskRes, authRes, dashRes, predRes] = await Promise.all([
        api.getLocations(),
        api.getRisk(selectedLocationId),
        api.getAuthority(),
        api.getDashboard(selectedLocationId),
        api.getPrediction(selectedLocationId),
      ]);
      setLocations(locsRes);
      setRiskData(riskRes);
      setAuthorityData(authRes);
      setDashData(dashRes);
      setPredictionData(predRes);

      const curr = locsRes.find((l) => l.id === selectedLocationId) || locsRes[0];
      setSelectedLoc(curr);
    } catch (err) {
      console.error('Error loading GIS map data:', err);
    }
  };

  useEffect(() => {
    loadMapData();
  }, [selectedLocationId, refreshTick]);

  const handleZoneClick = (loc: LocationData) => {
    setSelectedLoc(loc);
    onSelectLocationId(loc.id);
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2C4F]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold font-mono text-white">GIS Risk Map &amp; Live Radar Inspector</h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
              Live RainViewer + Leaflet GIS
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Spatial delineation of flood inundation polygons, live Doppler radar tiles, stormwater conduits, relief shelters, and hospitals.
          </p>
        </div>

        {selectedLoc && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] text-xs">
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-300 font-semibold">{selectedLoc.name}</span>
            <RiskBadge level={riskData?.risk_level || 'LOW'} size="sm" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <RiskMap
            locations={locations}
            selectedLocation={selectedLoc}
            riskData={riskData}
            weatherData={dashData?.weather}
            predictionData={predictionData}
            shelters={authorityData?.shelters || []}
            hospitals={authorityData?.hospitals || []}
            roads={authorityData?.roads || []}
            allLocationsSummary={dashData?.high_risk_locations || []}
            radarTileUrl={dashData?.radar_tile_url}
            onSelectLocation={handleZoneClick}
          />

          <div className="p-3 rounded-xl bg-[#0F1A34] border border-[#1E2C4F] flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-mono text-[11px] shrink-0">Monitored Sectors:</span>
            {locations.map((l) => (
              <button
                key={l.id}
                onClick={() => handleZoneClick(l)}
                className={`px-2.5 py-1 rounded-md font-mono text-[11px] whitespace-nowrap border transition-all ${
                  l.id === selectedLoc?.id
                    ? 'bg-cyan-600 text-white border-cyan-400 font-bold'
                    : 'bg-[#132042] text-slate-300 border-[#1E2C4F] hover:border-slate-500'
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F] space-y-4">
            <div className="flex items-start justify-between border-b border-[#1E2C4F] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 font-bold">
                  Spatial Inspector Detail
                </span>
                <h2 className="text-base font-bold text-white font-mono mt-0.5">
                  {selectedLoc?.name || 'Sector Inspection'}
                </h2>
                <div className="text-xs text-slate-400">
                  {selectedLoc?.city} &bull; Zone: {selectedLoc?.zone_code}
                </div>
              </div>
              <RiskBadge level={riskData?.risk_level || 'LOW'} size="md" />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60">
                <span className="text-slate-400 text-[11px]">Live Rain (3h)</span>
                <div className="font-mono font-bold text-white text-base mt-0.5">
                  {dashData?.kpi.current_rainfall ?? 0} mm
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60">
                <span className="text-slate-400 text-[11px]">Inundation Risk</span>
                <div className="font-mono font-bold text-red-400 text-base mt-0.5">
                  {riskData?.inundation_risk_score ?? 0} / 100
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60">
                <span className="text-slate-400 text-[11px]">Est. Depth</span>
                <div className="font-mono font-bold text-amber-300 text-sm mt-0.5">
                  {riskData?.depth_estimate
                    ? `${riskData.depth_estimate.estimated_depth_min_cm}–${riskData.depth_estimate.estimated_depth_max_cm} cm`
                    : '0–2 cm'}
                  <span className="text-[10px] text-slate-400 font-normal ml-1">
                    (±{riskData?.depth_estimate?.uncertainty_cm ?? 2}cm)
                  </span>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60">
                <span className="text-slate-400 text-[11px]">Lead Time</span>
                <div className="font-mono font-bold text-white text-base mt-0.5">
                  {Math.floor((riskData?.lead_time_minutes || 240) / 60)}h{' '}
                  {(riskData?.lead_time_minutes || 240) % 60}m
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#132042] border border-[#1E2C4F]/60 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Prediction Resolution:</span>
                <span className="font-mono font-bold text-cyan-300">
                  {riskData?.prediction_resolution || 'ZONE LEVEL'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Data Confidence:</span>
                <span className="font-mono font-bold text-emerald-400">
                  {riskData?.overall_confidence || 85}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">DEM Elevation:</span>
                <span className="font-mono text-white">{selectedLoc?.elevation}m ASL</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Soil Saturation:</span>
                <span className="font-mono text-amber-300">{selectedLoc?.soil_saturation}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Population Exposure:</span>
                <span className="font-mono text-white">
                  {selectedLoc?.population_exposure.toLocaleString()}
                </span>
              </div>
            </div>

            {riskData && (
              <ExplainabilityList
                factors={riskData.top_factors}
                contributions={riskData.contributions}
                inundationRiskScore={riskData.inundation_risk_score}
                riskLevel={riskData.risk_level}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
