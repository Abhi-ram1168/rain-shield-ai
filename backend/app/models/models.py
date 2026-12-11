from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class Location(Base):
    __tablename__ = "locations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    city = Column(String(100), nullable=False, index=True)
    zone_code = Column(String(50), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    elevation = Column(Float, default=50.0)  # meters ASL
    slope = Column(Float, default=2.5)  # degrees
    soil_saturation = Column(Float, default=45.0)  # percentage 0-100
    drainage_capacity = Column(Float, default=70.0)  # 0-100 (100 is best)
    distance_to_water = Column(Float, default=250.0)  # meters
    historical_flood_frequency = Column(Float, default=60.0)  # 0-100
    population_exposure = Column(Integer, default=15000)
    has_high_res_dem = Column(Boolean, default=True)
    has_drainage_network = Column(Boolean, default=True)
    polygon_geojson = Column(Text, nullable=True)  # GeoJSON string for zone polygon
    drainage_geojson = Column(Text, nullable=True)  # GeoJSON string for drainage network lines
    rivers_geojson = Column(Text, nullable=True)  # GeoJSON string for rivers / water channels

    weather_observations = relationship("WeatherObservation", back_populates="location")
    predictions = relationship("RainfallPrediction", back_populates="location")
    risk_assessments = relationship("RiskPrediction", back_populates="location")
    alerts = relationship("Alert", back_populates="location")
    shelters = relationship("Shelter", back_populates="location")
    hospitals = relationship("Hospital", back_populates="location")
    roads = relationship("Road", back_populates="location")


class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id"), nullable=False)
    temperature = Column(Float, default=28.5)
    humidity = Column(Float, default=85.0)
    wind_speed = Column(Float, default=15.0)
    pressure = Column(Float, default=1004.0)
    rainfall_current = Column(Float, default=12.0)  # mm past hour
    rainfall_intensity = Column(Float, default=15.0)  # mm/hr
    cumulative_rainfall_24h = Column(Float, default=45.0)  # mm
    cloud_index = Column(Float, default=0.75)  # 0 to 1
    radar_reflectivity = Column(Float, default=38.0)  # dBZ
    satellite_cloud_top_temp = Column(Float, default=-55.0)  # deg C
    nwp_rainfall_forecast = Column(Float, default=35.0)  # mm
    recorded_at = Column(DateTime, default=datetime.utcnow)

    location = relationship("Location", back_populates="weather_observations")


class RainfallPrediction(Base):
    __tablename__ = "rainfall_predictions"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id"), nullable=False)
    horizon_hours = Column(Integer, nullable=False)  # 1, 3, 6
    predicted_rainfall = Column(Float, nullable=False)  # mm
    heavy_rain_probability = Column(Float, nullable=False)  # percentage
    confidence = Column(Float, nullable=False)  # percentage
    predicted_at = Column(DateTime, default=datetime.utcnow)

    location = relationship("Location", back_populates="predictions")


class RiskPrediction(Base):
    __tablename__ = "risk_predictions"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id"), nullable=False)
    inundation_risk_score = Column(Float, nullable=False, default=50.0)  # 0 to 100
    flood_probability = Column(Float, nullable=False, default=50.0)  # Synced for backwards compat
    risk_level = Column(String(20), nullable=False)  # LOW, MEDIUM, HIGH, CRITICAL
    prediction_resolution = Column(String(20), nullable=False)  # LOCALIZED, ZONE LEVEL, AREA LEVEL
    overall_confidence = Column(Float, nullable=False)  # percentage
    estimated_depth_min_cm = Column(Float, default=0.0)
    estimated_depth_max_cm = Column(Float, default=0.0)
    uncertainty_cm = Column(Float, default=0.0)
    top_factors_json = Column(Text, nullable=False)  # list of str factors
    contributions_json = Column(Text, nullable=True)  # structured list of driver contribution dicts
    data_adequacy_json = Column(Text, nullable=False)  # dict of source adequacy
    assessed_at = Column(DateTime, default=datetime.utcnow)

    location = relationship("Location", back_populates="risk_assessments")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id"), nullable=False)
    level = Column(String(20), nullable=False)  # GREEN, YELLOW, ORANGE, RED
    title = Column(String(200), nullable=False)
    reason = Column(Text, nullable=False)
    expected_rainfall_min = Column(Float, default=50.0)
    expected_rainfall_max = Column(Float, default=100.0)
    inundation_risk_score = Column(Float, default=50.0)
    flood_probability = Column(Float, nullable=False, default=50.0)
    estimated_depth_min_cm = Column(Float, default=0.0)
    estimated_depth_max_cm = Column(Float, default=0.0)
    lead_time_minutes = Column(Integer, default=180)
    confidence = Column(Float, nullable=False)
    resolution = Column(String(20), default="ZONE LEVEL")
    recommended_actions_json = Column(Text, nullable=False)
    acknowledged = Column(Boolean, default=False)
    status = Column(String(30), default="PENDING")  # PENDING, ACKNOWLEDGED, IN_RESPONSE, RESOLVED
    lifecycle_stage = Column(String(50), default="ALERT_GENERATED")  # PREDICTION, ALERT_GENERATED, AUTHORITY_ACKNOWLEDGED, ACTION_RECOMMENDED, RESOLVED
    lifecycle_timestamps_json = Column(Text, nullable=True)  # dict mapping stages to ISO strings
    created_at = Column(DateTime, default=datetime.utcnow)

    location = relationship("Location", back_populates="alerts")


class DataSource(Base):
    __tablename__ = "data_sources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    code = Column(String(50), nullable=False, unique=True)
    category = Column(String(50), default="METEOROLOGICAL")  # METEOROLOGICAL, HYDROLOGICAL, TERRAIN, HISTORICAL
    status = Column(String(20), default="SIMULATED")  # SIMULATED, LIVE, UNAVAILABLE
    quality_percent = Column(Float, default=90.0)
    record_count = Column(Integer, default=12500)
    mode = Column(String(20), default="DEMO")
    last_updated = Column(DateTime, default=datetime.utcnow)
    details = Column(String(255), default="Simulated data feed based on IMD specification")


class Shelter(Base):
    __tablename__ = "shelters"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id"), nullable=False)
    name = Column(String(100), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    capacity = Column(Integer, default=500)
    current_occupancy = Column(Integer, default=0)
    status = Column(String(20), default="READY")  # READY, OPEN, FULL
    contact = Column(String(50), default="+91-1800-425-001")

    location = relationship("Location", back_populates="shelters")


class Hospital(Base):
    __tablename__ = "hospitals"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id"), nullable=False)
    name = Column(String(100), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    total_beds = Column(Integer, default=250)
    emergency_icu_available = Column(Integer, default=24)
    status = Column(String(20), default="OPERATIONAL")  # OPERATIONAL, ALERT, CRITICAL
    contact = Column(String(50), default="+91-108")

    location = relationship("Location", back_populates="hospitals")


class Road(Base):
    __tablename__ = "roads"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id"), nullable=False)
    name = Column(String(100), nullable=False)
    inundation_risk = Column(String(20), default="PASSABLE")  # PASSABLE, VULNERABLE, SUBMERGED
    status = Column(String(20), default="OPEN")  # OPEN, RESTRICTED, CLOSED
    water_depth_cm = Column(Float, default=0.0)

    location = relationship("Location", back_populates="roads")
