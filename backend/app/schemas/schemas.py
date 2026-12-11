from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
from datetime import datetime


class LocationBase(BaseModel):
    name: str
    city: str
    zone_code: str
    latitude: float
    longitude: float
    elevation: float
    slope: float
    soil_saturation: float
    drainage_capacity: float
    distance_to_water: float
    historical_flood_frequency: float
    population_exposure: int
    has_high_res_dem: bool
    has_drainage_network: bool
    polygon_geojson: Optional[str] = None
    drainage_geojson: Optional[str] = None
    rivers_geojson: Optional[str] = None


class LocationResponse(LocationBase):
    id: int

    class Config:
        from_attributes = True


class CreateLocationRequest(BaseModel):
    city_query: str
    zone_name: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    drainage_capacity: float = 65.0
    has_drainage_network: bool = True


class WeatherObservationResponse(BaseModel):
    id: int
    location_id: int
    location_name: Optional[str] = None
    temperature: float
    humidity: float
    wind_speed: float
    pressure: float
    rainfall_current: float
    rainfall_intensity: float
    cumulative_rainfall_24h: float
    cloud_index: float
    radar_reflectivity: float
    satellite_cloud_top_temp: float
    nwp_rainfall_forecast: float
    recorded_at: datetime

    class Config:
        from_attributes = True


class RainfallForecastHorizon(BaseModel):
    horizon_hours: int
    horizon_label: str
    predicted_rainfall: float
    heavy_rain_probability: float
    confidence: float


class RainfallPredictionResponse(BaseModel):
    location_id: int
    location_name: str
    model_name: str = "Multi-Horizon Random Forest + NWP Ensemble"
    model_status: str = "READY"
    training_data_type: str = "Open-Meteo ERA5/IFS Historical Monsoon Archive"
    horizons: List[RainfallForecastHorizon]
    overall_confidence: float
    predicted_at: datetime


class InundationDepthEstimate(BaseModel):
    estimated_depth_min_cm: float
    estimated_depth_max_cm: float
    uncertainty_cm: float
    nominal_depth_cm: float
    confidence_level: str
    disclaimer: str
    limitations: List[str]


class RiskContributionItem(BaseModel):
    driver_name: str
    contribution_score: int
    raw_value: str
    category: str
    description: str
    rank: int


class RiskPredictionResponse(BaseModel):
    location_id: int
    location_name: str
    zone_code: str
    inundation_risk_score: float
    flood_probability: float
    risk_level: str
    prediction_resolution: str
    overall_confidence: float
    depth_estimate: InundationDepthEstimate
    contributions: List[RiskContributionItem]
    data_adequacy: Dict[str, Any]
    top_factors: List[str]
    lead_time_minutes: int
    assessed_at: datetime


class RiskRecalculateRequest(BaseModel):
    location_id: int
    weights: Dict[str, float]


class AlertResponse(BaseModel):
    id: int
    location_id: int
    location_name: str
    level: str
    title: str
    reason: str
    expected_rainfall_min: float
    expected_rainfall_max: float
    inundation_risk_score: float
    flood_probability: float
    estimated_depth_min_cm: float = 0.0
    estimated_depth_max_cm: float = 0.0
    lead_time_minutes: int
    confidence: float
    resolution: str
    recommended_actions: List[str]
    acknowledged: bool
    status: str
    lifecycle_stage: str = "ALERT_GENERATED"
    lifecycle_timestamps: Dict[str, Optional[str]] = Field(default_factory=dict)
    created_at: datetime

    class Config:
        from_attributes = True


class AlertAcknowledgeRequest(BaseModel):
    status: Optional[str] = "ACKNOWLEDGED"


class AlertTransitionRequest(BaseModel):
    stage: str
    note: Optional[str] = None


class DataSourceResponse(BaseModel):
    id: int
    name: str
    code: str
    category: str
    status: str
    quality_percent: float
    record_count: int
    mode: str
    last_updated: datetime
    details: str

    class Config:
        from_attributes = True


class ProviderConfigRequest(BaseModel):
    openweather_api_key: Optional[str] = None


class ShelterResponse(BaseModel):
    id: int
    location_id: int
    name: str
    latitude: float
    longitude: float
    capacity: int
    current_occupancy: int
    status: str
    contact: str

    class Config:
        from_attributes = True


