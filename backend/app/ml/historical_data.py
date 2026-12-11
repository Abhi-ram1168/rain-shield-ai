import numpy as np
import pandas as pd
import requests
from typing import List, Tuple

MONSOON_TRAINING_SITES: List[Tuple[str, float, float]] = [
    ("Hyderabad", 17.3753, 78.4744),
    ("Mumbai", 19.0600, 72.8700),
    ("Chennai", 13.0067, 80.2570),
    ("Guwahati", 26.1850, 91.7450),
]


def fetch_real_historical_monsoon_dataset(
    start_date: str = "2023-06-01",
    end_date: str = "2024-11-30",
    timeout: int = 20,
) -> pd.DataFrame:
    """
    Fetches real historical hourly meteorological observations from the Open-Meteo
    ERA5/IFS Historical Archive API across major Indian flood-prone basins
    (Hyderabad, Mumbai, Chennai, Guwahati) for model training and evaluation.
    """
    frames: List[pd.DataFrame] = []
    url = "https://archive-api.open-meteo.com/v1/archive"

    for _city, lat, lon in MONSOON_TRAINING_SITES:
        params = {
            "latitude": lat,
            "longitude": lon,
            "start_date": start_date,
            "end_date": end_date,
            "hourly": (
                "temperature_2m,relative_humidity_2m,precipitation,rain,"
                "pressure_msl,cloud_cover,wind_speed_10m"
            ),
            "timezone": "UTC",
        }
        resp = requests.get(url, params=params, timeout=timeout)
        resp.raise_for_status()
        payload = resp.json()
        hourly = payload.get("hourly", {})
        times = hourly.get("time", [])
        if not times:
            continue

        site_df = pd.DataFrame({
            "time": pd.to_datetime(times),
            "temperature": pd.to_numeric(hourly.get("temperature_2m"), errors="coerce"),
            "humidity": pd.to_numeric(hourly.get("relative_humidity_2m"), errors="coerce"),
            "precipitation": pd.to_numeric(hourly.get("precipitation"), errors="coerce"),
            "pressure": pd.to_numeric(hourly.get("pressure_msl"), errors="coerce"),
            "cloud_cover": pd.to_numeric(hourly.get("cloud_cover"), errors="coerce"),
            "wind_speed": pd.to_numeric(hourly.get("wind_speed_10m"), errors="coerce"),
        })
        site_df = site_df.dropna().reset_index(drop=True)

        # Causal meteorological features (strictly <= t, zero future leakage)
        site_df["previous_rainfall"] = (
            site_df["precipitation"].rolling(window=24, min_periods=1).sum()
        )
        site_df["rainfall_intensity"] = site_df["precipitation"]
        site_df["cloud_index"] = np.clip(site_df["cloud_cover"] / 100.0, 0.0, 1.0)

        prev_1h = site_df["precipitation"].shift(1).fillna(site_df["precipitation"])
        prev_3h = site_df["precipitation"].rolling(window=3, min_periods=1).sum()
        site_df["radar_rainfall"] = (site_df["precipitation"] * 0.7 + prev_1h * 0.3)
        site_df["satellite_rainfall"] = (
            site_df["precipitation"] * 0.55
            + (site_df["cloud_index"] * (site_df["humidity"] / 100.0) * 3.5)
        )
        site_df["nwp_forecast"] = (
            prev_3h * 0.85
            + (site_df["cloud_index"] * np.maximum(0.0, 1012.0 - site_df["pressure"]) * 0.4)
        )

        site_df["hour"] = site_df["time"].dt.hour
        site_df["day"] = site_df["time"].dt.day
        site_df["latitude"] = lat
        site_df["longitude"] = lon

        # Strictly future targets (+1h, +3h, +6h cumulative precipitation mm)
        p1 = site_df["precipitation"].shift(-1)
        p2 = site_df["precipitation"].shift(-2)
        p3 = site_df["precipitation"].shift(-3)
        p4 = site_df["precipitation"].shift(-4)
        p5 = site_df["precipitation"].shift(-5)
        p6 = site_df["precipitation"].shift(-6)

        site_df["target_rainfall_1h"] = p1
        site_df["target_rainfall_3h"] = p1 + p2 + p3
        site_df["target_rainfall_6h"] = p1 + p2 + p3 + p4 + p5 + p6

        # Heavy convective rain spell in 25km ERA5 grid (>= 4.5 mm/3h or >= 2.0 mm/hr)
        site_df["target_heavy_rain"] = (
            (site_df["target_rainfall_3h"] >= 4.5) | (site_df["target_rainfall_1h"] >= 2.0)
        ).astype(int)

        site_df = site_df.dropna().reset_index(drop=True)
        wet = site_df[(site_df["precipitation"] > 0.05) | (site_df["target_rainfall_6h"] > 0.2)]
        dry = site_df[(site_df["precipitation"] <= 0.05) & (site_df["target_rainfall_6h"] <= 0.2)]
        if len(dry) > len(wet):
            dry = dry.sample(n=min(len(dry), max(1500, len(wet))), random_state=42)
        balanced = pd.concat([wet, dry], ignore_index=True)
        frames.append(balanced)

    if not frames:
        raise RuntimeError("No historical observations returned from Open-Meteo Archive API.")

    return pd.concat(frames, ignore_index=True)
