export interface LocationData {
  id: number;
  name: string;
  city: string;
  zone_code: string;
  latitude: number;
  longitude: number;
  elevation: number;
  slope: number;
  soil_saturation: number;
  drainage_capacity: number;
  distance_to_water: number;
  historical_flood_frequency: number;
  population_exposure: number;
  has_high_res_dem: boolean;
  has_drainage_network: boolean;
  polygon_geojson?: string;
  drainage_geojson?: string;
  rivers_geojson?: string;
}

export interface CreateLocationPayload {
  city_query: string;
  zone_name?: string;
  latitude?: number;
  longitude?: number;
  drainage_capacity?: number;
  has_drainage_network?: boolean;
}

export interface WeatherData {
  id: number;
  location_id: number;
  location_name?: string;
  temperature: number;
  humidity: number;
  wind_speed: number;
  pressure: number;
  rainfall_current: number;
  rainfall_intensity: number;
  cumulative_rainfall_24h: number;
  cloud_index: number;
  radar_reflectivity: number;
  satellite_cloud_top_temp: number;
  nwp_rainfall_forecast: number;
  recorded_at: string;
}

export interface ForecastHorizon {
  horizon_hours: number;
  horizon_label: string;
  predicted_rainfall: number;
  heavy_rain_probability: number;
  confidence: number;
}

export interface PredictionData {
  location_id: number;
  location_name: string;
  model_name: string;
  model_status: string;
  training_data_type: string;
  horizons: ForecastHorizon[];
  overall_confidence: number;
  predicted_at: string;
}

export interface DataAdequacyDetails {
  rainfall: number;
  radar: number;
  satellite: number;
  weather_station: number;
  nwp: number;
  terrain: number;
  drainage?: number | null;
  historical: number;
  overall_adequacy: number;
  overall_confidence: number;
  drainage_available: boolean;
  terrain_high_res: boolean;
  notes: string[];
}

export interface InundationDepthEstimate {
  estimated_depth_min_cm: number;
  estimated_depth_max_cm: number;
  uncertainty_cm: number;
  nominal_depth_cm: number;
  confidence_level: 'HIGH' | 'MODERATE' | 'LOW';
  disclaimer: string;
  limitations: string[];
}

export interface RiskContributionItem {
  driver_name: string;
  contribution_score: number;
  raw_value: string;
  category: string;
  description: string;
  rank: number;
}

export interface RiskData {
  location_id: number;
  location_name: string;
  zone_code: string;
  inundation_risk_score: number;
  flood_probability: number;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  prediction_resolution: 'LOCALIZED' | 'ZONE LEVEL' | 'AREA LEVEL';
  overall_confidence: number;
  depth_estimate: InundationDepthEstimate;
  contributions: RiskContributionItem[];
  data_adequacy: DataAdequacyDetails;
  top_factors: string[];
  lead_time_minutes: number;
  assessed_at: string;
}

export type AlertLifecycleStage =
  | 'PREDICTION'
  | 'ALERT_GENERATED'
  | 'AUTHORITY_ACKNOWLEDGED'
  | 'ACTION_RECOMMENDED'
  | 'RESOLVED';

export interface AlertData {
  id: number;
  location_id: number;
  location_name: string;
  level: 'GREEN' | 'YELLOW' | 'ORANGE' | 'RED';
  title: string;
  reason: string;
  expected_rainfall_min: number;
  expected_rainfall_max: number;
  inundation_risk_score: number;
  flood_probability: number;
  estimated_depth_min_cm: number;
  estimated_depth_max_cm: number;
  lead_time_minutes: number;
  confidence: number;
  resolution: string;
  recommended_actions: string[];
  acknowledged: boolean;
  status: string;
  lifecycle_stage: AlertLifecycleStage;
  lifecycle_timestamps: Record<string, string | null>;
  created_at: string;
}

export interface DataSourceItem {
  id: number;
  name: string;
  code: string;
  category: string;
  status: 'LIVE' | 'ACTIVE' | 'UNAVAILABLE' | 'SIMULATED';
  quality_percent: number;
  record_count: number;
  mode: string;
  last_updated: string;
  details: string;
}

export interface ShelterItem {
  id: number;
  location_id: number;
  name: string;
  latitude: number;
  longitude: number;
  capacity: number;
  current_occupancy: number;
  status: string;
  contact: string;
}

export interface HospitalItem {
  id: number;
  location_id: number;
  name: string;
  latitude: number;
  longitude: number;
  total_beds: number;
  emergency_icu_available: number;
  status: string;
  contact: string;
}

