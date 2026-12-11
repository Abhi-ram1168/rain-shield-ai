from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional, Dict, Any
from app.database import get_db
from app.models.models import WeatherObservation, Location, RainfallPrediction

router = APIRouter()


@router.get("/rainfall")
def get_rainfall_summary(location_id: Optional[int] = Query(None), db: Session = Depends(get_db)):
    query = db.query(WeatherObservation)
    if location_id is not None:
        query = query.filter(WeatherObservation.location_id == location_id)
    obs = query.order_by(WeatherObservation.recorded_at.desc()).first()

    loc = db.query(Location).filter(Location.id == (obs.location_id if obs else 1)).first()

    preds = (
        db.query(RainfallPrediction)
        .filter(RainfallPrediction.location_id == (loc.id if loc else 1))
        .all()
    )

    return {
        "location_id": loc.id if loc else 1,
        "location_name": loc.name if loc else "Zone A - Musi River Basin",
        "current_rainfall_mm": obs.rainfall_current if obs else 142.0,
        "rainfall_intensity_mm_hr": obs.rainfall_intensity if obs else 46.0,
        "cumulative_rainfall_24h_mm": obs.cumulative_rainfall_24h if obs else 184.0,
        "radar_reflectivity_dbz": obs.radar_reflectivity if obs else 48.0,
        "satellite_cloud_temp_c": obs.satellite_cloud_top_temp if obs else -62.0,
        "nwp_forecast_mm": obs.nwp_rainfall_forecast if obs else 128.0,
        "predictions": [
            {
                "horizon": f"+{p.horizon_hours}h",
                "predicted_mm": p.predicted_rainfall,
                "heavy_rain_probability": p.heavy_rain_probability,
                "confidence": p.confidence,
            }
            for p in preds
        ],
    }
