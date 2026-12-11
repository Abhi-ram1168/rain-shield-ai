from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional, Dict
from datetime import datetime, timezone
import json
from app.database import get_db
from app.models.models import Location, WeatherObservation, RiskPrediction
from app.schemas.schemas import (
    RiskPredictionResponse,
    InundationDepthEstimate,
    RiskContributionItem,
    RiskRecalculateRequest,
)
from app.services.flood_engine import calculate_flood_risk
from app.services.confidence import calculate_data_adequacy
from app.services.resolution import determine_prediction_resolution
from app.services.live_weather import get_river_discharge_for_location

router = APIRouter()


def _compute_and_store_risk(
    db: Session,
    loc: Location,
    custom_weights: Optional[Dict[str, float]] = None,
) -> RiskPredictionResponse:
    obs = (
        db.query(WeatherObservation)
        .filter(WeatherObservation.location_id == loc.id)
        .order_by(WeatherObservation.recorded_at.desc())
        .first()
    )

    data_quality_scores = {
        "rainfall": 96.0,
        "radar": 92.0,
        "satellite": 93.0,
        "weather_station": 91.0,
        "nwp": 94.0,
        "terrain": 90.0 if loc.has_high_res_dem else 60.0,
        "drainage": 78.0 if loc.has_drainage_network else 0.0,
        "historical": 84.0,
    }

    _, adequacy_details = calculate_data_adequacy(
        data_quality_scores=data_quality_scores,
        drainage_available=loc.has_drainage_network,
        terrain_high_res=loc.has_high_res_dem,
    )

    resolution, _ = determine_prediction_resolution(
        has_high_res_dem=loc.has_high_res_dem,
        has_drainage_network=loc.has_drainage_network,
        data_adequacy_pct=adequacy_details["overall_adequacy"],
    )

    intensity = obs.rainfall_intensity if obs else 0.0
    cumulative = obs.cumulative_rainfall_24h if obs else 0.0
    pred_3h = obs.nwp_rainfall_forecast if obs else 0.0
    river_q = get_river_discharge_for_location(loc.id)

    inundation_risk, risk_level, top_factors, contributions, depth_estimate = calculate_flood_risk(
        rainfall_intensity=intensity,
        cumulative_rainfall=cumulative,
        elevation=loc.elevation,
        slope=loc.slope,
        drainage_capacity=loc.drainage_capacity,
        soil_saturation=loc.soil_saturation,
        distance_to_water=loc.distance_to_water,
        historical_flood_frequency=loc.historical_flood_frequency,
        predicted_rainfall_3h=pred_3h,
        data_adequacy_pct=adequacy_details["overall_adequacy"],
        has_high_res_dem=loc.has_high_res_dem,
        has_drainage_network=loc.has_drainage_network,
        data_quality_scores=data_quality_scores,
        custom_weights=custom_weights,
        river_discharge_m3s=river_q,
    )

    lead_time = max(45, int(360 - (intensity * 4.5)))
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)

    existing = db.query(RiskPrediction).filter(RiskPrediction.location_id == loc.id).first()
    if existing:
        existing.inundation_risk_score = inundation_risk
        existing.flood_probability = inundation_risk
        existing.risk_level = risk_level
        existing.prediction_resolution = resolution
        existing.overall_confidence = depth_estimate["confidence_percent"]
        existing.estimated_depth_min_cm = depth_estimate["estimated_depth_min_cm"]
        existing.estimated_depth_max_cm = depth_estimate["estimated_depth_max_cm"]
        existing.uncertainty_cm = depth_estimate["uncertainty_cm"]
        existing.top_factors_json = json.dumps(top_factors)
        existing.contributions_json = json.dumps(contributions)
        existing.data_adequacy_json = json.dumps(adequacy_details)
        existing.assessed_at = now_naive
    else:
        db.add(
            RiskPrediction(
                location_id=loc.id,
                inundation_risk_score=inundation_risk,
                flood_probability=inundation_risk,
                risk_level=risk_level,
                prediction_resolution=resolution,
                overall_confidence=depth_estimate["confidence_percent"],
                estimated_depth_min_cm=depth_estimate["estimated_depth_min_cm"],
                estimated_depth_max_cm=depth_estimate["estimated_depth_max_cm"],
                uncertainty_cm=depth_estimate["uncertainty_cm"],
                top_factors_json=json.dumps(top_factors),
                contributions_json=json.dumps(contributions),
                data_adequacy_json=json.dumps(adequacy_details),
                assessed_at=now_naive,
            )
        )
    db.commit()

    return RiskPredictionResponse(
        location_id=loc.id,
        location_name=loc.name,
        zone_code=loc.zone_code,
        inundation_risk_score=inundation_risk,
        flood_probability=inundation_risk,
        risk_level=risk_level,
        prediction_resolution=resolution,
        overall_confidence=depth_estimate["confidence_percent"],
        depth_estimate=InundationDepthEstimate(**depth_estimate),
        contributions=[RiskContributionItem(**c) for c in contributions],
        data_adequacy=adequacy_details,
        top_factors=top_factors,
        lead_time_minutes=lead_time,
        assessed_at=now_naive,
    )


@router.get("/risk", response_model=RiskPredictionResponse)
def get_risk_assessment(location_id: Optional[int] = Query(None), db: Session = Depends(get_db)):
    loc = None
    if location_id is not None:
        loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        loc = db.query(Location).first()
    return _compute_and_store_risk(db, loc)


@router.post("/risk/recalculate", response_model=RiskPredictionResponse)
def recalculate_risk_with_weights(payload: RiskRecalculateRequest, db: Session = Depends(get_db)):
    loc = db.query(Location).filter(Location.id == payload.location_id).first()
    if not loc:
        loc = db.query(Location).first()
    return _compute_and_store_risk(db, loc, custom_weights=payload.weights)
