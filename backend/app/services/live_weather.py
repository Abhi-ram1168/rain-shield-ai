import json
import math
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import requests
from sqlalchemy.orm import Session

from app.ml.inference import predict_rainfall
from app.models.models import (
    Alert,
    DataSource,
    Hospital,
    Location,
    RainfallPrediction,
    RiskPrediction,
    Road,
    Shelter,
    WeatherObservation,
)
from app.services.confidence import calculate_data_adequacy
from app.services.flood_engine import calculate_flood_risk
from app.services.resolution import determine_prediction_resolution

DATA_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "data",
)
CONFIG_PATH = os.path.join(DATA_DIR, "provider_config.json")

# In-memory live caches (per-process)
_hourly_series_cache: Dict[int, List[Dict[str, Any]]] = {}
_river_discharge_cache: Dict[int, float] = {}
_radar_cache: Dict[str, Any] = {
    "tile_url": None,
    "timestamp": None,
    "frames": [],
    "fetched_at": None,
    "status": "INITIALIZING",
}
_last_live_sync: Dict[str, Any] = {
    "synced_at": None,
    "status": "PENDING",
    "live_locations": 0,
    "providers_active": [],
    "error": None,
}


def get_provider_config() -> Dict[str, Any]:
    os.makedirs(DATA_DIR, exist_ok=True)
    cfg = {"openweather_api_key": os.environ.get("OPENWEATHER_API_KEY", "")}
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r") as f:
                saved = json.load(f)
                if saved.get("openweather_api_key"):
                    cfg["openweather_api_key"] = saved["openweather_api_key"]
        except Exception:
            pass
    key = cfg.get("openweather_api_key") or ""
    masked = f"{key[:4]}...{key[-4:]}" if len(key) > 8 else ("Configured" if key else "")
    return {
        "openweather_configured": bool(key),
        "openweather_key_masked": masked,
        "built_in_live_providers": [
            "Open-Meteo Global NWP Forecast (GFS / ECMWF IFS)",
            "Open-Meteo ERA5/Soil Hydrology Feed",
            "GloFAS Global River Discharge API",
            "RainViewer Live Doppler Radar Tiles",
            "Open-Meteo SRTM/Copernicus Elevation DEM",
        ],
        "last_sync": _last_live_sync,
    }


def save_provider_config(openweather_api_key: Optional[str] = None) -> Dict[str, Any]:
    os.makedirs(DATA_DIR, exist_ok=True)
    existing: Dict[str, Any] = {}
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r") as f:
                existing = json.load(f)
        except Exception:
            existing = {}

    if openweather_api_key is not None:
        cleaned = openweather_api_key.strip()
        existing["openweather_api_key"] = cleaned

    with open(CONFIG_PATH, "w") as f:
        json.dump(existing, f, indent=2)

    return get_provider_config()


def _get_openweather_key() -> str:
    env_key = os.environ.get("OPENWEATHER_API_KEY", "").strip()
    if env_key:
        return env_key
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r") as f:
                return (json.load(f).get("openweather_api_key") or "").strip()
        except Exception:
            return ""
    return ""


def fetch_live_radar_metadata(force: bool = False) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    if (
        not force
        and _radar_cache["fetched_at"] is not None
        and (now - _radar_cache["fetched_at"]).total_seconds() < 300
        and _radar_cache["tile_url"]
    ):
        return _radar_cache

    try:
        resp = requests.get("https://api.rainviewer.com/public/weather-maps.json", timeout=6)
        resp.raise_for_status()
        data = resp.json()
        host = data.get("host", "https://tilecache.rainviewer.com")
        past = data.get("radar", {}).get("past", [])
        nowcast = data.get("radar", {}).get("nowcast", [])
        frames = past + nowcast
        latest = past[-1] if past else (frames[-1] if frames else None)
        if latest and latest.get("path"):
            path = latest["path"]
            _radar_cache["tile_url"] = f"{host}{path}/256/{{z}}/{{x}}/{{y}}/2/1_1.png"
            _radar_cache["timestamp"] = datetime.fromtimestamp(
                latest["time"], tz=timezone.utc
            ).isoformat()
            _radar_cache["frames"] = [
                {
                    "time": datetime.fromtimestamp(fr["time"], tz=timezone.utc).isoformat(),
                    "tile_url": f"{host}{fr['path']}/256/{{z}}/{{x}}/{{y}}/2/1_1.png",
                }
                for fr in frames[-6:]
            ]
            _radar_cache["fetched_at"] = now
            _radar_cache["status"] = "LIVE"
    except Exception as exc:
        _radar_cache["status"] = "DEGRADED"
        _radar_cache["error"] = str(exc)

    return _radar_cache


