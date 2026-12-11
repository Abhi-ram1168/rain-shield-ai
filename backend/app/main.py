import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from app.database import engine, Base, SessionLocal
from app.models.models import Location
from app.api import (
    health,
    dashboard,
    weather,
    rainfall,
    prediction,
    risk,
    alerts,
    locations,
    data_sources,
    authority,
    simulation,
)

Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = SessionLocal()
    try:
        loc_count = db.query(Location).count()
        if loc_count == 0:
            print("Empty database detected. Initializing locations & live telemetry...")
            from seed import seed_database
            seed_database(sync_live=True)
        else:
            try:
                from app.services.live_weather import sync_all_locations_live
                sync_res = sync_all_locations_live(db)
                print("Startup live telemetry sync:", sync_res)
            except Exception as exc:
                print(f"Startup live sync deferred ({exc})")
    finally:
        db.close()

    models_dir = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ml_models"
    )
    metrics_path = os.path.join(models_dir, "metrics.json")
    if not os.path.exists(metrics_path):
        print("ML model files not found. Training Random Forest models...")
        from app.ml.train import train_models
        train_models()

    yield


app = FastAPI(
    title="RAIN-SHIELD AI",
    description="Live AI/ML Heavy Rainfall Early Warning & Urban Inundation Prediction Platform",
    version="2.0.0",
    lifespan=lifespan,
)

cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "*").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials="*" not in cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api", tags=["System Health"])
app.include_router(dashboard.router, prefix="/api", tags=["Command Center Dashboard"])
app.include_router(weather.router, prefix="/api", tags=["Weather Telemetry"])
app.include_router(rainfall.router, prefix="/api", tags=["Rainfall Monitoring"])
app.include_router(prediction.router, prefix="/api", tags=["AI/ML Rainfall Prediction"])
app.include_router(risk.router, prefix="/api", tags=["Flood Risk Engine"])
app.include_router(alerts.router, prefix="/api", tags=["Early Warnings & Alerts"])
app.include_router(locations.router, prefix="/api", tags=["Locations & GIS Zones"])
app.include_router(data_sources.router, prefix="/api", tags=["Live Data Sources Telemetry"])
app.include_router(authority.router, prefix="/api", tags=["Disaster Authority Decision Support"])
app.include_router(simulation.router, prefix="/api", tags=["Hydrological Stress-Test"])


frontend_dist = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "frontend",
    "dist",
)
frontend_index = os.path.join(frontend_dist, "index.html")

if os.path.isfile(frontend_index):
    app.mount(
        "/assets",
        StaticFiles(directory=os.path.join(frontend_dist, "assets")),
        name="frontend-assets",
    )

    @app.get("/", include_in_schema=False)
    def frontend_root():
        return FileResponse(frontend_index)

    @app.get("/{frontend_path:path}", include_in_schema=False)
    def frontend_route(frontend_path: str):
        if frontend_path == "api" or frontend_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        return FileResponse(frontend_index)
else:

    @app.get("/")
    def root():
        return {
            "title": "RAIN-SHIELD AI API",
            "tagline": "Predict the rain. Map the risk. Warn before the flood.",
            "status": "OPERATIONAL",
            "mode": "LIVE TELEMETRY",
            "docs_url": "/docs",
        }
