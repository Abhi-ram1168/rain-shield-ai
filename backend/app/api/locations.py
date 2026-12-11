from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.models import Location, WeatherObservation, RainfallPrediction, RiskPrediction, Alert, Shelter, Hospital, Road
from app.schemas.schemas import LocationResponse, CreateLocationRequest
from app.services.live_weather import create_live_location

router = APIRouter()


@router.get("/locations", response_model=List[LocationResponse])
def get_locations(db: Session = Depends(get_db)):
    return db.query(Location).all()


@router.get("/locations/{location_id}", response_model=LocationResponse)
def get_location(location_id: int, db: Session = Depends(get_db)):
    loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    return loc


@router.post("/locations", response_model=LocationResponse)
def add_live_location(payload: CreateLocationRequest, db: Session = Depends(get_db)):
    try:
        loc = create_live_location(
            db=db,
            city_query=payload.city_query,
            zone_name=payload.zone_name,
            latitude=payload.latitude,
            longitude=payload.longitude,
            drainage_capacity=payload.drainage_capacity,
            has_drainage_network=payload.has_drainage_network,
        )
        return loc
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to create live location: {exc}")


@router.delete("/locations/{location_id}")
def delete_location(location_id: int, db: Session = Depends(get_db)):
    total = db.query(Location).count()
    if total <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the last monitored zone.")
    loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")

    for model in (WeatherObservation, RainfallPrediction, RiskPrediction, Alert, Shelter, Hospital, Road):
        db.query(model).filter(model.location_id == location_id).delete()
    db.delete(loc)
    db.commit()
    return {"status": "deleted", "location_id": location_id}