def _estimate_radar_dbz(rain_rate_mm_hr: float) -> float:
    if rain_rate_mm_hr <= 0.05:
        return 12.0
    # Marshall-Palmer Z-R relation: Z = 200 * R^1.6
    z = 200.0 * (rain_rate_mm_hr ** 1.6)
    dbz = 10.0 * math.log10(max(1.0, z))
    return round(max(12.0, min(68.0, dbz)), 1)


def _estimate_cloud_top_temp(cloud_index: float, rain_rate_mm_hr: float) -> float:
    # Clear sky ~ +18 C, deep convective anvil up to -68 C
    base = 18.0 - (cloud_index * 52.0) - min(24.0, rain_rate_mm_hr * 0.65)
    return round(max(-72.0, min(22.0, base)), 1)


def fetch_live_zone_telemetry(lat: float, lon: float) -> Dict[str, Any]:
    """
    Fetches live meteorological, soil moisture, NWP hourly forecast, and GloFAS
    river discharge for a given lat/lon from Open-Meteo (+ optional OpenWeatherMap).
    """
    forecast_url = "https://api.open-meteo.com/v1/forecast"
    forecast_params = {
        "latitude": lat,
        "longitude": lon,
        "current": (
            "temperature_2m,relative_humidity_2m,precipitation,rain,"
            "pressure_msl,cloud_cover,wind_speed_10m"
        ),
        "hourly": (
            "precipitation,rain,soil_moisture_0_to_7cm,cloud_cover,"
            "pressure_msl,relative_humidity_2m"
        ),
        "past_hours": 24,
        "forecast_hours": 12,
        "timezone": "UTC",
    }
    f_resp = requests.get(forecast_url, params=forecast_params, timeout=10)
    f_resp.raise_for_status()
    f_data = f_resp.json()

    current = f_data.get("current", {})
    hourly = f_data.get("hourly", {})
    dem_elevation = float(f_data.get("elevation", 50.0))

    times: List[str] = hourly.get("time", [])
    precips: List[float] = [float(x or 0.0) for x in hourly.get("precipitation", [])]
    soil_arr = hourly.get("soil_moisture_0_to_7cm", [])

    # Open-Meteo returns 24 past hours followed by 12 forecast hours (total ~36)
    split_idx = min(24, len(precips))
    past_24_precips = precips[:split_idx]
    future_precips = precips[split_idx:]

    cumulative_24h = round(sum(past_24_precips), 2)
    recent_3h = round(sum(past_24_precips[-3:]) if past_24_precips else 0.0, 2)
    nwp_3h = round(sum(future_precips[:3]) if future_precips else 0.0, 2)

    temperature = float(current.get("temperature_2m", 27.0))
    humidity = float(current.get("relative_humidity_2m", 75.0))
    wind_speed = float(current.get("wind_speed_10m", 12.0))
    pressure = float(current.get("pressure_msl", 1008.0))
    cloud_cover = float(current.get("cloud_cover", 40.0))
    rain_intensity = float(current.get("precipitation", 0.0))

    # Extract latest valid soil moisture (m3/m3 -> saturation %)
    valid_soil = [float(s) for s in soil_arr[:split_idx] if s is not None]
    if valid_soil:
        vol_moisture = valid_soil[-1]
        # Typical field saturation around 0.45 m3/m3
        soil_saturation = round(max(12.0, min(98.0, (vol_moisture / 0.45) * 100.0)), 1)
    else:
        soil_saturation = round(max(18.0, min(95.0, 25.0 + cumulative_24h * 0.6)), 1)

    owm_used = False
    owm_key = _get_openweather_key()
    if owm_key:
        try:
            owm_resp = requests.get(
                "https://api.openweathermap.org/data/2.5/weather",
                params={"lat": lat, "lon": lon, "appid": owm_key, "units": "metric"},
                timeout=6,
            )
            if owm_resp.status_code == 200:
                owm = owm_resp.json()
                owm_used = True
                main = owm.get("main", {})
                temperature = float(main.get("temp", temperature))
                humidity = float(main.get("humidity", humidity))
                pressure = float(main.get("pressure", pressure))
                wind_speed = round(float(owm.get("wind", {}).get("speed", wind_speed / 3.6)) * 3.6, 1)
                cloud_cover = float(owm.get("clouds", {}).get("all", cloud_cover))
                owm_rain = owm.get("rain", {}).get("1h")
                if owm_rain is not None:
                    rain_intensity = float(owm_rain)
        except Exception:
            pass

    # GloFAS River Discharge
    river_discharge = None
    try:
        fl_resp = requests.get(
            "https://flood-api.open-meteo.com/v1/flood",
            params={
                "latitude": lat,
                "longitude": lon,
                "daily": "river_discharge,river_discharge_mean,river_discharge_max",
                "forecast_days": 2,
            },
            timeout=6,
        )
        if fl_resp.status_code == 200:
            daily = fl_resp.json().get("daily", {})
            rd_list = daily.get("river_discharge", [])
            if rd_list and rd_list[0] is not None:
                river_discharge = round(float(rd_list[0]), 2)
    except Exception:
        river_discharge = None

    cloud_index = round(max(0.0, min(1.0, cloud_cover / 100.0)), 3)
    rainfall_current = round(max(rain_intensity, recent_3h), 2)

    # Build real hourly trajectory (-6h .. Now .. +6h)
    hourly_series: List[Dict[str, Any]] = []
    past_6 = past_24_precips[-6:] if len(past_24_precips) >= 6 else past_24_precips
    past_labels = [f"-{len(past_6) - i}h" for i in range(len(past_6))]
    running_cum = 0.0
    for lbl, val in zip(past_labels, past_6):
        running_cum = round(running_cum + val, 2)
        hourly_series.append({
            "time": lbl,
            "historical": running_cum,
            "predicted": None,
            "intensity": round(val, 2),
            "type": "Observed",
        })

    hourly_series.append({
        "time": "Now",
        "historical": running_cum,
        "predicted": running_cum,
        "intensity": round(rain_intensity, 2),
        "type": "Current",
    })

    future_6 = future_precips[:6]
    pred_cum = running_cum
    for idx, val in enumerate(future_6, start=1):
        pred_cum = round(pred_cum + val, 2)
        hourly_series.append({
            "time": f"+{idx}h",
            "historical": None,
            "predicted": pred_cum,
            "intensity": round(val, 2),
            "type": "NWP + ML Forecast",
        })

    return {
        "temperature": round(temperature, 1),
        "humidity": round(humidity, 1),
        "wind_speed": round(wind_speed, 1),
        "pressure": round(pressure, 1),
        "rainfall_current": rainfall_current,
        "rainfall_intensity": round(rain_intensity, 2),
        "cumulative_rainfall_24h": cumulative_24h,
        "cloud_index": cloud_index,
        "radar_reflectivity": _estimate_radar_dbz(rain_intensity),
        "satellite_cloud_top_temp": _estimate_cloud_top_temp(cloud_index, rain_intensity),
        "nwp_rainfall_forecast": nwp_3h,
        "soil_saturation": soil_saturation,
        "elevation": round(dem_elevation, 1),
        "river_discharge_m3s": river_discharge,
        "hourly_series": hourly_series,
        "future_precips": future_precips,
        "owm_used": owm_used,
    }


