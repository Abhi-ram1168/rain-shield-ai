from typing import List, Dict, Any, Optional


def _terrain_score(elevation: float, slope: float) -> float:
    if elevation <= 15.0:
        elev_c = 92.0
    elif elevation <= 35.0:
        elev_c = 78.0
    elif elevation <= 65.0:
        elev_c = 58.0
    else:
        elev_c = 35.0

    if slope <= 1.0:
        slope_c = 92.0
    elif slope <= 2.0:
        slope_c = 75.0
    elif slope <= 3.5:
        slope_c = 48.0
    else:
        slope_c = max(12.0, 45.0 - (slope * 5.0))
    return (elev_c * 0.45) + (slope_c * 0.55)


def generate_structured_risk_contributions(
    rainfall_intensity: float,
    predicted_rainfall: float,
    cumulative_rainfall: float,
    elevation: float,
    slope: float,
    drainage_capacity: float,
    soil_saturation: float,
    distance_to_water: float,
    historical_flood_frequency: float,
    weights: Dict[str, float] = None,
    river_discharge_m3s: Optional[float] = None,
) -> List[Dict[str, Any]]:
    """
    Computes transparent, ranked risk contribution scores for physical hydrological drivers.
    """
    if weights is None:
        weights = {
            "rainfall_intensity": 0.30,
            "cumulative_rainfall": 0.15,
            "elevation": 0.15,
            "drainage": 0.15,
            "soil_saturation": 0.10,
            "historical_flooding": 0.10,
            "water_proximity": 0.05,
        }

    contributions = []

    norm_intensity = min(100.0, (rainfall_intensity / 50.0) * 100.0)
    score_intensity = round(norm_intensity * weights.get("rainfall_intensity", 0.30), 1)
    contributions.append({
        "driver_name": "Rainfall intensity",
        "contribution_score": int(round(score_intensity)),
        "raw_value": f"{rainfall_intensity:.1f} mm/hr",
        "category": "METEOROLOGICAL",
        "description": (
            f"Surface precipitation rate of {rainfall_intensity:.1f} mm/hr "
            f"({'Cloudburst / Torrential' if rainfall_intensity >= 40 else 'Heavy squall' if rainfall_intensity >= 15 else 'Light / Dry' if rainfall_intensity < 2 else 'Moderate'})"
        ),
    })

    effective_cum = cumulative_rainfall + (predicted_rainfall * 0.5)
    norm_cumulative = min(100.0, (effective_cum / 120.0) * 100.0)
    score_cumulative = round(norm_cumulative * weights.get("cumulative_rainfall", 0.15), 1)
    contributions.append({
        "driver_name": "Cumulative rainfall",
        "contribution_score": int(round(score_cumulative)),
        "raw_value": f"{cumulative_rainfall:.1f} mm (24h)",
        "category": "METEOROLOGICAL",
        "description": f"24h observed accumulation of {cumulative_rainfall:.1f} mm plus {predicted_rainfall:.1f} mm near-term forecast.",
    })

    drainage_deficiency = max(0.0, min(100.0, 100.0 - drainage_capacity))
    score_drainage = round(drainage_deficiency * weights.get("drainage", 0.15), 1)
    contributions.append({
        "driver_name": "Drainage deficiency",
        "contribution_score": int(round(score_drainage)),
        "raw_value": f"{drainage_capacity:.0f}% capacity",
        "category": "DRAINAGE",
        "description": f"Municipal stormwater network capacity at {drainage_capacity:.0f}% available discharge headroom.",
    })

    norm_soil = min(100.0, max(0.0, soil_saturation))
    score_soil = round(norm_soil * weights.get("soil_saturation", 0.10), 1)
    contributions.append({
        "driver_name": "Soil saturation",
        "contribution_score": int(round(score_soil)),
        "raw_value": f"{soil_saturation:.1f}%",
        "category": "HYDROLOGICAL",
        "description": f"Topsoil volumetric moisture saturation at {soil_saturation:.1f}%, governing surface runoff ratio.",
    })

    norm_elev = _terrain_score(elevation, slope)
    score_elevation = round(norm_elev * weights.get("elevation", 0.15), 1)
    contributions.append({
        "driver_name": "Terrain & slope susceptibility",
        "contribution_score": int(round(score_elevation)),
        "raw_value": f"{elevation:.0f}m ASL • {slope:.1f}°",
        "category": "TERRAIN",
        "description": f"DEM elevation {elevation:.1f}m ASL with {slope:.1f}° catchment gradient governing water retention.",
    })

    if distance_to_water <= 100.0:
        norm_water = 95.0
    elif distance_to_water <= 300.0:
        norm_water = 75.0
    elif distance_to_water <= 600.0:
        norm_water = 50.0
    else:
        norm_water = max(10.0, 100.0 - (distance_to_water / 15.0))
    if river_discharge_m3s is not None and river_discharge_m3s > 100.0:
        norm_water = min(100.0, norm_water + min(20.0, (river_discharge_m3s - 100.0) / 100.0))

    score_water = round(norm_water * weights.get("water_proximity", 0.05), 1)
    discharge_txt = f" • GloFAS {river_discharge_m3s:.1f} m³/s" if river_discharge_m3s is not None else ""
    contributions.append({
        "driver_name": "River proximity & discharge",
        "contribution_score": int(round(score_water)),
        "raw_value": f"{distance_to_water:.0f}m{discharge_txt}",
        "category": "HYDROLOGICAL",
        "description": f"Channel distance ({distance_to_water:.0f}m) to primary river or drainage outfall corridor.",
    })

    norm_hist = min(100.0, max(0.0, historical_flood_frequency))
    score_hist = round(norm_hist * weights.get("historical_flooding", 0.10), 1)
    contributions.append({
        "driver_name": "Historical flooding",
        "contribution_score": int(round(score_hist)),
        "raw_value": f"{historical_flood_frequency:.0f}% recurrence",
        "category": "HISTORICAL",
        "description": f"Historical basin inundation recurrence index of {historical_flood_frequency:.0f}%.",
    })

    contributions.sort(key=lambda x: x["contribution_score"], reverse=True)
    for idx, item in enumerate(contributions):
        item["rank"] = idx + 1

    return contributions


def generate_risk_explanations(
    rainfall_intensity: float,
    predicted_rainfall: float,
    cumulative_rainfall: float,
    elevation: float,
    slope: float,
    drainage_capacity: float,
    soil_saturation: float,
    distance_to_water: float,
    historical_flood_frequency: float,
    weights: Dict[str, float] = None,
    river_discharge_m3s: Optional[float] = None,
) -> List[str]:
    contributions = generate_structured_risk_contributions(
        rainfall_intensity=rainfall_intensity,
        predicted_rainfall=predicted_rainfall,
        cumulative_rainfall=cumulative_rainfall,
        elevation=elevation,
        slope=slope,
        drainage_capacity=drainage_capacity,
        soil_saturation=soil_saturation,
        distance_to_water=distance_to_water,
        historical_flood_frequency=historical_flood_frequency,
        weights=weights,
        river_discharge_m3s=river_discharge_m3s,
    )

    return [
        f"{c['driver_name']} (+{c['contribution_score']}): {c['description']} [Raw: {c['raw_value']}]"
        for c in contributions[:6]
    ]