export interface RoadItem {
  id: number;
  location_id: number;
  name: string;
  inundation_risk: string;
  status: string;
  water_depth_cm: number;
}

export interface AuthorityPriority {
  priority_rank: string;
  zone_name: string;
  city: string;
  risk_level: string;
  inundation_risk_score: number;
  flood_probability: number;
  estimated_depth_range: string;
  population_exposed: number;
  recommended_action: string;
  action_required: string;
  vulnerable_infrastructure: string;
  response_status: string;
}

export interface AuthorityData {
  critical_zones_count: number;
  high_risk_zones_count: number;
  affected_roads_count: number;
  shelters_available_count: number;
  hospitals_alert_count: number;
  total_population_exposed: number;
  evacuation_priorities: AuthorityPriority[];
  active_alerts: AlertData[];
  shelters: ShelterItem[];
  hospitals: HospitalItem[];
  roads: RoadItem[];
}

export interface KpiSummary {
  current_rainfall: number;
  rainfall_intensity: number;
  heavy_rain_probability: number;
  inundation_risk_score: number;
  flood_probability: number;
  risk_level: string;
  prediction_horizon: string;
  confidence: number;
  confidence_level: 'HIGH' | 'MODERATE' | 'LOW';
  data_adequacy: number;
  prediction_resolution: string;
  estimated_depth_range: string;
  estimated_depth_min_cm: number;
  estimated_depth_max_cm: number;
  uncertainty_cm: number;
}

export interface HighRiskLocationItem {
  location_id: number;
  name: string;
  city: string;
  rainfall: number;
  intensity: number;
  inundation_risk_score: number;
  flood_probability: number;
  risk_level: string;
  confidence: number;
  resolution: string;
  population: number;
  estimated_depth_min_cm?: number;
  estimated_depth_max_cm?: number;
  uncertainty_cm?: number;
  estimated_depth_range: string;
  rank: string;
}

export interface SystemStatusInfo {
  system_status: string;
  system_online?: boolean;
  api_ready: boolean;
  ml_ready: boolean;
  gis_ready: boolean;
  data_mode: string;
  last_live_sync?: string | null;
  providers_active?: string[];
  timestamp: string;
  disclaimer: string;
}

export interface HourlySeriesPoint {
  time: string;
  historical: number | null;
  predicted: number | null;
  intensity: number;
  type: string;
}

export interface DashboardData {
  location: LocationData;
  kpi: KpiSummary;
  weather: WeatherObservationResponse;
  risk: RiskData;
  active_alerts: AlertData[];
  high_risk_locations: HighRiskLocationItem[];
  rainfall_forecast: Array<{
    time: string;
    rainfall: number;
    intensity: number;
  }>;
  flood_probability_curve: Array<{
    time: string;
    probability: number;
    inundation_score: number;
  }>;
  hourly_series?: HourlySeriesPoint[];
  data_sources_summary: DataSourceItem[];
  shelters?: ShelterItem[];
  hospitals?: HospitalItem[];
  roads?: RoadItem[];
  river_discharge_m3s?: number | null;
  radar_tile_url?: string | null;
  radar_timestamp?: string | null;
  simulation_active: boolean;
  system_status?: SystemStatusInfo;
}

type WeatherObservationResponse = WeatherData;

export interface SimulationResponse {
  is_simulated_event_active: boolean;
  rainfall_before: number;
  rainfall_after: number;
  flood_prob_before: number;
  flood_prob_after: number;
  inundation_risk_before: number;
  inundation_risk_after: number;
  risk_before: string;
  risk_after: string;
  alert_level_before: string;
  alert_level_after: string;
  depth_before: string;
  depth_after: string;
  before: Record<string, any>;
  event: Record<string, any>;
  after: Record<string, any>;
  system_response: {
    affected_zones?: string[];
    roads_requiring_closure?: string[];
    hospitals_at_risk?: string[];
    shelters_activated?: string[];
    evacuation_priority?: string;
    recommended_actions?: string[];
  };
  message: string;
}

export interface MLMetricsData {
  model_name: string;
  model_type: string;
  status: string;
  training_samples: number;
  features: string[];
  training_data: string;
  mae: number;
  rmse: number;
  r2_score: number;
  f1_score: number;
  feature_importances?: Record<string, number>;
  validation_disclaimer: string;
  trained_at: string;
}

export interface ProviderConfigData {
  openweather_configured: boolean;
  openweather_key_masked: string;
  built_in_live_providers: string[];
  last_sync: {
    synced_at: string | null;
    status: string;
    live_locations: number;
    providers_active: string[];
    error: string | null;
  };
}