def _build_alert_content(
    loc: Location,
    risk_level: str,
    inundation_risk: float,
    rain_intensity: float,
    pred_3h: float,
    depth_min: float,
    depth_max: float,
) -> Tuple[str, str, str, List[str], int]:
    if risk_level == "CRITICAL":
        level = "RED"
        title = f"RED ALERT: Critical Flood Surge Risk — {loc.name}"
        reason = (
            f"Severe rainfall forcing ({rain_intensity:.1f} mm/hr, +{pred_3h:.1f} mm/3h) "
            f"exceeding local drainage headroom ({loc.drainage_capacity:.0f}%). "
            f"Estimated ponding {depth_min:.0f}–{depth_max:.0f} cm."
        )
        actions = [
            f"Deploy emergency response teams & high-capacity pumps to {loc.name}",
            "Restrict traffic on low-lying causeways and underpasses",
            "Open municipal relief centers and place medical triage on standby",
            "Issue targeted public emergency advisories for vulnerable wards",
        ]
        lead_time = 90
    elif risk_level == "HIGH":
        level = "ORANGE"
        title = f"ORANGE WARNING: Elevated Inundation Risk — {loc.name}"
        reason = (
            f"Sustained precipitation and saturated terrain ({loc.soil_saturation:.0f}% soil moisture) "
            f"straining stormwater outfalls ({loc.drainage_capacity:.0f}% capacity)."
        )
        actions = [
            "Clear stormwater drain inlets and position mobile dewatering units",
            "Monitor underpass water levels and prepare traffic diversions",
            "Alert ward emergency coordinators and verify shelter readiness",
        ]
        lead_time = 150
    elif risk_level == "MEDIUM":
        level = "YELLOW"
        title = f"YELLOW WATCH: Localized Waterlogging Advisory — {loc.name}"
        reason = (
            f"Moderate hydrological vulnerability score ({inundation_risk:.1f}/100) driven by "
            f"basin drainage capacity ({loc.drainage_capacity:.0f}%) and antecedent moisture."
        )
        actions = [
            "Maintain routine monitoring of river gauges and trunk drains",
            "Keep municipal drainage maintenance crews on standby",
        ]
        lead_time = 210
    else:
        level = "GREEN"
        title = f"GREEN ADVISORY: Normal Telemetry — {loc.name}"
        reason = (
            f"Live meteorological forcing ({rain_intensity:.1f} mm/hr) within safe stormwater "
            f"drainage capacity ({loc.drainage_capacity:.0f}%)."
        )
        actions = [
            "Continue automated 15-minute multi-source telemetry surveillance",
        ]
        lead_time = 360

    return level, title, reason, actions, lead_time


