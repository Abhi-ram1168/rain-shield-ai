from typing import Dict, Any, Tuple, List
from app.services.risk_explanation import (
    generate_risk_explanations,
    generate_structured_risk_contributions,
)
from app.services.uncertainty import calculate_inundation_depth_and_uncertainty


DEFAULT_FLOOD_WEIGHTS = {
    "rainfall_intensity": 0.30,
    "cumulative_rainfall": 0.15,
    "elevation": 0.15,
    "drainage": 0.15,
    "soil_saturation": 0.10,
    "historical_flooding": 0.10,
    "water_proximity": 0.05,
}


def compute_terrain_susceptibility(elevation: float, slope: float) -> float:
    """
    Computes terrain ponding susceptibility (0-100) from DEM elevation and local slope.
    Combines coastal/lowland backwater risk (elevation < 40m ASL) with flat-basin
    retention risk (gentle slope <= 2.5 deg on inland river plateaus).
    """
    if elevation <= 15.0:
        elev_component = 92.0
    elif elevation <= 35.0:
        elev_component = 78.0
    elif elevation <= 65.0:
        elev_component = 58.0
    else:
        # Inland plateau basins flood via flat local gradient rather than sea-level altitude
        elev_component = 35.0

    # Gentle terrain gradient (< 1.5 deg) severely slows overland drainage
    if slope <= 1.0:
        slope_component = 92.0
    elif slope <= 2.0:
        slope_component = 75.0
    elif slope <= 3.5:
        slope_component = 48.0
    else:
        slope_component = max(12.0, 45.0 - (slope * 5.0))

    return round((elev_component * 0.45) + (slope_component * 0.55), 1)


def calculate_flood_risk(
    rainfall_intensity: float,
    cumulative_rainfall: float,
    elevation: float,
    slope: float,
    drainage_capacity: float,
    soil_saturation: float,
    distance_to_water: float,
    historical_flood_frequency: float,
    predicted_rainfall_3h: float = 0.0,
    data_adequacy_pct: float = 84.0,
    has_high_res_dem: bool = True,
    has_drainage_network: bool = True,
    data_quality_scores: Dict[str, float] = None,
    custom_weights: Dict[str, float] = None,
    river_discharge_m3s: float = None,
) -> Tuple[float, str, List[str], List[Dict[str, Any]], Dict[str, Any]]:
    """
    Progressive Inundation Risk Engine using normalized multi-parameter hydrological scoring.
    """
    weights = custom_weights or DEFAULT_FLOOD_WEIGHTS

    # Normalize custom weights so they always sum to 1.0
    weight_sum = sum(weights.values()) or 1.0
    norm_weights = {k: v / weight_sum for k, v in weights.items()}

    # 1. Normalize rainfall intensity (0-50 mm/hr -> 0-100 score)
    score_intensity = min(100.0, (rainfall_intensity / 50.0) * 100.0)

    # 2. Cumulative rainfall + near-term forecast (0-120 mm -> 0-100 score)
    effective_rain = cumulative_rainfall + (predicted_rainfall_3h * 0.5)
    score_cumulative = min(100.0, (effective_rain / 120.0) * 100.0)

    # 3. Terrain elevation & basin slope susceptibility
    score_elevation = compute_terrain_susceptibility(elevation, slope)

    # 4. Drainage deficiency score (Inverse of drainage capacity)
    score_drainage = max(0.0, min(100.0, 100.0 - drainage_capacity))

    # 5. Soil saturation (0-100%)
    score_soil = min(100.0, max(0.0, soil_saturation))

    # 6. Historical flooding frequency (0-100%)
    score_historical = min(100.0, max(0.0, historical_flood_frequency))

    # 7. Water proximity + GloFAS river discharge boost
    if distance_to_water <= 100.0:
        score_water = 95.0
    elif distance_to_water <= 300.0:
        score_water = 75.0
    elif distance_to_water <= 600.0:
        score_water = 50.0
    else:
        score_water = max(10.0, 100.0 - (distance_to_water / 15.0))

    if river_discharge_m3s is not None and river_discharge_m3s > 100.0:
        discharge_boost = min(20.0, (river_discharge_m3s - 100.0) / 100.0)
        score_water = min(100.0, score_water + discharge_boost)

    prob = (
        (score_intensity * norm_weights.get("rainfall_intensity", 0.30))
        + (score_cumulative * norm_weights.get("cumulative_rainfall", 0.15))
        + (score_elevation * norm_weights.get("elevation", 0.15))
        + (score_drainage * norm_weights.get("drainage", 0.15))
        + (score_soil * norm_weights.get("soil_saturation", 0.10))
        + (score_historical * norm_weights.get("historical_flooding", 0.10))
        + (score_water * norm_weights.get("water_proximity", 0.05))
    )

    inundation_risk_score = round(max(2.0, min(98.0, prob)), 1)

    if inundation_risk_score <= 25.0:
        risk_level = "LOW"
    elif inundation_risk_score <= 50.0:
        risk_level = "MEDIUM"
    elif inundation_risk_score <= 75.0:
        risk_level = "HIGH"
    else:
        risk_level = "CRITICAL"

    contributions = generate_structured_risk_contributions(
        rainfall_intensity=rainfall_intensity,
        predicted_rainfall=predicted_rainfall_3h,
        cumulative_rainfall=cumulative_rainfall,
        elevation=elevation,
        slope=slope,
        drainage_capacity=drainage_capacity,
        soil_saturation=soil_saturation,
        distance_to_water=distance_to_water,
        historical_flood_frequency=historical_flood_frequency,
        weights=norm_weights,
        river_discharge_m3s=river_discharge_m3s,
    )

    top_factors = generate_risk_explanations(
        rainfall_intensity=rainfall_intensity,
        predicted_rainfall=predicted_rainfall_3h,
        cumulative_rainfall=cumulative_rainfall,
        elevation=elevation,
        slope=slope,
        drainage_capacity=drainage_capacity,
        soil_saturation=soil_saturation,
        distance_to_water=distance_to_water,
        historical_flood_frequency=historical_flood_frequency,
        weights=norm_weights,
        river_discharge_m3s=river_discharge_m3s,
    )

    depth_estimate = calculate_inundation_depth_and_uncertainty(
        rainfall_intensity=rainfall_intensity,
        cumulative_rainfall=cumulative_rainfall,
        predicted_rainfall_3h=predicted_rainfall_3h,
        elevation=elevation,
        slope=slope,
        drainage_capacity=drainage_capacity,
        soil_saturation=soil_saturation,
        distance_to_water=distance_to_water,
        historical_flood_frequency=historical_flood_frequency,
        data_adequacy_pct=data_adequacy_pct,
        has_high_res_dem=has_high_res_dem,
        has_drainage_network=has_drainage_network,
        data_quality_scores=data_quality_scores,
    )

    return inundation_risk_score, risk_level, top_factors, contributions, depth_estimate
