import json
from datetime import datetime, timedelta, timezone
from app.database import engine, Base, SessionLocal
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
from app.services.flood_engine import calculate_flood_risk


def seed_database(sync_live: bool = True):
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)

    print("Seeding Live Data Sources...")
    data_sources_data = [
        {
            "name": "Open-Meteo Global NWP (GFS / ECMWF IFS)",
            "code": "NCUM_WRF",
            "category": "METEOROLOGICAL",
            "status": "LIVE",
            "quality_percent": 94.0,
            "record_count": 42090,
            "mode": "LIVE API",
            "details": "Real-time 15-min & hourly NWP temperature, pressure MSL, humidity, wind, and precipitation forecasts",
        },
        {
            "name": "RainViewer Live Weather Radar Network",
            "code": "IMD_DWR",
            "category": "METEOROLOGICAL",
            "status": "LIVE",
            "quality_percent": 92.0,
            "record_count": 18400,
            "mode": "LIVE API",
            "details": "Live global composite Doppler radar reflectivity tiles & Marshall-Palmer QPE estimation",
        },
        {
            "name": "Surface Weather Telemetry (Open-Meteo / OWM)",
            "code": "IMD_AWS",
            "category": "METEOROLOGICAL",
            "status": "LIVE",
            "quality_percent": 93.0,
            "record_count": 52600,
            "mode": "LIVE API",
            "details": "Live surface weather station telemetry; supports optional OpenWeatherMap API key enrichment",
        },
        {
            "name": "Satellite Cloud & Soil Moisture Hydrology",
            "code": "INSAT_HEM",
            "category": "METEOROLOGICAL",
            "status": "LIVE",
            "quality_percent": 91.0,
            "record_count": 24800,
            "mode": "LIVE API",
            "details": "Live satellite cloud-cover fraction, IR brightness proxy, and 0-7cm volumetric soil moisture",
        },
        {
            "name": "GloFAS Global River Discharge Feed",
            "code": "GLOFAS_RIVER",
            "category": "HYDROLOGICAL",
            "status": "LIVE",
            "quality_percent": 89.0,
            "record_count": 8200,
            "mode": "LIVE API",
            "details": "Copernicus GloFAS real-time river discharge (m3/s) and floodplain surge forecast",
        },
        {
            "name": "Copernicus / SRTM 30m Digital Elevation Model",
            "code": "CARTODEM",
            "category": "TERRAIN",
            "status": "LIVE",
            "quality_percent": 90.0,
            "record_count": 4800,
            "mode": "LIVE API",
            "details": "Real-time DEM terrain elevation (m ASL), slope, and catchment flow gradient",
        },
        {
            "name": "Municipal GIS Stormwater Drainage Network",
            "code": "SWD_GIS",
            "category": "HYDROLOGICAL",
            "status": "ACTIVE",
            "quality_percent": 78.0,
            "record_count": 6400,
            "mode": "GIS VECTOR",
            "details": "Stormwater trunk conduits, major nallahs, and retention outfall vectors",
        },
        {
            "name": "ERA5 Historical Monsoon & Flood Registry",
            "code": "HIST_FLOOD",
            "category": "HISTORICAL",
            "status": "ACTIVE",
            "quality_percent": 85.0,
            "record_count": 42090,
            "mode": "ERA5 ARCHIVE",
            "details": "Multi-year hourly ERA5 monsoon precipitation & basin inundation recurrence archive",
        },
    ]

    for ds in data_sources_data:
        db.add(DataSource(**ds, last_updated=now_naive))

    print("Seeding Monitored Catchments with GIS Vectors...")
    locations_data = [
        {
            "name": "Zone A - Musi River Basin",
            "city": "Hyderabad",
            "zone_code": "HYD-ZN-A",
            "latitude": 17.3753,
            "longitude": 78.4744,
            "elevation": 504.0,
            "slope": 1.2,
            "soil_saturation": 58.0,
            "drainage_capacity": 38.0,
            "distance_to_water": 85.0,
            "historical_flood_frequency": 85.0,
            "population_exposure": 18400,
            "has_high_res_dem": True,
            "has_drainage_network": True,
            "polygon_geojson": json.dumps({
                "type": "Polygon",
                "coordinates": [[
                    [78.460, 17.365],
                    [78.490, 17.365],
                    [78.495, 17.385],
                    [78.465, 17.390],
                    [78.460, 17.365],
                ]]
            }),
            "drainage_geojson": json.dumps({
                "type": "MultiLineString",
                "coordinates": [
                    [[78.465, 17.385], [78.472, 17.375]],
                    [[78.485, 17.388], [78.480, 17.375]],
                    [[78.470, 17.368], [78.474, 17.373]],
                ]
            }),
            "rivers_geojson": json.dumps({
                "type": "LineString",
                "coordinates": [
                    [78.455, 17.371],
                    [78.470, 17.374],
                    [78.485, 17.376],
                    [78.500, 17.373],
                ]
            }),
        },
        {
            "name": "Zone B - Begumpet Corridor",
            "city": "Hyderabad",
            "zone_code": "HYD-ZN-B",
            "latitude": 17.4447,
            "longitude": 78.4664,
            "elevation": 518.0,
            "slope": 2.1,
            "soil_saturation": 52.0,
            "drainage_capacity": 52.0,
            "distance_to_water": 280.0,
            "historical_flood_frequency": 65.0,
            "population_exposure": 11200,
            "has_high_res_dem": True,
            "has_drainage_network": True,
            "polygon_geojson": json.dumps({
                "type": "Polygon",
                "coordinates": [[
                    [78.450, 17.435],
                    [78.480, 17.435],
                    [78.485, 17.455],
                    [78.455, 17.455],
                    [78.450, 17.435],
                ]]
            }),
            "drainage_geojson": json.dumps({
                "type": "MultiLineString",
                "coordinates": [
                    [[78.455, 17.450], [78.464, 17.444]],
                    [[78.478, 17.450], [78.470, 17.442]],
                ]
            }),
            "rivers_geojson": json.dumps({
                "type": "LineString",
                "coordinates": [
                    [78.452, 17.442],
                    [78.468, 17.445],
                    [78.482, 17.448],
                ]
            }),
        },
        {
            "name": "Zone C - Gachibowli Plateau",
            "city": "Hyderabad",
            "zone_code": "HYD-ZN-C",
            "latitude": 17.4401,
            "longitude": 78.3489,
            "elevation": 546.0,
            "slope": 4.8,
            "soil_saturation": 40.0,
            "drainage_capacity": 78.0,
            "distance_to_water": 650.0,
            "historical_flood_frequency": 25.0,
            "population_exposure": 7800,
            "has_high_res_dem": True,
            "has_drainage_network": False,
            "polygon_geojson": json.dumps({
                "type": "Polygon",
                "coordinates": [[
                    [78.330, 17.425],
                    [78.365, 17.425],
                    [78.370, 17.455],
                    [78.335, 17.450],
                    [78.330, 17.425],
                ]]
            }),
            "drainage_geojson": None,
            "rivers_geojson": None,
        },
        {
            "name": "Mithi River Lowland Basin",
            "city": "Mumbai",
            "zone_code": "BOM-ZN-01",
            "latitude": 19.0600,
            "longitude": 72.8700,
            "elevation": 8.0,
            "slope": 0.8,
            "soil_saturation": 64.0,
            "drainage_capacity": 32.0,
            "distance_to_water": 45.0,
            "historical_flood_frequency": 92.0,
            "population_exposure": 32000,
            "has_high_res_dem": True,
            "has_drainage_network": True,
            "polygon_geojson": json.dumps({
                "type": "Polygon",
                "coordinates": [[
                    [72.850, 19.045],
                    [72.890, 19.045],
                    [72.895, 19.075],
                    [72.855, 19.075],
                    [72.850, 19.045],
                ]]
            }),
            "drainage_geojson": json.dumps({
                "type": "MultiLineString",
                "coordinates": [
                    [[72.860, 19.055], [72.870, 19.060]],
                    [[72.885, 19.065], [72.872, 19.060]],
                ]
            }),
            "rivers_geojson": json.dumps({
                "type": "LineString",
                "coordinates": [
                    [72.855, 19.052],
                    [72.870, 19.060],
                    [72.888, 19.070],
                ]
            }),
        },
        {
            "name": "Adyar River Estuary Catchment",
            "city": "Chennai",
            "zone_code": "MAA-ZN-01",
            "latitude": 13.0067,
            "longitude": 80.2570,
            "elevation": 11.0,
            "slope": 1.1,
            "soil_saturation": 62.0,
            "drainage_capacity": 44.0,
            "distance_to_water": 120.0,
            "historical_flood_frequency": 75.0,
            "population_exposure": 21000,
            "has_high_res_dem": True,
            "has_drainage_network": True,
            "polygon_geojson": json.dumps({
                "type": "Polygon",
                "coordinates": [[
                    [80.240, 12.990],
                    [80.275, 12.990],
                    [80.280, 13.020],
                    [80.245, 13.020],
                    [80.240, 12.990],
                ]]
            }),
            "drainage_geojson": json.dumps({
                "type": "MultiLineString",
                "coordinates": [
                    [[80.248, 13.005], [80.256, 13.008]],
                ]
            }),
            "rivers_geojson": json.dumps({
                "type": "LineString",
                "coordinates": [
                    [80.242, 13.004],
                    [80.258, 13.007],
                    [80.275, 13.010],
                ]
            }),
        },
        {
            "name": "Brahmaputra Floodplain North",
            "city": "Guwahati",
            "zone_code": "GAU-ZN-01",
            "latitude": 26.1850,
            "longitude": 91.7450,
            "elevation": 54.0,
            "slope": 1.5,
            "soil_saturation": 66.0,
            "drainage_capacity": 40.0,
            "distance_to_water": 90.0,
            "historical_flood_frequency": 88.0,
            "population_exposure": 16500,
            "has_high_res_dem": False,
            "has_drainage_network": True,
            "polygon_geojson": json.dumps({
                "type": "Polygon",
                "coordinates": [[
                    [91.725, 26.170],
                    [91.765, 26.170],
                    [91.770, 26.200],
                    [91.730, 26.200],
                    [91.725, 26.170],
                ]]
            }),
            "drainage_geojson": json.dumps({
                "type": "MultiLineString",
                "coordinates": [
                    [[91.735, 26.180], [91.745, 26.185]],
                ]
            }),
            "rivers_geojson": json.dumps({
                "type": "LineString",
                "coordinates": [
                    [91.728, 26.182],
                    [91.748, 26.188],
                    [91.768, 26.192],
                ]
            }),
        },
    ]

    location_objs = []
    for loc in locations_data:
        obj = Location(**loc)
        db.add(obj)
        location_objs.append(obj)
    db.commit()

    for loc in location_objs:
        obs = WeatherObservation(
            location_id=loc.id,
            temperature=26.5,
            humidity=72.0,
            wind_speed=12.0,
            pressure=1010.0,
            rainfall_current=0.0,
            rainfall_intensity=0.0,
            cumulative_rainfall_24h=0.0,
            cloud_index=0.25,
            radar_reflectivity=12.0,
            satellite_cloud_top_temp=4.0,
            nwp_rainfall_forecast=0.0,
            recorded_at=now_naive,
        )
        db.add(obs)

        for h in (1, 3, 6):
            db.add(
                RainfallPrediction(
                    location_id=loc.id,
                    horizon_hours=h,
                    predicted_rainfall=0.0,
                    heavy_rain_probability=5.0,
                    confidence=85.0,
                    predicted_at=now_naive,
                )
            )

        res = (
            "LOCALIZED"
            if (loc.has_high_res_dem and loc.has_drainage_network)
            else ("ZONE LEVEL" if (loc.has_high_res_dem or loc.has_drainage_network) else "AREA LEVEL")
        )

        inundation_risk, risk_lvl, top_factors, contributions, depth_estimate = calculate_flood_risk(
            rainfall_intensity=0.0,
            cumulative_rainfall=0.0,
            elevation=loc.elevation,
            slope=loc.slope,
            drainage_capacity=loc.drainage_capacity,
            soil_saturation=loc.soil_saturation,
            distance_to_water=loc.distance_to_water,
            historical_flood_frequency=loc.historical_flood_frequency,
            predicted_rainfall_3h=0.0,
            has_high_res_dem=loc.has_high_res_dem,
            has_drainage_network=loc.has_drainage_network,
        )

        adequacy_map = {
            "rainfall": 96.0,
            "radar": 92.0,
            "satellite": 93.0,
            "weather_station": 91.0,
            "nwp": 94.0,
            "terrain": 90.0 if loc.has_high_res_dem else 60.0,
            "drainage": 78.0 if loc.has_drainage_network else None,
            "historical": 84.0,
            "overall_adequacy": 89.0 if loc.has_drainage_network and loc.has_high_res_dem else 74.0,
        }

        db.add(
            RiskPrediction(
                location_id=loc.id,
                inundation_risk_score=inundation_risk,
                flood_probability=inundation_risk,
                risk_level=risk_lvl,
                prediction_resolution=res,
                overall_confidence=depth_estimate["confidence_percent"],
                estimated_depth_min_cm=depth_estimate["estimated_depth_min_cm"],
                estimated_depth_max_cm=depth_estimate["estimated_depth_max_cm"],
                uncertainty_cm=depth_estimate["uncertainty_cm"],
                top_factors_json=json.dumps(top_factors),
                contributions_json=json.dumps(contributions),
                data_adequacy_json=json.dumps(adequacy_map),
                assessed_at=now_naive,
            )
        )

        timestamps = {
            "PREDICTION": (now_naive - timedelta(minutes=15)).isoformat(),
            "ALERT_GENERATED": now_naive.isoformat(),
            "AUTHORITY_ACKNOWLEDGED": None,
            "ACTION_RECOMMENDED": None,
            "RESOLVED": None,
        }
        db.add(
            Alert(
                location_id=loc.id,
                level="YELLOW" if risk_lvl == "MEDIUM" else ("ORANGE" if risk_lvl == "HIGH" else "GREEN"),
                title=f"TELEMETRY WATCH — {loc.name}",
                reason="Awaiting live telemetry sync.",
                expected_rainfall_min=0.0,
                expected_rainfall_max=2.0,
                inundation_risk_score=inundation_risk,
                flood_probability=inundation_risk,
                estimated_depth_min_cm=depth_estimate["estimated_depth_min_cm"],
                estimated_depth_max_cm=depth_estimate["estimated_depth_max_cm"],
                lead_time_minutes=240,
                confidence=depth_estimate["confidence_percent"],
                resolution=res,
                recommended_actions_json=json.dumps(["Monitor catchment drainage telemetry"]),
                acknowledged=False,
                status="PENDING",
                lifecycle_stage="ALERT_GENERATED",
                lifecycle_timestamps_json=json.dumps(timestamps),
                created_at=now_naive,
            )
        )

        db.add(
            Shelter(
                location_id=loc.id,
                name=f"{loc.name} Community Relief Center",
                latitude=loc.latitude + 0.005,
                longitude=loc.longitude + 0.005,
                capacity=850,
                current_occupancy=0,
                status="READY",
                contact="+91-1800-425-0100",
            )
        )

        db.add(
            Hospital(
                location_id=loc.id,
                name=f"{loc.name} Area Emergency Hospital",
                latitude=loc.latitude - 0.004,
                longitude=loc.longitude + 0.004,
                total_beds=320,
                emergency_icu_available=28,
                status="OPERATIONAL",
                contact="+91-108",
            )
        )

        db.add(
            Road(
                location_id=loc.id,
                name=f"{loc.name} Causeway & Drainage Arterial",
                inundation_risk="PASSABLE",
                status="OPEN",
                water_depth_cm=0.0,
            )
        )

    db.commit()

    if sync_live:
        try:
            from app.services.live_weather import sync_all_locations_live
            sync_res = sync_all_locations_live(db)
            print("Initial live weather sync result:", sync_res)
        except Exception as exc:
            print(f"Live sync skipped during seed ({exc})")

    db.close()
    print("Database initialization completed successfully.")


if __name__ == "__main__":
    seed_database()