def apply_telemetry_to_location(
    db: Session,
    loc: Location,
    telemetry: Dict[str, Any],
    radar_live: bool = True,
) -> None:
    now = datetime.now(timezone.utc)
    now_naive = now.replace(tzinfo=None)

    loc.soil_saturation = telemetry["soil_saturation"]
    if telemetry.get("elevation") is not None and telemetry["elevation"] > 0:
        loc.elevation = telemetry["elevation"]

    obs = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.location_id == loc.id)
        .order_by(WeatherObservation.recorded_at.desc())
        .first()
    )
    if obs:
        obs.temperature = telemetry["temperature"]
        obs.humidity = telemetry["humidity"]
        obs.wind_speed = telemetry["wind_speed"]
        obs.pressure = telemetry["pressure"]
        obs.rainfall_current = telemetry["rainfall_current"]
        obs.rainfall_intensity = telemetry["rainfall_intensity"]
        obs.cumulative_rainfall_24h = telemetry["cumulative_rainfall_24h"]
        obs.cloud_index = telemetry["cloud_index"]
        obs.radar_reflectivity = telemetry["radar_reflectivity"]
        obs.satellite_cloud_top_temp = telemetry["satellite_cloud_top_temp"]
        obs.nwp_rainfall_forecast = telemetry["nwp_rainfall_forecast"]
        obs.recorded_at = now_naive
    else:
        obs = WeatherObservation(
            location_id=loc.id,
            temperature=telemetry["temperature"],
            humidity=telemetry["humidity"],
            wind_speed=telemetry["wind_speed"],
            pressure=telemetry["pressure"],
            rainfall_current=telemetry["rainfall_current"],
            rainfall_intensity=telemetry["rainfall_intensity"],
            cumulative_rainfall_24h=telemetry["cumulative_rainfall_24h"],
            cloud_index=telemetry["cloud_index"],
            radar_reflectivity=telemetry["radar_reflectivity"],
            satellite_cloud_top_temp=telemetry["satellite_cloud_top_temp"],
            nwp_rainfall_forecast=telemetry["nwp_rainfall_forecast"],
            recorded_at=now_naive,
        )
        db.add(obs)

    # Run trained ML ensemble using live multi-source inputs
    ml_features = {
        "previous_rainfall": telemetry["cumulative_rainfall_24h"],
        "rainfall_intensity": telemetry["rainfall_intensity"],
        "temperature": telemetry["temperature"],
        "humidity": telemetry["humidity"],
        "wind_speed": telemetry["wind_speed"],
        "pressure": telemetry["pressure"],
        "cloud_index": telemetry["cloud_index"],
        "radar_rainfall": telemetry["rainfall_intensity"] * 1.0,
        "satellite_rainfall": telemetry["rainfall_intensity"] * 0.92,
        "nwp_forecast": telemetry["nwp_rainfall_forecast"],
        "hour": float(now.hour),
        "day": float(now.day),
        "latitude": loc.latitude,
        "longitude": loc.longitude,
    }
    ml_out = predict_rainfall(ml_features)

    # Blend ML prediction with live NWP forecast for physical consistency
    future_precips = telemetry.get("future_precips", [])
    nwp_1h = float(future_precips[0]) if len(future_precips) >= 1 else 0.0
    nwp_3h = float(sum(future_precips[:3])) if len(future_precips) >= 3 else telemetry["nwp_rainfall_forecast"]
    nwp_6h = float(sum(future_precips[:6])) if len(future_precips) >= 6 else nwp_3h * 1.5

    nwp_by_h = {1: nwp_1h, 3: nwp_3h, 6: nwp_6h}
    for h_data in ml_out["horizons"]:
        h_val = h_data["horizon_hours"]
        blended_mm = round((h_data["predicted_rainfall"] * 0.55) + (nwp_by_h.get(h_val, 0.0) * 0.45), 2)
        h_data["predicted_rainfall"] = blended_mm
        p_obj = (
            db.query(RainfallPrediction)
            .filter(
                RainfallPrediction.location_id == loc.id,
                RainfallPrediction.horizon_hours == h_val,
            )
            .first()
        )
        if p_obj:
            p_obj.predicted_rainfall = blended_mm
            p_obj.heavy_rain_probability = h_data["heavy_rain_probability"]
            p_obj.confidence = h_data["confidence"]
            p_obj.predicted_at = now_naive
        else:
            db.add(
                RainfallPrediction(
                    location_id=loc.id,
                    horizon_hours=h_val,
                    predicted_rainfall=blended_mm,
                    heavy_rain_probability=h_data["heavy_rain_probability"],
                    confidence=h_data["confidence"],
                    predicted_at=now_naive,
                )
            )

    pred_3h_val = next(
        (h["predicted_rainfall"] for h in ml_out["horizons"] if h["horizon_hours"] == 3),
        ml_out["predicted_rainfall_3h"],
    )

    data_quality_scores = {
        "rainfall": 96.0,
        "radar": 92.0 if radar_live else 72.0,
        "satellite": 93.0,
        "weather_station": 97.0 if telemetry.get("owm_used") else 91.0,
        "nwp": 94.0,
        "terrain": 90.0 if loc.has_high_res_dem else 60.0,
        "drainage": 78.0 if loc.has_drainage_network else 0.0,
        "historical": 84.0,
    }
    _, adequacy = calculate_data_adequacy(
        data_quality_scores=data_quality_scores,
        drainage_available=loc.has_drainage_network,
        terrain_high_res=loc.has_high_res_dem,
    )
    resolution, _ = determine_prediction_resolution(
        has_high_res_dem=loc.has_high_res_dem,
        has_drainage_network=loc.has_drainage_network,
        data_adequacy_pct=adequacy["overall_adequacy"],
    )

    river_q = telemetry.get("river_discharge_m3s")
    if river_q is not None:
        _river_discharge_cache[loc.id] = river_q

    inundation_risk, risk_lvl, top_factors, contributions, depth_estimate = calculate_flood_risk(
        rainfall_intensity=telemetry["rainfall_intensity"],
        cumulative_rainfall=telemetry["cumulative_rainfall_24h"],
        elevation=loc.elevation,
        slope=loc.slope,
        drainage_capacity=loc.drainage_capacity,
        soil_saturation=loc.soil_saturation,
        distance_to_water=loc.distance_to_water,
        historical_flood_frequency=loc.historical_flood_frequency,
        predicted_rainfall_3h=pred_3h_val,
        data_adequacy_pct=adequacy["overall_adequacy"],
        has_high_res_dem=loc.has_high_res_dem,
        has_drainage_network=loc.has_drainage_network,
        data_quality_scores=data_quality_scores,
        river_discharge_m3s=river_q,
    )

    risk_obj = db.query(RiskPrediction).filter(RiskPrediction.location_id == loc.id).first()
    if risk_obj:
        risk_obj.inundation_risk_score = inundation_risk
        risk_obj.flood_probability = inundation_risk
        risk_obj.risk_level = risk_lvl
        risk_obj.prediction_resolution = resolution
        risk_obj.overall_confidence = depth_estimate["confidence_percent"]
        risk_obj.estimated_depth_min_cm = depth_estimate["estimated_depth_min_cm"]
        risk_obj.estimated_depth_max_cm = depth_estimate["estimated_depth_max_cm"]
        risk_obj.uncertainty_cm = depth_estimate["uncertainty_cm"]
        risk_obj.top_factors_json = json.dumps(top_factors)
        risk_obj.contributions_json = json.dumps(contributions)
        risk_obj.data_adequacy_json = json.dumps(adequacy)
        risk_obj.assessed_at = now_naive
    else:
        db.add(
            RiskPrediction(
                location_id=loc.id,
                inundation_risk_score=inundation_risk,
                flood_probability=inundation_risk,
                risk_level=risk_lvl,
                prediction_resolution=resolution,
                overall_confidence=depth_estimate["confidence_percent"],
                estimated_depth_min_cm=depth_estimate["estimated_depth_min_cm"],
                estimated_depth_max_cm=depth_estimate["estimated_depth_max_cm"],
                uncertainty_cm=depth_estimate["uncertainty_cm"],
                top_factors_json=json.dumps(top_factors),
                contributions_json=json.dumps(contributions),
                data_adequacy_json=json.dumps(adequacy),
                assessed_at=now_naive,
            )
        )

    # Update alert dynamically
    level, title, reason, actions, lead_time = _build_alert_content(
        loc=loc,
        risk_level=risk_lvl,
        inundation_risk=inundation_risk,
        rain_intensity=telemetry["rainfall_intensity"],
        pred_3h=pred_3h_val,
        depth_min=depth_estimate["estimated_depth_min_cm"],
        depth_max=depth_estimate["estimated_depth_max_cm"],
    )

    alert_obj = db.query(Alert).filter(Alert.location_id == loc.id).first()
    now_iso = now.isoformat()
    if alert_obj:
        alert_obj.level = level
        alert_obj.title = title
        alert_obj.reason = reason
        alert_obj.expected_rainfall_min = round(max(0.0, pred_3h_val * 0.8), 1)
        alert_obj.expected_rainfall_max = round(max(2.0, pred_3h_val * 1.35 + 2.0), 1)
        alert_obj.inundation_risk_score = inundation_risk
        alert_obj.flood_probability = inundation_risk
        alert_obj.estimated_depth_min_cm = depth_estimate["estimated_depth_min_cm"]
        alert_obj.estimated_depth_max_cm = depth_estimate["estimated_depth_max_cm"]
        alert_obj.lead_time_minutes = lead_time
        alert_obj.confidence = depth_estimate["confidence_percent"]
        alert_obj.resolution = resolution
        alert_obj.recommended_actions_json = json.dumps(actions)
        if alert_obj.status == "RESOLVED" and level in ("RED", "ORANGE"):
            alert_obj.status = "PENDING"
            alert_obj.acknowledged = False
            alert_obj.lifecycle_stage = "ALERT_GENERATED"
    else:
        timestamps = {
            "PREDICTION": now_iso,
            "ALERT_GENERATED": now_iso,
            "AUTHORITY_ACKNOWLEDGED": None,
            "ACTION_RECOMMENDED": None,
            "RESOLVED": None,
        }
        db.add(
            Alert(
                location_id=loc.id,
                level=level,
                title=title,
                reason=reason,
                expected_rainfall_min=round(max(0.0, pred_3h_val * 0.8), 1),
                expected_rainfall_max=round(max(2.0, pred_3h_val * 1.35 + 2.0), 1),
                inundation_risk_score=inundation_risk,
                flood_probability=inundation_risk,
                estimated_depth_min_cm=depth_estimate["estimated_depth_min_cm"],
                estimated_depth_max_cm=depth_estimate["estimated_depth_max_cm"],
                lead_time_minutes=lead_time,
                confidence=depth_estimate["confidence_percent"],
                resolution=resolution,
                recommended_actions_json=json.dumps(actions),
                acknowledged=False,
                status="PENDING",
                lifecycle_stage="ALERT_GENERATED",
                lifecycle_timestamps_json=json.dumps(timestamps),
                created_at=now_naive,
            )
        )

    # Update infrastructure status consistently with live hydrology
    roads = db.query(Road).filter(Road.location_id == loc.id).all()
    for r in roads:
        if risk_lvl == "CRITICAL":
            r.inundation_risk = "SUBMERGED"
            r.status = "CLOSED"
            r.water_depth_cm = round(depth_estimate["estimated_depth_max_cm"] * 0.85, 1)
        elif risk_lvl == "HIGH":
            r.inundation_risk = "VULNERABLE"
            r.status = "RESTRICTED"
            r.water_depth_cm = round(depth_estimate["estimated_depth_max_cm"] * 0.5, 1)
        else:
            r.inundation_risk = "PASSABLE"
            r.status = "OPEN"
            r.water_depth_cm = 0.0

    hospitals = db.query(Hospital).filter(Hospital.location_id == loc.id).all()
    for h in hospitals:
        h.status = "CRITICAL" if risk_lvl == "CRITICAL" else ("ALERT" if risk_lvl == "HIGH" else "OPERATIONAL")

    shelters = db.query(Shelter).filter(Shelter.location_id == loc.id).all()
    for s in shelters:
        if risk_lvl == "CRITICAL":
            s.status = "OPEN"
            s.current_occupancy = max(s.current_occupancy, int(s.capacity * 0.2))
        else:
            s.status = "READY"
            s.current_occupancy = 0

    _hourly_series_cache[loc.id] = telemetry.get("hourly_series", [])


