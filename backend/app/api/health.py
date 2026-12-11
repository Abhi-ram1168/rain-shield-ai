import os
from datetime import datetime, timezone
from fastapi import APIRouter
from app.schemas.schemas import SystemHealthResponse
from app.services.live_weather import _last_live_sync

router = APIRouter()

METRICS_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "ml_models",
    "metrics.json",
)


@router.get("/health", response_model=SystemHealthResponse)
def get_health():
    sync_status = _last_live_sync.get("status", "PENDING")
    providers = _last_live_sync.get("providers_active", [])
    return SystemHealthResponse(
        status="healthy",
        system="RAIN-SHIELD AI Integrated Early Warning & Inundation Decision Support",
        version="2.0.0",
        system_status="SYSTEM ONLINE",
        api_ready=True,
        ml_ready=os.path.exists(METRICS_PATH),
        gis_ready=True,
        data_mode="LIVE TELEMETRY" if sync_status == "LIVE" else "ACTIVE",
        last_live_sync=_last_live_sync.get("synced_at"),
        providers_active=providers,
        timestamp=datetime.now(timezone.utc).isoformat(),
        disclaimer="Live meteorological & hydrological telemetry powered by Open-Meteo NWP, GloFAS Flood API, RainViewer Radar, and optional OpenWeatherMap.",
    )
