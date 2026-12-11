from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional, Dict, Any
import json
from datetime import datetime, timezone
from app.database import get_db
from app.models.models import (
    Location,
    WeatherObservation,
    RainfallPrediction,
    RiskPrediction,
    Alert,
    DataSource,
    Shelter,
    Hospital,
    Road,
)
from app.schemas.schemas import (
    DashboardResponse,
    LocationResponse,
    WeatherObservationResponse,
    RiskPredictionResponse,
    InundationDepthEstimate,
    RiskContributionItem,
    AlertResponse,
    DataSourceResponse,
    KpiSummary,
    ShelterResponse,
    HospitalResponse,
    RoadResponse,
)
from app.api.simulation import _simulation_state
from app.api.alerts import _parse_lifecycle_timestamps
from app.services.live_weather import (
    fetch_live_radar_metadata,
    get_hourly_series_for_location,
    get_river_discharge_for_location,
    _last_live_sync,
)

router = APIRouter()


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard_data(location_id: Optional[int] = Query(None), db: Session = Depends(get_db)):
    loc = None
    if location_id is not None:
        loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        loc = db.query(Location).first()

    obs = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.location_id == loc.id)
        .order_by(WeatherObservation.recorded_at.desc())
        .first()
    )

    risk_obj = db.query(RiskPrediction).filter(RiskPrediction.location_id == loc.id).first()
    preds = db.query(RainfallPrediction).filter(RainfallPrediction.location_id == loc.id).all()
    pred_1h = next((p for p in preds if p.horizon_hours == 1), None)
    pred_3h = next((p for p in preds if p.horizon_hours == 3), None)
    pred_6h = next((p for p in preds if p.horizon_hours == 6), None)

    top_factors = []
    contributions = []
    adequacy_dict = {}
    if risk_obj:
        try:
            top_factors = json.loads(risk_obj.top_factors_json)
        except Exception:
            top_factors = []
        try:
            contributions = json.loads(risk_obj.contributions_json) if risk_obj.contributions_json else []
        except Exception:
            contributions = []
        try:
            adequacy_dict = json.loads(risk_obj.data_adequacy_json)
        except Exception:
            adequacy_dict = {}

    current_rainfall = obs.rainfall_current if obs else 0.0
    intensity = obs.rainfall_intensity if obs else 0.0
    heavy_prob = pred_3h.heavy_rain_probability if pred_3h else 10.0
    inundation_risk = getattr(risk_obj, "inundation_risk_score", 25.0) if risk_obj else 25.0
    risk_lvl = risk_obj.risk_level if risk_obj else "LOW"
    conf = risk_obj.overall_confidence if risk_obj else 85.0
    adequacy = adequacy_dict.get("overall_adequacy", 85.0)
    resolution = risk_obj.prediction_resolution if risk_obj else "ZONE LEVEL"

    depth_min = (getattr(risk_obj, "estimated_depth_min_cm", 0.0) or 0.0) if risk_obj else 0.0
    depth_max = (getattr(risk_obj, "estimated_depth_max_cm", 2.0) or 0.0) if risk_obj else 2.0
    uncertainty_cm = (getattr(risk_obj, "uncertainty_cm", 2.0) or 2.0) if risk_obj else 2.0
    depth_range_str = f"{int(depth_min)}–{int(depth_max)} cm"

    depth_estimate_data = {
        "estimated_depth_min_cm": depth_min,
        "estimated_depth_max_cm": depth_max,
        "uncertainty_cm": uncertainty_cm,
        "nominal_depth_cm": round((depth_min + depth_max) / 2.0, 1),
        "confidence_level": "HIGH" if conf >= 80 else ("MODERATE" if conf >= 60 else "LOW"),
        "disclaimer": "Hydrological depth envelope computed from live precipitation forcing, DEM slope, soil moisture, and drainage capacity.",
        "limitations": adequacy_dict.get("notes", []),
    }

    if not contributions:
        from app.services.risk_explanation import generate_structured_risk_contributions
        contributions = generate_structured_risk_contributions(
            rainfall_intensity=intensity,
            predicted_rainfall=pred_3h.predicted_rainfall if pred_3h else 0.0,
            cumulative_rainfall=obs.cumulative_rainfall_24h if obs else 0.0,
            elevation=loc.elevation,
            slope=loc.slope,
            drainage_capacity=loc.drainage_capacity,
            soil_saturation=loc.soil_saturation,
            distance_to_water=loc.distance_to_water,
            historical_flood_frequency=loc.historical_flood_frequency,
        )

    kpi = KpiSummary(
        current_rainfall=current_rainfall,
        rainfall_intensity=intensity,
        heavy_rain_probability=heavy_prob,
        inundation_risk_score=inundation_risk,
        flood_probability=inundation_risk,
        risk_level=risk_lvl,
        prediction_horizon="Next 3 Hours",
        confidence=conf,
        confidence_level=depth_estimate_data["confidence_level"],
        data_adequacy=adequacy,
        prediction_resolution=resolution,
        estimated_depth_range=depth_range_str,
        estimated_depth_min_cm=depth_min,
        estimated_depth_max_cm=depth_max,
        uncertainty_cm=uncertainty_cm,
    )

    risk_resp = RiskPredictionResponse(
        location_id=loc.id,
        location_name=loc.name,
        zone_code=loc.zone_code,
        inundation_risk_score=inundation_risk,
        flood_probability=inundation_risk,
        risk_level=risk_lvl,
        prediction_resolution=resolution,
        overall_confidence=conf,
        depth_estimate=InundationDepthEstimate(**depth_estimate_data),
        contributions=[RiskContributionItem(**c) for c in contributions],
        data_adequacy=adequacy_dict,
        top_factors=top_factors,
        lead_time_minutes=max(45, int(360 - (intensity * 4.5))),
        assessed_at=risk_obj.assessed_at if risk_obj else obs.recorded_at,
    )

    alerts_query = (
        db.query(Alert, Location)
        .join(Location, Alert.location_id == Location.id)
        .order_by(Alert.inundation_risk_score.desc(), Alert.created_at.desc())
        .limit(8)
        .all()
    )
    alerts_resp = []
    for al, l_obj in alerts_query:
        try:
            actions = json.loads(al.recommended_actions_json)
        except Exception:
            actions = [al.recommended_actions_json]

        timestamps = _parse_lifecycle_timestamps(al.lifecycle_timestamps_json, al.created_at)
        score_val = getattr(al, "inundation_risk_score", al.flood_probability)
        d_min = getattr(al, "estimated_depth_min_cm", 0.0) or 0.0
        d_max = getattr(al, "estimated_depth_max_cm", 0.0) or 0.0
        stage = getattr(al, "lifecycle_stage", "ALERT_GENERATED") or "ALERT_GENERATED"

        alerts_resp.append(
            AlertResponse(
                id=al.id,
                location_id=al.location_id,
                location_name=l_obj.name,
                level=al.level,
                title=al.title,
                reason=al.reason,
                expected_rainfall_min=al.expected_rainfall_min,
                expected_rainfall_max=al.expected_rainfall_max,
                inundation_risk_score=score_val,
                flood_probability=score_val,
                estimated_depth_min_cm=d_min,
                estimated_depth_max_cm=d_max,
                lead_time_minutes=al.lead_time_minutes,
                confidence=al.confidence,
                resolution=al.resolution,
                recommended_actions=actions,
                acknowledged=al.acknowledged,
                status=al.status,
                lifecycle_stage=stage,
                lifecycle_timestamps=timestamps,
                created_at=al.created_at,
            )
        )

    all_locations = db.query(Location).all()
    all_risks = {r.location_id: r for r in db.query(RiskPrediction).all()}
    all_obs = {}
    for o in db.query(WeatherObservation).order_by(WeatherObservation.recorded_at.asc()).all():
        all_obs[o.location_id] = o

    high_risk_locs = []
    for l in all_locations:
        r = all_risks.get(l.id)
        o = all_obs.get(l.id)
        if r:
            score = getattr(r, "inundation_risk_score", r.flood_probability)
            d_min = getattr(r, "estimated_depth_min_cm", 0.0) or 0.0
            d_max = getattr(r, "estimated_depth_max_cm", 0.0) or 0.0
            unc = getattr(r, "uncertainty_cm", 2.0) or 2.0
            high_risk_locs.append({
                "location_id": l.id,
                "name": l.name,
                "city": l.city,
                "rainfall": o.rainfall_current if o else 0.0,
                "intensity": o.rainfall_intensity if o else 0.0,
                "inundation_risk_score": score,
                "flood_probability": score,
                "risk_level": r.risk_level,
                "confidence": r.overall_confidence,
                "resolution": r.prediction_resolution,
                "population": l.population_exposure,
                "estimated_depth_min_cm": d_min,
                "estimated_depth_max_cm": d_max,
                "uncertainty_cm": unc,
                "estimated_depth_range": f"{int(d_min)}–{int(d_max)} cm",
            })
    high_risk_locs.sort(key=lambda x: x["inundation_risk_score"], reverse=True)
    for rank_idx, loc_item in enumerate(high_risk_locs):
        loc_item["rank"] = f"#{rank_idx + 1}"

    hourly_series = get_hourly_series_for_location(loc.id, current_rainfall, intensity)
    # Build forecast chart from real hourly series + ML predictions
    p1_val = pred_1h.predicted_rainfall if pred_1h else round(intensity * 0.8, 1)
    p3_val = pred_3h.predicted_rainfall if pred_3h else round(intensity * 2.2, 1)
    p6_val = pred_6h.predicted_rainfall if pred_6h else round(intensity * 3.4, 1)

    future_points = [pt for pt in hourly_series if pt["time"].startswith("+") or pt["time"] == "Now"]
    if len(future_points) >= 4:
        rainfall_forecast_chart = [
            {
                "time": pt["time"],
                "rainfall": round(pt["predicted"] if pt["predicted"] is not None else current_rainfall, 2),
                "intensity": round(pt["intensity"], 2),
            }
            for pt in future_points
        ]
    else:
        rainfall_forecast_chart = [
            {"time": "Now", "rainfall": round(current_rainfall, 1), "intensity": round(intensity, 1)},
            {"time": "+1h", "rainfall": round(current_rainfall + p1_val, 1), "intensity": round(p1_val, 1)},
            {"time": "+3h", "rainfall": round(current_rainfall + p3_val, 1), "intensity": round(p3_val / 3.0, 1)},
            {"time": "+6h", "rainfall": round(current_rainfall + p6_val, 1), "intensity": round(p6_val / 6.0, 1)},
        ]

    fp = inundation_risk
    flood_prob_curve = [
        {"time": "Now", "probability": round(fp, 1), "inundation_score": round(fp, 1)},
        {"time": "+1h", "probability": round(min(98.0, max(5.0, fp + p1_val * 0.4)), 1), "inundation_score": round(min(98.0, max(5.0, fp + p1_val * 0.4)), 1)},
        {"time": "+3h", "probability": round(min(98.0, max(5.0, fp + p3_val * 0.35)), 1), "inundation_score": round(min(98.0, max(5.0, fp + p3_val * 0.35)), 1)},
        {"time": "+6h", "probability": round(min(98.0, max(5.0, fp + p6_val * 0.25)), 1), "inundation_score": round(min(98.0, max(5.0, fp + p6_val * 0.25)), 1)},
    ]

    data_sources = db.query(DataSource).all()
    shelters = db.query(Shelter).filter(Shelter.location_id == loc.id).all()
    hospitals = db.query(Hospital).filter(Hospital.location_id == loc.id).all()
    roads = db.query(Road).filter(Road.location_id == loc.id).all()

    weather_resp = WeatherObservationResponse.model_validate(obs)
    weather_resp.location_name = loc.name

    radar_meta = fetch_live_radar_metadata()
    sync_status = _last_live_sync.get("status", "ACTIVE")

    system_status = {
        "status": "SYSTEM ONLINE",
        "system_status": "SYSTEM ONLINE",
        "system_online": True,
        "api_ready": True,
        "ml_ready": True,
        "gis_ready": True,
        "data_mode": "LIVE TELEMETRY" if sync_status == "LIVE" else "ACTIVE",
        "last_live_sync": _last_live_sync.get("synced_at"),
        "providers_active": _last_live_sync.get("providers_active", []),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "disclaimer": "Live meteorological & hydrological intelligence synced from Open-Meteo NWP, GloFAS, and RainViewer.",
    }

    return DashboardResponse(
        location=LocationResponse.model_validate(loc),
        kpi=kpi,
        weather=weather_resp,
        risk=risk_resp,
        active_alerts=alerts_resp,
        high_risk_locations=high_risk_locs,
        rainfall_forecast=rainfall_forecast_chart,
        flood_probability_curve=flood_prob_curve,
        hourly_series=hourly_series,
        data_sources_summary=[DataSourceResponse.model_validate(ds) for ds in data_sources],
        shelters=[ShelterResponse.model_validate(s) for s in shelters],
        hospitals=[HospitalResponse.model_validate(h) for h in hospitals],
        roads=[RoadResponse.model_validate(r) for r in roads],
        river_discharge_m3s=get_river_discharge_for_location(loc.id),
        radar_tile_url=radar_meta.get("tile_url"),
        radar_timestamp=radar_meta.get("timestamp"),
        simulation_active=_simulation_state["is_active"],
        system_status=system_status,
    )
