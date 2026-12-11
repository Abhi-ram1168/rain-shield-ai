import React, { useState } from 'react';
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  Popup,
  Circle,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import {
  LocationData,
  RiskData,
  WeatherData,
  PredictionData,
  ShelterItem,
  HospitalItem,
  RoadItem,
  HighRiskLocationItem,
} from '../types';
import { RiskBadge } from '../components/RiskBadge';
import {
  Shield,
  Cross,
  Truck,
  Layers,
  X,
} from 'lucide-react';

const createCustomIcon = (bgColor: string, iconHtml: string) => {
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `<div style="background-color: ${bgColor}; width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 2px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.6);">${iconHtml}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
  });
};

const shelterIcon = createCustomIcon(
  '#059669',
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>'
);
const hospitalIcon = createCustomIcon(
  '#DC2626',
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>'
);
const roadClosedIcon = createCustomIcon(
  '#991B1B',
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>'
);
const roadOpenIcon = createCustomIcon(
  '#D97706',
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>'
);

interface MapControllerProps {
  center: [number, number];
}

const MapController: React.FC<MapControllerProps> = ({ center }) => {
  const map = useMap();
  React.useEffect(() => {
    map.setView(center, 12);
  }, [center[0], center[1], map]);
  return null;
};

interface RiskMapProps {
  locations: LocationData[];
  selectedLocation: LocationData | null;
  riskData: RiskData | null;
  weatherData?: WeatherData | null;
  predictionData?: PredictionData | null;
  shelters?: ShelterItem[];
  hospitals?: HospitalItem[];
  roads?: RoadItem[];
  allLocationsSummary?: HighRiskLocationItem[];
  radarTileUrl?: string | null;
  onSelectLocation?: (loc: LocationData) => void;
  heightClass?: string;
  showInspectorPanel?: boolean;
}

export const RiskMap: React.FC<RiskMapProps> = ({
  locations = [],
  selectedLocation,
  riskData,
  weatherData,
  predictionData,
  shelters = [],
  hospitals = [],
  roads = [],
  allLocationsSummary = [],
  radarTileUrl,
  onSelectLocation,
  heightClass = 'h-[600px]',
  showInspectorPanel = true,
}) => {
  const [layersOpen, setLayersOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);

  const [layers, setLayers] = useState({
    inundationRisk: true,
    liveRadar: true,
    rainfallIntensity: true,
    predictedRainfall: true,
    drainageNetwork: true,
    roads: true,
    hospitals: true,
    shelters: true,
    rivers: true,
  });

  const toggleLayer = (key: keyof typeof layers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const centerLat = selectedLocation?.latitude || 17.3753;
  const centerLng = selectedLocation?.longitude || 78.4744;

  const currentInundationScore =
    riskData?.inundation_risk_score ?? riskData?.flood_probability ?? 25.0;

  const summaryById = React.useMemo(() => {
    const map: Record<number, HighRiskLocationItem> = {};
    allLocationsSummary.forEach((item) => {
      map[item.location_id] = item;
    });
    return map;
  }, [allLocationsSummary]);

  const locById = React.useMemo(() => {
    const map: Record<number, LocationData> = {};
    locations.forEach((l) => {
      map[l.id] = l;
    });
    return map;
  }, [locations]);

  const getZoneMetrics = (loc: LocationData) => {
    const isCurrent = selectedLocation?.id === loc.id;
    const summary = summaryById[loc.id];
    const score = isCurrent
      ? currentInundationScore
      : summary?.inundation_risk_score ?? 30.0;
    const level = isCurrent
      ? riskData?.risk_level || 'LOW'
      : summary?.risk_level || (score >= 75 ? 'CRITICAL' : score >= 50 ? 'HIGH' : score >= 25 ? 'MEDIUM' : 'LOW');
    const depthStr = isCurrent
      ? `${riskData?.depth_estimate?.estimated_depth_min_cm ?? 0}–${riskData?.depth_estimate?.estimated_depth_max_cm ?? 2} cm (±${riskData?.depth_estimate?.uncertainty_cm ?? 2} cm)`
      : summary?.estimated_depth_range || '0–4 cm';
    return { score, level, depthStr };
  };

  const getRiskStyle = (loc: LocationData) => {
    const isCurrent = selectedLocation?.id === loc.id;
    const { score } = getZoneMetrics(loc);

    let fillColor = '#10B981';
    if (score >= 75.0) fillColor = '#991B1B';
    else if (score >= 50.0) fillColor = '#EF4444';
    else if (score >= 25.0) fillColor = '#F59E0B';

    return {
      fillColor,
      weight: isCurrent ? 3.5 : 1.5,
      opacity: 0.95,
      color: isCurrent ? '#38BDF8' : '#CBD5E1',
      dashArray: isCurrent ? '4' : '',
      fillOpacity: isCurrent ? 0.55 : 0.35,
    };
  };

  const handleZoneClick = (loc: LocationData) => {
    setInspectorOpen(true);
    if (onSelectLocation) onSelectLocation(loc);
  };

  const activeDepthMin = riskData?.depth_estimate?.estimated_depth_min_cm ?? 0;
  const activeDepthMax = riskData?.depth_estimate?.estimated_depth_max_cm ?? 2;
  const activeUncertainty = riskData?.depth_estimate?.uncertainty_cm ?? 2;

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#1E2C4F] bg-[#070D1E]`}>
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={12}
        zoomControl={false}
        scrollWheelZoom={true}
        className="w-full h-full z-10"
      >
        <MapController center={[centerLat, centerLng]} />
        <ZoomControl position="bottomright" />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="osm-dark-tiles"
        />

        {/* LIVE RAINVIEWER DOPPLER RADAR OVERLAY */}
        {layers.liveRadar && radarTileUrl && (
          <TileLayer
            url={radarTileUrl}
            opacity={0.55}
            zIndex={200}
            maxNativeZoom={7}
            maxZoom={18}
            attribution='Radar &copy; <a href="https://www.rainviewer.com/">RainViewer</a>'
          />
        )}

        {/* INUNDATION RISK POLYGONS */}
        {layers.inundationRisk &&
          locations.map((loc) => {
            if (!loc.polygon_geojson) return null;
            let parsedGeo: any = null;
            try {
              parsedGeo = JSON.parse(loc.polygon_geojson);
            } catch {
              return null;
            }
            const zm = getZoneMetrics(loc);

            return (
              <GeoJSON
                key={`zone-poly-${loc.id}-${selectedLocation?.id}-${zm.score}`}
                data={parsedGeo}
                style={() => getRiskStyle(loc)}
                eventHandlers={{
                  click: () => handleZoneClick(loc),
                }}
              >
                <Popup>
                  <div className="p-1 min-w-[220px] text-xs font-sans">
                    <div className="font-bold text-sm text-white mb-0.5">{loc.name}</div>
                    <div className="text-slate-300 text-[11px] mb-2">
                      {loc.city} &bull; Zone: <span className="font-mono text-cyan-300">{loc.zone_code}</span>
                    </div>

                    <div className="space-y-1 py-1.5 border-t border-slate-700/60 text-slate-300 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Inundation Risk:</span>
                        <span className="font-mono font-bold text-red-400">{zm.score}/100</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Estimated Depth:</span>
                        <span className="font-mono font-bold text-cyan-300">{zm.depthStr}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Resolution:</span>
                        <span className="font-mono text-cyan-300">
                          {loc.has_high_res_dem && loc.has_drainage_network ? 'LOCALIZED' : 'ZONE LEVEL'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Drainage Capacity:</span>
                        <span className="font-mono text-white">{loc.drainage_capacity}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Elevation:</span>
                        <span className="font-mono text-white">{loc.elevation}m ASL</span>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-700/60 flex items-center justify-between">
                      <RiskBadge level={zm.level} size="sm" />
                      <button
                        onClick={() => handleZoneClick(loc)}
                        className="text-[10px] font-mono font-bold text-cyan-400 hover:text-cyan-300 uppercase tracking-wider"
                      >
                        Inspect Zone &rarr;
                      </button>
                    </div>
                  </div>
                </Popup>
              </GeoJSON>
            );
          })}

        {layers.rainfallIntensity && (
          <Circle
            center={[centerLat, centerLng]}
            radius={1800}
            pathOptions={{
              color: weatherData && weatherData.rainfall_intensity >= 20 ? '#EF4444' : '#38BDF8',
              fillColor: weatherData && weatherData.rainfall_intensity >= 20 ? '#EF4444' : '#38BDF8',
              fillOpacity: 0.16,
              weight: 2,
              dashArray: '4, 6',
            }}
          />
        )}

        {layers.predictedRainfall && (
          <Circle
            center={[centerLat + 0.005, centerLng + 0.005]}
            radius={2400}
            pathOptions={{
              color: '#818CF8',
              fillColor: '#818CF8',
              fillOpacity: 0.1,
              weight: 1.5,
              dashArray: '2, 4',
            }}
          />
        )}

        {layers.drainageNetwork &&
          locations.map((loc) => {
            if (!loc.drainage_geojson) return null;
            let parsedDrainage: any = null;
            try {
              parsedDrainage = JSON.parse(loc.drainage_geojson);
            } catch {
              return null;
            }
            return (
              <GeoJSON
                key={`drainage-lines-${loc.id}`}
                data={parsedDrainage}
                style={() => ({
                  color: '#06B6D4',
                  weight: 3.5,
                  opacity: 0.95,
                  dashArray: '6, 6',
                })}
              >
                <Popup>
                  <div className="p-1 text-xs text-slate-200">
                    <span className="font-bold text-cyan-400">Municipal Stormwater Drainage Conduit</span>
                    <p className="mt-1 text-[11px] text-slate-300">
                      Sector: {loc.name} &bull; Capacity: <strong className="text-white">{loc.drainage_capacity}%</strong>
                    </p>
                  </div>
                </Popup>
              </GeoJSON>
            );
          })}

        {layers.rivers &&
          locations.map((loc) => {
            if (!loc.rivers_geojson) return null;
            let parsedRiver: any = null;
            try {
              parsedRiver = JSON.parse(loc.rivers_geojson);
            } catch {
              return null;
            }
            return (
              <GeoJSON
                key={`rivers-lines-${loc.id}`}
                data={parsedRiver}
                style={() => ({
                  color: '#2563EB',
                  weight: 6,
                  opacity: 0.9,
                })}
              >
                <Popup>
                  <div className="p-1 text-xs text-slate-200">
                    <span className="font-bold text-blue-400">Active River Channel / Drainage Canal</span>
                    <p className="mt-1 text-[11px] text-slate-300">{loc.name}</p>
                  </div>
                </Popup>
              </GeoJSON>
            );
          })}

        {layers.roads &&
          roads.map((r) => {
            const parentLoc = locById[r.location_id] || selectedLocation;
            const rLat = (parentLoc?.latitude ?? centerLat) - 0.003;
            const rLng = (parentLoc?.longitude ?? centerLng) + 0.003;
            return (
              <Marker
                key={`road-${r.id}`}
                position={[rLat, rLng]}
                icon={r.status === 'CLOSED' ? roadClosedIcon : roadOpenIcon}
              >
                <Popup>
                  <div className="p-1 text-xs">
                    <span className={`font-bold flex items-center gap-1 mb-1 ${r.status === 'CLOSED' ? 'text-red-400' : 'text-amber-400'}`}>
                      <Truck className="w-3.5 h-3.5" /> Causeway & Arterial Road
                    </span>
                    <p className="font-semibold text-white">{r.name}</p>
                    <p className="text-slate-300 text-[11px] mt-1">
                      Status: <strong className="font-mono">{r.status}</strong> &bull; Risk: {r.inundation_risk}
                    </p>
                    <p className="font-mono text-cyan-300 text-[10px] mt-0.5">Water Depth: {r.water_depth_cm} cm</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

        {layers.shelters &&
          shelters.map((s) => (
            <Marker key={`shelter-${s.id}`} position={[s.latitude, s.longitude]} icon={shelterIcon}>
              <Popup>
                <div className="p-1 text-xs">
                  <span className="font-bold text-emerald-400 flex items-center gap-1 mb-1">
                    <Shield className="w-3.5 h-3.5" /> Relief Shelter
                  </span>
                  <p className="font-semibold text-white">{s.name}</p>
                  <p className="text-slate-300 text-[11px] mt-1">
                    Capacity: {s.capacity} &bull; Occupancy: {s.current_occupancy}
                  </p>
                  <p className="text-slate-400 text-[10px] mt-0.5">Helpline: {s.contact}</p>
                </div>
              </Popup>
            </Marker>
          ))}

        {layers.hospitals &&
          hospitals.map((h) => (
            <Marker key={`hosp-${h.id}`} position={[h.latitude, h.longitude]} icon={hospitalIcon}>
              <Popup>
                <div className="p-1 text-xs">
                  <span className="font-bold text-red-400 flex items-center gap-1 mb-1">
                    <Cross className="w-3.5 h-3.5" /> Emergency Hospital
                  </span>
                  <p className="font-semibold text-white">{h.name}</p>
                  <p className="text-slate-300 text-[11px] mt-1">
                    Total Beds: {h.total_beds} &bull; ICU: {h.emergency_icu_available}
                  </p>
                  <p className="text-slate-400 text-[10px] mt-0.5">
                    Status: <strong className="font-mono text-cyan-300">{h.status}</strong>
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}
      </MapContainer>

      {/* 9-LAYER TOGGLE CONTROL */}
      <div className="absolute top-3 right-3 z-20">
        <button
          onClick={() => setLayersOpen(!layersOpen)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#070D1E]/95 backdrop-blur-md border border-[#1E2C4F] text-xs font-mono font-bold text-white shadow-xl hover:border-cyan-500/50 transition-all"
        >
          <Layers className="w-4 h-4 text-cyan-400" />
          <span>GIS LAYERS (9)</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        </button>

        {layersOpen && (
          <div className="mt-2 w-64 p-3.5 rounded-xl bg-[#070D1E]/95 backdrop-blur-md border border-[#1E2C4F] shadow-2xl text-xs space-y-2 font-sans">
            <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-2 font-mono text-[11px] font-bold text-slate-300 uppercase">
              <span>Toggle GIS Layers</span>
              <button onClick={() => setLayersOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5 pt-1 text-[11px]">
              {[
                { key: 'inundationRisk', label: 'Inundation Risk Zones', color: 'bg-red-600' },
                { key: 'liveRadar', label: 'Live RainViewer Radar', color: 'bg-emerald-400' },
                { key: 'rainfallIntensity', label: 'Rainfall Radius', color: 'bg-sky-400' },
                { key: 'predictedRainfall', label: 'Predicted Rain (+3h)', color: 'bg-indigo-400' },
                { key: 'drainageNetwork', label: 'Drainage Network', color: 'bg-cyan-400' },
                { key: 'rivers', label: 'Rivers / Canals', color: 'bg-blue-600' },
                { key: 'roads', label: 'Roads & Causeways', color: 'bg-amber-600' },
                { key: 'hospitals', label: 'Emergency Hospitals', color: 'bg-red-500' },
                { key: 'shelters', label: 'Relief Shelters', color: 'bg-emerald-500' },
              ].map((layer) => (
                <label
                  key={layer.key}
                  className="flex items-center justify-between cursor-pointer p-1 rounded hover:bg-[#111D38]"
                >
                  <span className="flex items-center gap-2 text-slate-200">
                    <span className={`w-2.5 h-2.5 rounded ${layer.color}`} /> {layer.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={layers[layer.key as keyof typeof layers]}
                    onChange={() => toggleLayer(layer.key as keyof typeof layers)}
                    className="rounded bg-[#162347] border-slate-600 text-cyan-500 focus:ring-0"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SPATIAL INSPECTOR PANEL */}
      {showInspectorPanel && selectedLocation && inspectorOpen && (
        <div className="absolute top-3 left-3 z-20 w-80 max-w-[calc(100%-24px)] rounded-xl bg-[#070D1E]/95 backdrop-blur-md border border-[#1E2C4F] p-4 shadow-2xl text-xs space-y-3 font-sans max-h-[calc(100%-108px)] overflow-y-auto">
          <div className="flex items-start justify-between border-b border-[#1E2C4F] pb-2.5">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">
                Spatial Inundation Inspector
              </span>
              <h3 className="text-sm font-bold text-white font-mono mt-0.5">
                {selectedLocation.name}
              </h3>
              <p className="text-[11px] text-slate-400">
                Zone: <strong className="text-slate-200">{selectedLocation.zone_code}</strong> &bull; {selectedLocation.city}
              </p>
            </div>
            <button onClick={() => setInspectorOpen(false)} className="text-slate-400 hover:text-white p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="p-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F]">
              <span className="text-slate-400 text-[10px]">Risk Score:</span>
              <div className="font-mono font-bold text-base text-red-400">
                {currentInundationScore}/100
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F]">
              <span className="text-slate-400 text-[10px]">Risk Level:</span>
              <div className="mt-0.5">
                <RiskBadge level={riskData?.risk_level || 'LOW'} size="sm" />
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F]">
              <span className="text-slate-400 text-[10px]">Resolution:</span>
              <div className="font-mono font-bold text-cyan-300">
                {riskData?.prediction_resolution || 'ZONE LEVEL'}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[#0F1A34] border border-[#1E2C4F]">
              <span className="text-slate-400 text-[10px]">Confidence:</span>
              <div className="font-mono font-bold text-emerald-400">
                {riskData?.overall_confidence || 85}%
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-[#0F1A34] border border-[#1E2C4F] text-[11px] space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Live precipitation:</span>
              <span className="font-mono font-bold text-white">
                {weatherData?.rainfall_intensity ?? 0} mm/hr
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">3h NWP + ML forecast:</span>
              <span className="font-mono font-bold text-cyan-300">
                {predictionData?.horizons?.find((h) => h.horizon_hours === 3)?.predicted_rainfall ??
                  weatherData?.nwp_rainfall_forecast ??
                  0}{' '}
                mm
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Elevation (DEM):</span>
              <span className="font-mono text-white">{selectedLocation.elevation}m ASL</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Drainage capacity:</span>
              <span className="font-mono text-amber-300">{selectedLocation.drainage_capacity}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Soil saturation:</span>
              <span className="font-mono text-amber-300">{selectedLocation.soil_saturation}%</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-700/60 font-semibold">
              <span className="text-cyan-300">Estimated depth:</span>
              <span className="font-mono text-cyan-200">
                {activeDepthMin}–{activeDepthMax} cm (±{activeUncertainty} cm)
              </span>
            </div>
          </div>

          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-300 block mb-1.5">
              Ranked Hydrological Drivers:
            </span>
            <div className="space-y-1 text-[11px]">
              {(riskData?.contributions || []).slice(0, 5).map((item, idx) => (
                <div
                  key={idx}
                  className="px-2 py-1 rounded bg-[#0A1226] border border-slate-800 text-slate-300 font-medium flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {item.rank}. {item.driver_name}
                  </span>
                  <span className="font-mono text-cyan-400 shrink-0">+{item.contribution_score}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Map Legend */}
      <div className="absolute bottom-3 left-3 z-20 bg-[#070D1E]/95 backdrop-blur-md p-3 rounded-xl border border-[#1E2C4F] text-xs shadow-xl hidden sm:block">
        <div className="font-bold text-[10px] font-mono uppercase tracking-wider text-slate-300 mb-2">
          Inundation Risk Legend
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-500 opacity-80" />
            <span className="text-slate-300">LOW (0–25)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-500 opacity-80" />
            <span className="text-slate-300">MEDIUM (26–50)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-red-500 opacity-80" />
            <span className="text-slate-300">HIGH (51–75)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-red-900 border border-red-500" />
            <span className="text-red-400 font-bold">CRITICAL (76–100)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
