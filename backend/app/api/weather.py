from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional
from app.database import get_db
from app.models.models import WeatherObservation, Location
from app.schemas.schemas import WeatherObservationResponse

router = APIRouter()


@router.get("/weather", response_model=WeatherObservationResponse)
def get_weather(location_id: Optional[int] = Query(None), db: Session = Depends(get_db)):
    if location_id is not None:
        obs = (
            db.query(WeatherObservation)
            .filter(WeatherObservation.location_id == location_id)
            .order_by(WeatherObservation.recorded_at.desc())
            .first()
        )
    else:
        obs = db.query(WeatherObservation).order_by(WeatherObservation.recorded_at.desc()).first()

    if not obs:
        raise HTTPException(status_code=404, detail="Weather observation not found")

    loc = db.query(Location).filter(Location.id == obs.location_id).first()
    resp = WeatherObservationResponse.model_validate(obs)
    resp.location_name = loc.name if loc else "Unknown Location"
    return resp