class HospitalResponse(BaseModel):
    id: int
    location_id: int
    name: str
    latitude: float
    longitude: float
    total_beds: int
    emergency_icu_available: int
    status: str
    contact: str

    class Config:
        from_attributes = True


class RoadResponse(BaseModel):
    id: int
    location_id: int
    name: str
    inundation_risk: str
    status: str
    water_depth_cm: float

    class Config:
        from_attributes = True


class KpiSummary(BaseModel):
    current_rainfall: float
    rainfall_intensity: float
    heavy_rain_probability: float
    inundation_risk_score: float
    flood_probability: float
    risk_level: str
    prediction_horizon: str = "Next 3 Hours"
    confidence: float
    confidence_level: str = "HIGH"
    data_adequacy: float
    prediction_resolution: str
    estimated_depth_range: str = "0–2 cm"
    estimated_depth_min_cm: float = 0.0
    estimated_depth_max_cm: float = 0.0
    uncertainty_cm: float = 0.0


class DashboardResponse(BaseModel):
    location: LocationResponse
    kpi: KpiSummary
    weather: WeatherObservationResponse
    risk: RiskPredictionResponse
    active_alerts: List[AlertResponse]
    high_risk_locations: List[Dict[str, Any]]
    rainfall_forecast: List[Dict[str, Any]]
    flood_probability_curve: List[Dict[str, Any]]
    hourly_series: List[Dict[str, Any]] = Field(default_factory=list)
    data_sources_summary: List[DataSourceResponse]
    shelters: List[ShelterResponse] = Field(default_factory=list)
    hospitals: List[HospitalResponse] = Field(default_factory=list)
    roads: List[RoadResponse] = Field(default_factory=list)
    river_discharge_m3s: Optional[float] = None
    radar_tile_url: Optional[str] = None
    radar_timestamp: Optional[str] = None
    simulation_active: bool = False
    system_status: Dict[str, Any] = Field(default_factory=dict)


class AuthorityZonePriority(BaseModel):
    priority_rank: str
    zone_name: str
    city: str
    risk_level: str
    inundation_risk_score: float
    flood_probability: float
    estimated_depth_range: str
    population_exposed: int
    recommended_action: str
    action_required: str
    vulnerable_infrastructure: str
    response_status: str


class AuthorityResponse(BaseModel):
    critical_zones_count: int
    high_risk_zones_count: int
    affected_roads_count: int
    shelters_available_count: int
    hospitals_alert_count: int
    total_population_exposed: int
    evacuation_priorities: List[AuthorityZonePriority]
    active_alerts: List[AlertResponse]
    shelters: List[ShelterResponse]
    hospitals: List[HospitalResponse]
    roads: List[RoadResponse]


class SimulationRequest(BaseModel):
    location_id: Optional[int] = None
    rainfall_spike_mm: float = 142.0
    intensity_spike_mm_hr: float = 46.0


class SimulationStateResponse(BaseModel):
    is_simulated_event_active: bool
    rainfall_before: float
    rainfall_after: float
    flood_prob_before: float
    flood_prob_after: float
    inundation_risk_before: float
    inundation_risk_after: float
    risk_before: str
    risk_after: str
    alert_level_before: str
    alert_level_after: str
    depth_before: str
    depth_after: str
    before: Dict[str, Any] = Field(default_factory=dict)
    event: Dict[str, Any] = Field(default_factory=dict)
    after: Dict[str, Any] = Field(default_factory=dict)
    system_response: Dict[str, Any] = Field(default_factory=dict)
    message: str


class MLMetricsResponse(BaseModel):
    model_name: str
    model_type: str
    status: str
    training_samples: int
    features: List[str]
    training_data: str
    mae: float
    rmse: float
    r2_score: float
    f1_score: float
    feature_importances: Dict[str, float] = Field(default_factory=dict)
    validation_disclaimer: str = (
        "Evaluated on 20% held-out historical hourly observations across Indian monsoon basins."
    )
    trained_at: str


class SystemHealthResponse(BaseModel):
    status: str
    system: str
    version: str
    system_status: str
    api_ready: bool
    ml_ready: bool
    gis_ready: bool
    data_mode: str
    last_live_sync: Optional[str] = None
    providers_active: List[str] = Field(default_factory=list)
    timestamp: str
    disclaimer: str