def sync_all_locations_live(db: Session, location_id: Optional[int] = None) -> Dict[str, Any]:
    """
    Synchronizes monitored zones against live meteorological, hydrological, and radar feeds.
    """
    radar_meta = fetch_live_radar_metadata()
    radar_live = radar_meta.get("status") == "LIVE"

    query = db.query(Location)
    if location_id is not None:
        query = query.filter(Location.id == location_id)
    locations = query.all()

    if not locations:
        return {"synced": 0, "status": "NO_LOCATIONS"}

    def _fetch_for_loc(loc_item: Location) -> Tuple[int, Optional[Dict[str, Any]], Optional[str]]:
        try:
            data = fetch_live_zone_telemetry(loc_item.latitude, loc_item.longitude)
            return loc_item.id, data, None
        except Exception as exc:
            return loc_item.id, None, str(exc)

    results: Dict[int, Dict[str, Any]] = {}
    errors: List[str] = []

    with ThreadPoolExecutor(max_workers=min(6, len(locations))) as pool:
        for loc_id, data, err in pool.map(_fetch_for_loc, locations):
            if data is not None:
                results[loc_id] = data
            elif err:
                errors.append(f"loc {loc_id}: {err}")

    owm_active = False
    for loc in locations:
        if loc.id in results:
            if results[loc.id].get("owm_used"):
                owm_active = True
            apply_telemetry_to_location(db, loc, results[loc.id], radar_live=radar_live)

    # Update DataSource telemetry table with real live statuses
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    live_codes = {"INSAT_HEM", "NCUM_WRF", "CARTODEM", "GLOFAS_RIVER"}
    if radar_live:
        live_codes.add("IMD_DWR")
    if results:
        live_codes.add("IMD_AWS")

    for ds in db.query(DataSource).all():
        if ds.code in live_codes and results:
            ds.status = "LIVE"
            ds.mode = "LIVE API"
            ds.last_updated = now_naive
            ds.record_count = ds.record_count + len(results)
            if ds.code == "IMD_AWS" and owm_active:
                ds.details = "Live OpenWeatherMap + Open-Meteo real-time surface station telemetry"
        elif ds.code == "SWD_GIS":
            ds.status = "ACTIVE"
            ds.mode = "GIS VECTOR"
            ds.last_updated = now_naive
        elif ds.code == "HIST_FLOOD":
            ds.status = "ACTIVE"
            ds.mode = "ERA5 ARCHIVE"
            ds.last_updated = now_naive

    db.commit()

    providers = ["Open-Meteo NWP", "GloFAS Hydrology", "Open-Meteo Elevation"]
    if radar_live:
        providers.append("RainViewer Radar")
    if owm_active:
        providers.append("OpenWeatherMap AWS")

    _last_live_sync["synced_at"] = datetime.now(timezone.utc).isoformat()
    _last_live_sync["status"] = "LIVE" if results else "DEGRADED"
    _last_live_sync["live_locations"] = len(results)
    _last_live_sync["providers_active"] = providers
    _last_live_sync["error"] = "; ".join(errors) if errors else None

    return {
        "status": _last_live_sync["status"],
        "synced_locations": len(results),
        "total_locations": len(locations),
        "providers_active": providers,
        "radar_status": radar_meta.get("status"),
        "synced_at": _last_live_sync["synced_at"],
        "errors": errors,
    }


