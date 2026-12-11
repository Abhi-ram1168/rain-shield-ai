import os
import json
import joblib
import pandas as pd
from typing import Dict, Any
from datetime import datetime, timezone

ML_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "ml_models",
)
REG_PATH = os.path.join(ML_DIR, "rf_regressor.joblib")
CLS_PATH = os.path.join(ML_DIR, "rf_classifier.joblib")
METRICS_PATH = os.path.join(ML_DIR, "metrics.json")

FEATURE_COLS = [
    "previous_rainfall",
    "rainfall_intensity",
    "temperature",
    "humidity",
    "wind_speed",
    "pressure",
    "cloud_index",
    "radar_rainfall",
    "satellite_rainfall",
    "nwp_forecast",
    "hour",
    "day",
    "latitude",
    "longitude",
]

_reg_model = None
_cls_model = None
_metrics = None


def load_models(force_reload: bool = False):
    global _reg_model, _cls_model, _metrics
    if force_reload:
        _reg_model = None
        _cls_model = None
        _metrics = None
    if _reg_model is None and os.path.exists(REG_PATH):
        _reg_model = joblib.load(REG_PATH)
    if _cls_model is None and os.path.exists(CLS_PATH):
        _cls_model = joblib.load(CLS_PATH)
    if _metrics is None and os.path.exists(METRICS_PATH):
        with open(METRICS_PATH, "r") as f:
            _metrics = json.load(f)


def get_model_metrics() -> Dict[str, Any]:
    load_models()
    if _metrics:
        return _metrics
    return {
        "model_name": "Multi-Horizon Random Forest Regressor & Classifier",
        "model_type": "RandomForestRegressor / Classifier",
        "status": "NOT_TRAINED",
        "training_samples": 0,
        "features": FEATURE_COLS,
        "training_data": "Open-Meteo ERA5/IFS Historical Monsoon Archive",
        "mae": 0.0,
        "rmse": 0.0,
        "r2_score": 0.0,
        "f1_score": 0.0,
        "feature_importances": {},
        "validation_disclaimer": "Model training required.",
        "trained_at": "N/A",
    }


def predict_rainfall(features: Dict[str, float]) -> Dict[str, Any]:
    load_models()
    now_utc = datetime.now(timezone.utc)
    row = {col: float(features.get(col, 0.0)) for col in FEATURE_COLS}
    if "hour" not in features:
        row["hour"] = float(now_utc.hour)
    if "day" not in features:
        row["day"] = float(now_utc.day)

    df_input = pd.DataFrame([row])

    if _reg_model is not None and _cls_model is not None:
        reg_pred = _reg_model.predict(df_input)[0]  # [1h, 3h, 6h]
        p_1h = max(0.0, round(float(reg_pred[0]), 2))
        p_3h = max(0.0, round(float(reg_pred[1]), 2))
        p_6h = max(0.0, round(float(reg_pred[2]), 2))

        # Ensure monotonic horizon accumulation (6h >= 3h >= 1h)
        p_3h = max(p_3h, p_1h)
        p_6h = max(p_6h, p_3h)

        cls_probs = _cls_model.predict_proba(df_input)[0]
        heavy_prob = round(float(cls_probs[1] * 100.0), 1) if len(cls_probs) > 1 else 50.0
    else:
        intensity = float(features.get("rainfall_intensity", 0.0))
        p_1h = round(intensity * 0.85, 2)
        p_3h = round(intensity * 2.2, 2)
        p_6h = round(intensity * 3.8, 2)
        heavy_prob = min(95.0, round((p_3h / 35.0) * 100.0, 1))

    # Confidence based on radar/satellite/NWP alignment
    radar = float(features.get("radar_rainfall", 0.0))
    satellite = float(features.get("satellite_rainfall", 0.0))
    discrepancy = abs(radar - satellite)
    confidence = max(55.0, min(95.0, round(92.0 - (discrepancy * 0.8), 1)))

    horizons = [
        {
            "horizon_hours": 1,
            "horizon_label": "+1 Hour Ahead",
            "predicted_rainfall": p_1h,
            "heavy_rain_probability": round(min(98.0, heavy_prob * 0.85), 1),
            "confidence": confidence,
        },
        {
            "horizon_hours": 3,
            "horizon_label": "+3 Hours Ahead",
            "predicted_rainfall": p_3h,
            "heavy_rain_probability": heavy_prob,
            "confidence": round(max(50.0, confidence - 3.0), 1),
        },
        {
            "horizon_hours": 6,
            "horizon_label": "+6 Hours Ahead",
            "predicted_rainfall": p_6h,
            "heavy_rain_probability": round(min(99.0, heavy_prob * 1.1), 1),
            "confidence": round(max(45.0, confidence - 7.0), 1),
        },
    ]

    return {
        "horizons": horizons,
        "predicted_rainfall_3h": p_3h,
        "heavy_rain_probability": heavy_prob,
        "confidence": confidence,
    }
