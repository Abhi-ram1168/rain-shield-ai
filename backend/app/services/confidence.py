from typing import Dict, Any, Tuple


DEFAULT_WEIGHTS = {
    "rainfall": 0.20,
    "radar": 0.15,
    "satellite": 0.15,
    "weather_station": 0.15,
    "nwp": 0.10,
    "terrain": 0.10,
    "drainage": 0.10,
    "historical": 0.05,
}


def calculate_data_adequacy(
    data_quality_scores: Dict[str, float],
    drainage_available: bool = True,
    terrain_high_res: bool = True,
    weights: Dict[str, float] = None,
) -> Tuple[float, Dict[str, Any]]:
    """
    Computes weighted data adequacy percentage and flags missing critical datasets.
    If drainage or terrain is missing/low-res, penalizes overall confidence.
    """
    if weights is None:
        weights = DEFAULT_WEIGHTS.copy()

    # If drainage is unavailable, quality is 0
    scores = data_quality_scores.copy()
    if not drainage_available:
        scores["drainage"] = 0.0

    if not terrain_high_res:
        scores["terrain"] = min(scores.get("terrain", 85.0), 55.0)

    # Weighted sum
    total_weight = sum(weights.values())
    weighted_score = sum(scores.get(k, 70.0) * w for k, w in weights.items()) / total_weight

    # Penalty factor if critical channels are missing
    penalty = 0.0
    notes = []
    if not drainage_available:
        penalty += 12.0
        notes.append("Drainage network GIS layer unavailable")
    if not terrain_high_res:
        penalty += 8.0
        notes.append("High-resolution DEM unavailable; utilizing regional 30m proxy")

    overall_adequacy = max(10.0, round(weighted_score - penalty, 1))

    # Overall prediction confidence is tied directly to adequacy and observation consistency
    overall_confidence = max(25.0, min(95.0, overall_adequacy))

    detail_dict = {
        "rainfall": scores.get("rainfall", 92.0),
        "radar": scores.get("radar", 88.0),
        "satellite": scores.get("satellite", 90.0),
        "weather_station": scores.get("weather_station", 95.0),
        "nwp": scores.get("nwp", 84.0),
        "terrain": scores.get("terrain", 85.0),
        "drainage": scores.get("drainage") if drainage_available else None,
        "historical": scores.get("historical", 81.0),
        "overall_adequacy": overall_adequacy,
        "overall_confidence": overall_confidence,
        "drainage_available": drainage_available,
        "terrain_high_res": terrain_high_res,
        "notes": notes,
    }

    return overall_confidence, detail_dict
