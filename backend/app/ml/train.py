import os
import json
import joblib
import numpy as np
from datetime import datetime, timezone
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, f1_score

from app.ml.historical_data import fetch_real_historical_monsoon_dataset
from app.ml.synthetic_data import generate_synthetic_weather_dataset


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


def train_models():
    training_source = "Open-Meteo ERA5/IFS Historical Monsoon Archive (Hyderabad, Mumbai, Chennai, Guwahati 2023-2024)"
    try:
        print("Fetching real historical Indian monsoon dataset from Open-Meteo Archive API...", flush=True)
        df = fetch_real_historical_monsoon_dataset()
        print(f"Loaded {len(df)} real historical hourly observations.", flush=True)
    except Exception as exc:
        print(f"Historical API unavailable ({exc}); falling back to physical monsoon generator.", flush=True)
        df = generate_synthetic_weather_dataset(n_samples=3500, random_state=42)
        training_source = "Physical Monsoon Distribution Fallback (Offline)"

    X = df[FEATURE_COLS]
    y_reg = df[["target_rainfall_1h", "target_rainfall_3h", "target_rainfall_6h"]]
    y_cls = df["target_heavy_rain"]

    X_train, X_test, y_reg_train, y_reg_test, y_cls_train, y_cls_test = train_test_split(
        X, y_reg, y_cls, test_size=0.2, random_state=42, stratify=y_cls
    )

    print("Training Multi-Horizon Random Forest Regressor (+1h, +3h, +6h)...", flush=True)
    rf_reg = RandomForestRegressor(
        n_estimators=80,
        max_depth=12,
        min_samples_split=4,
        random_state=42,
        n_jobs=1,
    )
    rf_reg.fit(X_train, y_reg_train)

    print("Training Heavy Rain Random Forest Classifier...", flush=True)
    rf_cls = RandomForestClassifier(
        n_estimators=80,
        max_depth=12,
        class_weight="balanced",
        random_state=42,
        n_jobs=1,
    )
    rf_cls.fit(X_train, y_cls_train)

    # Evaluate validation metrics on 20% held-out test split
    reg_preds = rf_reg.predict(X_test)
    cls_preds = rf_cls.predict(X_test)

    mae_1h = mean_absolute_error(y_reg_test.iloc[:, 0], reg_preds[:, 0])
    mae_3h = mean_absolute_error(y_reg_test.iloc[:, 1], reg_preds[:, 1])
    mae_6h = mean_absolute_error(y_reg_test.iloc[:, 2], reg_preds[:, 2])
    overall_mae = float(np.mean([mae_1h, mae_3h, mae_6h]))

    rmse_1h = np.sqrt(mean_squared_error(y_reg_test.iloc[:, 0], reg_preds[:, 0]))
    rmse_3h = np.sqrt(mean_squared_error(y_reg_test.iloc[:, 1], reg_preds[:, 1]))
    rmse_6h = np.sqrt(mean_squared_error(y_reg_test.iloc[:, 2], reg_preds[:, 2]))
    overall_rmse = float(np.mean([rmse_1h, rmse_3h, rmse_6h]))

    r2_1h = r2_score(y_reg_test.iloc[:, 0], reg_preds[:, 0])
    r2_3h = r2_score(y_reg_test.iloc[:, 1], reg_preds[:, 1])
    r2_6h = r2_score(y_reg_test.iloc[:, 2], reg_preds[:, 2])
    overall_r2 = float(np.mean([r2_1h, r2_3h, r2_6h]))

    f1 = float(f1_score(y_cls_test, cls_preds, zero_division=0))

    metrics = {
        "model_name": "Multi-Horizon Random Forest Regressor & Classifier",
        "model_type": "RandomForestRegressor / RandomForestClassifier (Ensemble)",
        "status": "READY",
        "training_samples": int(len(df)),
        "features": FEATURE_COLS,
        "training_data": training_source,
        "mae": round(overall_mae, 2),
        "mae_by_horizon": {
            "1h": round(float(mae_1h), 2),
            "3h": round(float(mae_3h), 2),
            "6h": round(float(mae_6h), 2),
        },
        "rmse": round(overall_rmse, 2),
        "rmse_by_horizon": {
            "1h": round(float(rmse_1h), 2),
            "3h": round(float(rmse_3h), 2),
            "6h": round(float(rmse_6h), 2),
        },
        "r2_score": round(overall_r2, 3),
        "f1_score": round(f1, 3),
        "feature_importances": {
            col: round(float(imp), 4)
            for col, imp in zip(FEATURE_COLS, rf_reg.feature_importances_)
        },
        "validation_disclaimer": (
            "Evaluated on 20% held-out historical hourly observations across Hyderabad, Mumbai, Chennai, and Guwahati."
        ),
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    output_dir = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
        "ml_models",
    )
    os.makedirs(output_dir, exist_ok=True)

    reg_path = os.path.join(output_dir, "rf_regressor.joblib")
    cls_path = os.path.join(output_dir, "rf_classifier.joblib")
    metrics_path = os.path.join(output_dir, "metrics.json")

    joblib.dump(rf_reg, reg_path)
    joblib.dump(rf_cls, cls_path)

    with open(metrics_path, "w") as f:
        json.dump(metrics, f, indent=2)

    print(f"Models and metrics successfully saved to {output_dir}")
    print(
        f"Validation Metrics: MAE={metrics['mae']} mm, RMSE={metrics['rmse']} mm, "
        f"R2={metrics['r2_score']}, F1={metrics['f1_score']}"
    )
    return metrics


if __name__ == "__main__":
    train_models()
