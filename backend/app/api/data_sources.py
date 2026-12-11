from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.database import get_db
from app.models.models import DataSource
from app.schemas.schemas import DataSourceResponse, ProviderConfigRequest
from app.services.live_weather import (
    sync_all_locations_live,
    fetch_live_radar_metadata,
    get_provider_config,
    save_provider_config,
)

router = APIRouter()


@router.get("/data-sources", response_model=List[DataSourceResponse])
def get_data_sources(db: Session = Depends(get_db)):
    return db.query(DataSource).all()


@router.post("/live-sync")
def trigger_live_sync(
    location_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return sync_all_locations_live(db, location_id=location_id)


@router.get("/radar/tiles")
def get_live_radar_tiles():
    return fetch_live_radar_metadata(force=False)


@router.get("/providers/config")
def read_provider_config():
    return get_provider_config()


@router.post("/providers/config")
def update_provider_config(
    payload: ProviderConfigRequest,
    db: Session = Depends(get_db),
):
    cfg = save_provider_config(openweather_api_key=payload.openweather_api_key)
    sync_result = sync_all_locations_live(db)
    return {
        "config": cfg,
        "sync": sync_result,
    }
