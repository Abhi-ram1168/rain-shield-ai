from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime, timezone
from app.database import get_db
from app.models.models import Location, WeatherObservation
from app.schemas.schemas import RainfallPredictionResponse, RainfallForecastHorizon, MLMetricsResponse
from app.ml.inference import predict_rainfall, get_model_metrics

router = APIRouter()


@router.get("/prediction", response_model=RainfallPredictionResponse)
def get_rainfall_prediction(location_id: Optional[int] = Query(None), db: Session = Depends(get_db)):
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

    features = {
        "previous_rainfall": obs.cumulative_rainfall_24h if obs else 0.0,
        "rainfall_intensity": obs.rainfall_intensity if obs else 0.0,
        "temperature": obs.temperature if obs else 27.0,
        "humidity": obs.humidity if obs else 75.0,
        "wind_speed": obs.wind_speed if obs else 12.0,
        "pressure": obs.pressure if obs else 1010.0,
        "cloud_index": obs.cloud_index if obs else 0.3,
        "radar_rainfall": obs.rainfall_intensity * 1.0 if obs else 0.0,
        "satellite_rainfall": obs.rainfall_intensity * 0.92 if obs else 0.0,
        "nwp_forecast": obs.nwp_rainfall_forecast if obs else 0.0,
        "latitude": loc.latitude,
        "longitude": loc.longitude,
    }

    prediction_result = predict_rainfall(features)
    metrics = get_model_metrics()

    horizons = [
        RainfallForecastHorizon(**h) for h in prediction_result["horizons"]
    ]

    return RainfallPredictionResponse(
        location_id=loc.id,
        location_name=loc.name,
        model_name="Multi-Horizon Random Forest + NWP Ensemble",
        model_status=metrics.get("status", "READY"),
        training_data_type=metrics.get("training_data", "Open-Meteo ERA5/IFS Historical Monsoon Archive"),
        horizons=horizons,
        overall_confidence=prediction_result["confidence"],
        predicted_at=datetime.now(timezone.utc),
    )


@router.get("/prediction/metrics", response_model=MLMetricsResponse)
def get_prediction_metrics():
    metrics = get_model_metrics()
    return MLMetricsResponse(**metrics)
