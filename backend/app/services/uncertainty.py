from typing import Dict, Any, List


def calculate_inundation_depth_and_uncertainty(
    rainfall_intensity: float,
    cumulative_rainfall: float,
    predicted_rainfall_3h: float,
    elevation: float,
    slope: float,
    drainage_capacity: float,
    soil_saturation: float,
    distance_to_water: float,
    historical_flood_frequency: float,
    data_adequacy_pct: float,
    has_high_res_dem: bool = True,
    has_drainage_network: bool = True,
    data_quality_scores: Dict[str, float] = None,
) -> Dict[str, Any]:
    """
    Hydrological estimation of localized inundation depth range and uncertainty bounds.
    """
    if data_quality_scores is None:
        data_quality_scores = {}

    runoff_coeff = min(1.0, max(0.15, (soil_saturation / 100.0) * 1.05))
    effective_rain_flux = (
        (rainfall_intensity * 1.0)
        + (cumulative_rainfall * 0.12)
        + (predicted_rainfall_3h * 0.20)
    ) * runoff_coeff

    discharge_capacity_mm_hr = (drainage_capacity / 100.0) * 35.0
    net_ponding_flux_mm = max(0.0, effective_rain_flux - discharge_capacity_mm_hr)

    depression_multiplier = 1.0
    if elevation < 25.0:
        depression_multiplier += 1.35
    elif elevation < 60.0:
        depression_multiplier += 0.80
    elif slope < 2.0:
        depression_multiplier += 0.45
    else:
        depression_multiplier += 0.10

    slope_retention = max(0.5, 2.8 / max(0.4, slope))
    depression_multiplier *= min(1.8, slope_retention)

    river_proximity_mult = 1.0
    if distance_to_water <= 100.0:
        river_proximity_mult = 1.35
    elif distance_to_water <= 300.0:
        river_proximity_mult = 1.15
    elif distance_to_water <= 600.0:
        river_proximity_mult = 1.05

    hist_factor = 1.0 + (historical_flood_frequency / 100.0) * 0.25

    if net_ponding_flux_mm <= 3.0:
        nominal_depth_cm = round(net_ponding_flux_mm * 0.8, 1)
    else:
        nominal_depth_cm = (
            (net_ponding_flux_mm * 0.55)
            * depression_multiplier
            * river_proximity_mult
            * hist_factor
        )

    nominal_depth_cm = max(0.0, min(220.0, nominal_depth_cm))
    base_uncertainty = max(3.0, nominal_depth_cm * 0.18)

    limitations: List[str] = []

    if not has_drainage_network:
        base_uncertainty += 8.0
        limitations.append(
            "Municipal stormwater GIS vector layer unavailable; drainage discharge proxy utilized."
        )

    if not has_high_res_dem:
        base_uncertainty += 6.0
        limitations.append(
            "Sub-10m high-resolution DEM unavailable (using 30m regional SRTM DEM); micro-catchment depressions smoothed."
        )

    if data_adequacy_pct < 75.0:
        base_uncertainty += 5.0
        limitations.append(
            f"Multi-source data adequacy below localized threshold ({data_adequacy_pct:.1f}% vs 75.0% required)."
        )

    radar_qual = data_quality_scores.get("radar", 88.0)
    if radar_qual < 80.0:
        limitations.append("Weather radar feed operating in degraded/fallback mode.")

    aws_qual = data_quality_scores.get("weather_station", 95.0)
    if aws_qual < 80.0:
        limitations.append("Surface weather station telemetry density below optimal threshold.")

    disclaimer = (
        "Hydrological depth envelope computed from live precipitation forcing, DEM slope, soil moisture, and drainage capacity."
    )

    uncertainty_cm = round(base_uncertainty, 0)
    min_depth_cm = max(0.0, round(nominal_depth_cm - (uncertainty_cm * 0.85), 0))
    max_depth_cm = round(nominal_depth_cm + (uncertainty_cm * 1.15), 0)

    if nominal_depth_cm < 1.5:
        min_depth_cm = 0.0
        max_depth_cm = round(max(0.0, nominal_depth_cm + 2.0), 0)
        uncertainty_cm = round((max_depth_cm - min_depth_cm) / 2.0, 0)

    confidence_percent = round(
        max(25.0, min(95.0, data_adequacy_pct - (uncertainty_cm * 0.4))), 1
    )

    if confidence_percent >= 80.0:
        confidence_level = "HIGH"
    elif confidence_percent >= 60.0:
        confidence_level = "MODERATE"
    else:
        confidence_level = "LOW"

    return {
        "estimated_depth_min_cm": min_depth_cm,
        "estimated_depth_max_cm": max_depth_cm,
        "uncertainty_cm": uncertainty_cm,
        "nominal_depth_cm": round(nominal_depth_cm, 1),
        "confidence_percent": confidence_percent,
        "confidence_level": confidence_level,
        "limitations": limitations,
        "disclaimer": disclaimer,
    }