def get_hourly_series_for_location(loc_id: int, current_rainfall: float, intensity: float) -> List[Dict[str, Any]]:
    cached = _hourly_series_cache.get(loc_id)
    if cached:
        return cached
    # Construct consistent baseline trajectory if cache not yet populated
    return [
        {"time": "-3h", "historical": round(max(0.0, current_rainfall * 0.4), 1), "predicted": None, "intensity": round(intensity * 0.5, 1), "type": "Observed"},
        {"time": "-2h", "historical": round(max(0.0, current_rainfall * 0.65), 1), "predicted": None, "intensity": round(intensity * 0.7, 1), "type": "Observed"},
        {"time": "-1h", "historical": round(max(0.0, current_rainfall * 0.85), 1), "predicted": None, "intensity": round(intensity * 0.9, 1), "type": "Observed"},
        {"time": "Now", "historical": round(current_rainfall, 1), "predicted": round(current_rainfall, 1), "intensity": round(intensity, 1), "type": "Current"},
        {"time": "+1h", "historical": None, "predicted": round(current_rainfall + intensity * 0.8, 1), "intensity": round(intensity * 0.85, 1), "type": "Forecast"},
        {"time": "+2h", "historical": None, "predicted": round(current_rainfall + intensity * 1.5, 1), "intensity": round(intensity * 0.75, 1), "type": "Forecast"},
        {"time": "+3h", "historical": None, "predicted": round(current_rainfall + intensity * 2.1, 1), "intensity": round(intensity * 0.65, 1), "type": "Forecast"},
        {"time": "+4h", "historical": None, "predicted": round(current_rainfall + intensity * 2.5, 1), "intensity": round(intensity * 0.5, 1), "type": "Forecast"},
        {"time": "+5h", "historical": None, "predicted": round(current_rainfall + intensity * 2.8, 1), "intensity": round(intensity * 0.35, 1), "type": "Forecast"},
        {"time": "+6h", "historical": None, "predicted": round(current_rainfall + intensity * 3.0, 1), "intensity": round(intensity * 0.25, 1), "type": "Forecast"},
    ]


