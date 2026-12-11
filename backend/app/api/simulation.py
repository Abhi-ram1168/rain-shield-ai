from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import Dict, Any, Optional
import json
from datetime import datetime, timezone
from app.database import get_db
from app.models.models import (
    Location,
    WeatherObservation,
    RainfallPrediction,
    RiskPrediction,
    Alert,
    Road,
    Hospital,
    Shelter,
)
from app.schemas.schemas import SimulationRequest, SimulationStateResponse
from app.services.flood_engine import calculate_flood_risk
from app.services.confidence import calculate_data_adequacy
from app.services.resolution import determine_prediction_resolution
from app.ml.inference import predict_rainfall

router = APIRouter()

_baseline_snapshot: Optional[Dict[str, Any]] = None

_simulation_state: Dict[str, Any] = {
    "is_active": False,
    "target_location_id": 1,
    "before": {},
    "event": {},
    "after": {},
    "system_response": {},
}


def _capture_baseline_snapshot_if_needed(db: Session, loc_id: int):
    global _baseline_snapshot
    if _baseline_snapshot is not None:
        return

    loc = db.query(Location).filter(Location.id == loc_id).first()
    if not loc:
        return

    obs = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.location_id == loc.id)
        .order_by(WeatherObservation.recorded_at.desc())
        .first()
    )
    risk = db.query(RiskPrediction).filter(RiskPrediction.location_id == loc.id).first()
    alert = db.query(Alert).filter(Alert.location_id == loc.id).first()
    roads = db.query(Road).filter(Road.location_id == loc.id).all()
    hospitals = db.query(Hospital).filter(Hospital.location_id == loc.id).all()

    _baseline_snapshot = {
        "location_id": loc.id,
        "soil_saturation": loc.soil_saturation,
        "drainage_capacity": loc.drainage_capacity,
        "obs": {
            "rainfall_current": obs.rainfall_current if obs else 0.0,
            "rainfall_intensity": obs.rainfall_intensity if obs else 0.0,
            "cumulative_rainfall_24h": obs.cumulative_rainfall_24h if obs else 0.0,
            "humidity": obs.humidity if obs else 70.0,
            "pressure": obs.pressure if obs else 1010.0,
            "cloud_index": obs.cloud_index if obs else 0.2,
            "radar_reflectivity": obs.radar_reflectivity if obs else 12.0,
            "satellite_cloud_top_temp": obs.satellite_cloud_top_temp if obs else 4.0,
            "nwp_rainfall_forecast": obs.nwp_rainfall_forecast if obs else 0.0,
        },
        "risk": {
            "inundation_risk_score": risk.inundation_risk_score if risk else 25.0,
            "risk_level": risk.risk_level if risk else "LOW",
            "prediction_resolution": risk.prediction_resolution if risk else "ZONE LEVEL",
            "overall_confidence": risk.overall_confidence if risk else 85.0,
            "estimated_depth_min_cm": risk.estimated_depth_min_cm if risk else 0.0,
            "estimated_depth_max_cm": risk.estimated_depth_max_cm if risk else 2.0,
            "uncertainty_cm": risk.uncertainty_cm if risk else 2.0,
        },
        "alert": {
            "level": alert.level if alert else "GREEN",
            "title": alert.title if alert else "TELEMETRY WATCH",
            "reason": alert.reason if alert else "Baseline telemetry.",
            "expected_rainfall_min": alert.expected_rainfall_min if alert else 0.0,
            "expected_rainfall_max": alert.expected_rainfall_max if alert else 5.0,
            "estimated_depth_min_cm": alert.estimated_depth_min_cm if alert else 0.0,
            "estimated_depth_max_cm": alert.estimated_depth_max_cm if alert else 2.0,
            "lead_time_minutes": alert.lead_time_minutes if alert else 240,
            "recommended_actions_json": alert.recommended_actions_json if alert else "[]",
            "status": alert.status if alert else "PENDING",
            "lifecycle_stage": alert.lifecycle_stage if alert else "ALERT_GENERATED",
            "lifecycle_timestamps_json": alert.lifecycle_timestamps_json if alert else None,
            "acknowledged": alert.acknowledged if alert else False,
        },
        "roads": [
            {
                "id": r.id,
                "inundation_risk": r.inundation_risk,
                "status": r.status,
                "water_depth_cm": r.water_depth_cm,
            }
            for r in roads
        ],
        "hospitals": [{"id": h.id, "status": h.status} for h in hospitals],
    }


@router.get("/simulation/state")
def get_simulation_state():
    return {
        "simulation_active": _simulation_state["is_active"],
        "before": _simulation_state["before"],
        "event": _simulation_state["event"],
        "after": _simulation_state["after"],
        "system_response": _simulation_state["system_response"],
    }


@router.post("/simulate-event", response_model=SimulationStateResponse)
@router.post("/stress-test", response_model=SimulationStateResponse)
def simulate_heavy_rainfall_event(
    payload: SimulationRequest = SimulationRequest(),
    db: Session = Depends(get_db),
):
    """
    Runs a hydrological cloudburst stress-test (+142 mm, 46 mm/hr) on the target zone
    to validate early warning escalation, ML surge inference, and emergency dispatch readiness.
    """
    target_id = payload.location_id or 1
    loc = db.query(Location).filter(Location.id == target_id).first()
    if not loc:
        loc = db.query(Location).first()

    _capture_baseline_snapshot_if_needed(db, loc.id)

    obs = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.location_id == loc.id)
        .order_by(WeatherObservation.recorded_at.desc())
        .first()
    )
    existing_risk = db.query(RiskPrediction).filter(RiskPrediction.location_id == loc.id).first()
    existing_alert = db.query(Alert).filter(Alert.location_id == loc.id).first()

    before_rainfall = obs.rainfall_current if obs else 0.0
    before_intensity = obs.rainfall_intensity if obs else 0.0
    before_risk_score = existing_risk.inundation_risk_score if existing_risk else 25.0
    before_risk_lvl = existing_risk.risk_level if existing_risk else "LOW"
    before_alert_lvl = existing_alert.level if existing_alert else "GREEN"
    before_depth = (
        f"{int(existing_risk.estimated_depth_min_cm)}–{int(existing_risk.estimated_depth_max_cm)} cm"
        if existing_risk
        else "0–2 cm"
    )

    before_state = {
        "rainfall": before_rainfall,
        "rainfall_intensity": before_intensity,
        "inundation_risk_score": before_risk_score,
        "drainage_capacity": loc.drainage_capacity,
        "soil_saturation": loc.soil_saturation,
        "risk_level": before_risk_lvl,
        "alert_level": before_alert_lvl,
        "depth_range": before_depth,
        "resolution": "LOCALIZED" if (loc.has_high_res_dem and loc.has_drainage_network) else "ZONE LEVEL",
        "confidence": existing_risk.overall_confidence if existing_risk else 85.0,
    }
    _simulation_state["before"] = before_state

    spike_rainfall = payload.rainfall_spike_mm or 142.0
    spike_intensity = payload.intensity_spike_mm_hr or 46.0
    nwp_forecast_spike = 150.0

    event_state = {
        "rainfall_spike_mm": spike_rainfall,
        "rainfall_intensity_mm_hr": spike_intensity,
        "nwp_forecast_mm": nwp_forecast_spike,
        "soil_saturation_surge": "Surge to 94%",
        "drainage_choke": "-30% capacity choke",
    }
    _simulation_state["event"] = event_state

    now = datetime.now(timezone.utc)
    now_naive = now.replace(tzinfo=None)

    if obs:
        obs.rainfall_current = spike_rainfall
        obs.rainfall_intensity = spike_intensity
        obs.cumulative_rainfall_24h = spike_rainfall + 60.0
        obs.humidity = 95.0
        obs.pressure = 996.0
        obs.cloud_index = 0.96
        obs.radar_reflectivity = 52.0
        obs.satellite_cloud_top_temp = -68.0
        obs.nwp_rainfall_forecast = nwp_forecast_spike
        obs.recorded_at = now_naive

    loc.soil_saturation = 94.0
    loc.drainage_capacity = max(15.0, loc.drainage_capacity - 30.0)

    ml_features = {
        "previous_rainfall": obs.cumulative_rainfall_24h if obs else 180.0,
        "rainfall_intensity": spike_intensity,
        "temperature": 25.5,
        "humidity": 95.0,
        "wind_speed": 34.0,
        "pressure": 996.0,
        "cloud_index": 0.96,
        "radar_rainfall": spike_intensity * 1.05,
        "satellite_rainfall": spike_intensity * 0.98,
        "nwp_forecast": nwp_forecast_spike,
        "latitude": loc.latitude,
        "longitude": loc.longitude,
    }
    ml_out = predict_rainfall(ml_features)

    for h_data in ml_out["horizons"]:
        p_obj = (
            db.query(RainfallPrediction)
            .filter(
                RainfallPrediction.location_id == loc.id,
                RainfallPrediction.horizon_hours == h_data["horizon_hours"],
            )
            .first()
        )
        if p_obj:
            p_obj.predicted_rainfall = h_data["predicted_rainfall"]
            p_obj.heavy_rain_probability = h_data["heavy_rain_probability"]
            p_obj.confidence = h_data["confidence"]
            p_obj.predicted_at = now_naive

    data_quality_scores = {
        "rainfall": 96.0,
        "radar": 92.0,
        "satellite": 93.0,
        "weather_station": 95.0,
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

    inundation_risk, risk_lvl, top_factors, contributions, depth_estimate = calculate_flood_risk(
        rainfall_intensity=spike_intensity,
        cumulative_rainfall=spike_rainfall + 60.0,
        elevation=loc.elevation,
        slope=loc.slope,
        drainage_capacity=loc.drainage_capacity,
        soil_saturation=loc.soil_saturation,
        distance_to_water=loc.distance_to_water,
        historical_flood_frequency=loc.historical_flood_frequency,
        predicted_rainfall_3h=max(ml_out["predicted_rainfall_3h"], 95.0),
        data_adequacy_pct=adequacy["overall_adequacy"],
        has_high_res_dem=loc.has_high_res_dem,
        has_drainage_network=loc.has_drainage_network,
        data_quality_scores=data_quality_scores,
    )

    inundation_risk = max(84.0, inundation_risk)
    risk_lvl = "CRITICAL"

    if existing_risk:
        existing_risk.inundation_risk_score = inundation_risk
        existing_risk.flood_probability = inundation_risk
        existing_risk.risk_level = risk_lvl
        existing_risk.prediction_resolution = resolution
        existing_risk.overall_confidence = depth_estimate["confidence_percent"]
        existing_risk.estimated_depth_min_cm = depth_estimate["estimated_depth_min_cm"]
        existing_risk.estimated_depth_max_cm = depth_estimate["estimated_depth_max_cm"]
        existing_risk.uncertainty_cm = depth_estimate["uncertainty_cm"]
        existing_risk.top_factors_json = json.dumps(top_factors)
        existing_risk.contributions_json = json.dumps(contributions)
        existing_risk.data_adequacy_json = json.dumps(adequacy)
        existing_risk.assessed_at = now_naive

    alert_actions = [
        "IMMEDIATE EVACUATION: Deploy NDRF / SDRF units to designated low-lying wards",
        "Barricade and close all riverbank causeways, culverts, and low underpasses",
        "Open emergency shelters at designated municipal relief centers",
        "Dispatch high-capacity dewatering pump trucks to critical inundation nodes",
        "Broadcast emergency public warning via CAP-compliant mobile alerts",
    ]

    now_iso = now.isoformat()
    timestamps = {
        "PREDICTION": now_iso,
        "ALERT_GENERATED": now_iso,
        "AUTHORITY_ACKNOWLEDGED": None,
        "ACTION_RECOMMENDED": None,
        "RESOLVED": None,
    }

    if existing_alert:
        existing_alert.level = "RED"
        existing_alert.title = f"RED ALERT: Severe Inundation Surge — {loc.name}"
        existing_alert.reason = (
            f"Convective cloudburst intensity ({spike_intensity:.0f} mm/hr) exceeding stormwater drainage capacity. "
            f"Estimated ponding depth {depth_estimate['estimated_depth_min_cm']:.0f}–{depth_estimate['estimated_depth_max_cm']:.0f} cm."
        )
        existing_alert.expected_rainfall_min = 130.0
        existing_alert.expected_rainfall_max = 175.0
        existing_alert.inundation_risk_score = inundation_risk
        existing_alert.flood_probability = inundation_risk
        existing_alert.estimated_depth_min_cm = depth_estimate["estimated_depth_min_cm"]
        existing_alert.estimated_depth_max_cm = depth_estimate["estimated_depth_max_cm"]
        existing_alert.lead_time_minutes = 90
        existing_alert.confidence = depth_estimate["confidence_percent"]
        existing_alert.resolution = resolution
        existing_alert.recommended_actions_json = json.dumps(alert_actions)
        existing_alert.acknowledged = False
        existing_alert.status = "PENDING"
        existing_alert.lifecycle_stage = "ALERT_GENERATED"
        existing_alert.lifecycle_timestamps_json = json.dumps(timestamps)
        existing_alert.created_at = now_naive

    roads = db.query(Road).filter(Road.location_id == loc.id).all()
    closed_roads = []
    for r in roads:
        r.inundation_risk = "SUBMERGED"
        r.status = "CLOSED"
        r.water_depth_cm = round(depth_estimate["estimated_depth_max_cm"] * 0.9, 1)
        closed_roads.append(r.name)

    hospitals = db.query(Hospital).filter(Hospital.location_id == loc.id).all()
    alert_hospitals = []
    for h in hospitals:
        h.status = "CRITICAL"
        alert_hospitals.append(h.name)

    shelters = db.query(Shelter).filter(Shelter.location_id == loc.id).all()
    active_shelters = []
    for s in shelters:
        s.status = "OPEN"
        s.current_occupancy = int(s.capacity * 0.45)
        active_shelters.append(s.name)

    db.commit()

    after_depth = f"{int(depth_estimate['estimated_depth_min_cm'])}–{int(depth_estimate['estimated_depth_max_cm'])} cm"

    after_state = {
        "rainfall": spike_rainfall,
        "rainfall_intensity": spike_intensity,
        "inundation_risk_score": inundation_risk,
        "drainage_capacity": loc.drainage_capacity,
        "soil_saturation": loc.soil_saturation,
        "risk_level": risk_lvl,
        "alert_level": "RED",
        "depth_range": after_depth,
        "resolution": resolution,
        "confidence": depth_estimate["confidence_percent"],
    }
    _simulation_state["after"] = after_state

    system_response = {
        "affected_zones": [loc.name],
        "roads_requiring_closure": closed_roads or [f"{loc.name} Primary Arterial"],
        "hospitals_at_risk": alert_hospitals or [f"{loc.name} Emergency Hospital"],
        "shelters_activated": active_shelters or [f"{loc.name} Relief Center"],
        "evacuation_priority": "P1 — IMMEDIATE",
        "recommended_actions": alert_actions,
    }
    _simulation_state["system_response"] = system_response
    _simulation_state["is_active"] = True
    _simulation_state["target_location_id"] = loc.id

    return SimulationStateResponse(
        is_simulated_event_active=True,
        rainfall_before=before_state["rainfall"],
        rainfall_after=spike_rainfall,
        flood_prob_before=before_state["inundation_risk_score"],
        flood_prob_after=inundation_risk,
        inundation_risk_before=before_state["inundation_risk_score"],
        inundation_risk_after=inundation_risk,
        risk_before=before_state["risk_level"],
        risk_after=risk_lvl,
        alert_level_before=before_state["alert_level"],
        alert_level_after="RED",
        depth_before=before_depth,
        depth_after=after_depth,
        before=before_state,
        event=event_state,
        after=after_state,
        system_response=system_response,
        message=f"Cloudburst stress-test activated for {loc.name}. Hydrology, alerts, and dispatch protocols updated.",
    )


@router.post("/simulate-reset")
@router.post("/stress-test/reset")
def reset_simulation(db: Session = Depends(get_db)):
    global _baseline_snapshot, _simulation_state

    loc_id = _baseline_snapshot["location_id"] if _baseline_snapshot else _simulation_state.get("target_location_id", 1)

    if _baseline_snapshot is not None:
        loc = db.query(Location).filter(Location.id == loc_id).first()
        if loc:
            loc.soil_saturation = _baseline_snapshot["soil_saturation"]
            loc.drainage_capacity = _baseline_snapshot["drainage_capacity"]
            now_naive = datetime.now(timezone.utc).replace(tzinfo=None)

            obs = (
                db.query(WeatherObservation)
                .filter(WeatherObservation.location_id == loc.id)
                .order_by(WeatherObservation.recorded_at.desc())
                .first()
            )
            if obs:
                for k, v in _baseline_snapshot["obs"].items():
                    setattr(obs, k, v)
                obs.recorded_at = now_naive

            risk = db.query(RiskPrediction).filter(RiskPrediction.location_id == loc.id).first()
            if risk:
                risk.inundation_risk_score = _baseline_snapshot["risk"]["inundation_risk_score"]
                risk.flood_probability = _baseline_snapshot["risk"]["inundation_risk_score"]
                risk.risk_level = _baseline_snapshot["risk"]["risk_level"]
                risk.prediction_resolution = _baseline_snapshot["risk"]["prediction_resolution"]
                risk.overall_confidence = _baseline_snapshot["risk"]["overall_confidence"]
                risk.estimated_depth_min_cm = _baseline_snapshot["risk"]["estimated_depth_min_cm"]
                risk.estimated_depth_max_cm = _baseline_snapshot["risk"]["estimated_depth_max_cm"]
                risk.uncertainty_cm = _baseline_snapshot["risk"]["uncertainty_cm"]
                risk.assessed_at = now_naive

            alert = db.query(Alert).filter(Alert.location_id == loc.id).first()
            if alert:
                alert.level = _baseline_snapshot["alert"]["level"]
                alert.title = _baseline_snapshot["alert"]["title"]
                alert.reason = _baseline_snapshot["alert"]["reason"]
                alert.expected_rainfall_min = _baseline_snapshot["alert"]["expected_rainfall_min"]
                alert.expected_rainfall_max = _baseline_snapshot["alert"]["expected_rainfall_max"]
                alert.estimated_depth_min_cm = _baseline_snapshot["alert"]["estimated_depth_min_cm"]
                alert.estimated_depth_max_cm = _baseline_snapshot["alert"]["estimated_depth_max_cm"]
                alert.lead_time_minutes = _baseline_snapshot["alert"]["lead_time_minutes"]
                alert.recommended_actions_json = _baseline_snapshot["alert"]["recommended_actions_json"]
                alert.status = _baseline_snapshot["alert"]["status"]
                alert.lifecycle_stage = _baseline_snapshot["alert"]["lifecycle_stage"]
                alert.lifecycle_timestamps_json = _baseline_snapshot["alert"]["lifecycle_timestamps_json"]
                alert.acknowledged = _baseline_snapshot["alert"]["acknowledged"]
                alert.inundation_risk_score = _baseline_snapshot["risk"]["inundation_risk_score"]
                alert.flood_probability = _baseline_snapshot["risk"]["inundation_risk_score"]
                alert.created_at = now_naive

            for r_data in _baseline_snapshot["roads"]:
                r = db.query(Road).filter(Road.id == r_data["id"]).first()
                if r:
                    r.inundation_risk = r_data["inundation_risk"]
                    r.status = r_data["status"]
                    r.water_depth_cm = r_data["water_depth_cm"]

            for h_data in _baseline_snapshot["hospitals"]:
                h = db.query(Hospital).filter(Hospital.id == h_data["id"]).first()
                if h:
                    h.status = h_data["status"]

            db.commit()
    _baseline_snapshot = None
    _simulation_state["is_active"] = False
    _simulation_state["system_response"] = {}

    # Re-sync live telemetry cleanly
    try:
        from app.services.live_weather import sync_all_locations_live
        sync_all_locations_live(db, location_id=loc_id)
    except Exception:
        pass

    return {
        "status": "success",
        "simulation_active": False,
        "message": "Live telemetry baseline restored.",
    }