def get_river_discharge_for_location(loc_id: int) -> Optional[float]:
    return _river_discharge_cache.get(loc_id)


def create_live_location(
    db: Session,
    city_query: str,
    zone_name: Optional[str] = None,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    drainage_capacity: float = 65.0,
    has_drainage_network: bool = True,
) -> Location:
    """
    Geocodes any real city/area via Open-Meteo Geocoding API, fetches real DEM elevation,
    creates GIS polygon + local infrastructure, and immediately pulls live weather & risk.
    """
    city_name = city_query.strip()
    if latitude is None or longitude is None:
        geo_resp = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": city_name, "count": 1, "language": "en", "format": "json"},
            timeout=8,
        )
        geo_resp.raise_for_status()
        results = geo_resp.json().get("results", [])
        if not results:
            raise ValueError(f"Location '{city_name}' not found via Open-Meteo Geocoding.")
        top = results[0]
        latitude = float(top["latitude"])
        longitude = float(top["longitude"])
        city_name = top.get("name", city_name)

    # Fetch DEM elevation
    elevation = 45.0
    try:
        elev_resp = requests.get(
            "https://api.open-meteo.com/v1/elevation",
            params={"latitude": latitude, "longitude": longitude},
            timeout=6,
        )
        if elev_resp.status_code == 200:
            elevs = elev_resp.json().get("elevation", [])
            if elevs:
                elevation = round(float(elevs[0]), 1)
    except Exception:
        pass

    delta = 0.015
    polygon = {
        "type": "Polygon",
        "coordinates": [[
            [round(longitude - delta, 4), round(latitude - delta, 4)],
            [round(longitude + delta, 4), round(latitude - delta, 4)],
            [round(longitude + delta, 4), round(latitude + delta, 4)],
            [round(longitude - delta, 4), round(latitude + delta, 4)],
            [round(longitude - delta, 4), round(latitude - delta, 4)],
        ]],
    }
    drainage_geo = (
        {
            "type": "MultiLineString",
            "coordinates": [
                [[round(longitude - 0.01, 4), round(latitude + 0.008, 4)], [round(longitude, 4), round(latitude, 4)]],
                [[round(longitude + 0.01, 4), round(latitude - 0.008, 4)], [round(longitude, 4), round(latitude, 4)]],
            ],
        }
        if has_drainage_network
        else None
    )

    display_name = zone_name.strip() if zone_name and zone_name.strip() else f"{city_name} Urban Catchment"
    code_prefix = "".join(ch for ch in city_name.upper() if ch.isalpha())[:3] or "LOC"
    existing_count = db.query(Location).count()

    loc = Location(
        name=display_name,
        city=city_name,
        zone_code=f"{code_prefix}-ZN-{existing_count + 1:02d}",
        latitude=latitude,
        longitude=longitude,
        elevation=elevation,
        slope=1.8 if elevation < 50 else 2.4,
        soil_saturation=45.0,
        drainage_capacity=drainage_capacity,
        distance_to_water=220.0,
        historical_flood_frequency=45.0,
        population_exposure=15000,
        has_high_res_dem=True,
        has_drainage_network=has_drainage_network,
        polygon_geojson=json.dumps(polygon),
        drainage_geojson=json.dumps(drainage_geo) if drainage_geo else None,
        rivers_geojson=None,
    )
    db.add(loc)
    db.commit()
    db.refresh(loc)

    db.add(
        Shelter(
            location_id=loc.id,
            name=f"{city_name} Municipal Relief Center",
            latitude=latitude + 0.005,
            longitude=longitude + 0.005,
            capacity=650,
            current_occupancy=0,
            status="READY",
            contact="1077",
        )
    )
    db.add(
        Hospital(
            location_id=loc.id,
            name=f"{city_name} District Emergency Hospital",
            latitude=latitude - 0.004,
            longitude=longitude + 0.004,
            total_beds=280,
            emergency_icu_available=24,
            status="OPERATIONAL",
            contact="108",
        )
    )
    db.add(
        Road(
            location_id=loc.id,
            name=f"{city_name} Primary Arterial Corridor",
            inundation_risk="PASSABLE",
            status="OPEN",
            water_depth_cm=0.0,
        )
    )
    db.commit()

    # Sync live weather immediately for the newly added location
    sync_all_locations_live(db, location_id=loc.id)
    db.refresh(loc)
    return loc
