import numpy as np
import pandas as pd


def generate_synthetic_weather_dataset(n_samples: int = 5000, random_state: int = 42) -> pd.DataFrame:
    """
    Generates a realistic synthetic meteorological dataset simulating Indian monsoon
    conditions (stratiform monsoon spells, pre-monsoon convective thunderstorms,
    depression squalls, and extreme cloudburst events) across urban/sub-urban domains.
    """
    rng = np.random.RandomState(random_state)

    # Base meteorological variables
    temperature = rng.normal(loc=28.0, scale=3.5, size=n_samples)  # 20 - 38 C
    temperature = np.clip(temperature, 18.0, 42.0)

    # Relative humidity is higher during monsoon conditions
    humidity = 60.0 + (38.0 - temperature) * 1.5 + rng.normal(0, 5, size=n_samples)
    humidity = np.clip(humidity, 45.0, 99.0)

    # Atmospheric pressure (low pressure depression induces heavy rain)
    pressure = rng.normal(loc=1004.0, scale=4.0, size=n_samples)
    pressure = np.clip(pressure, 985.0, 1018.0)

    wind_speed = rng.exponential(scale=12.0, size=n_samples) + rng.normal(5.0, 2.0, size=n_samples)
    wind_speed = np.clip(wind_speed, 2.0, 65.0)

    # Cloud index (INSAT proxy: 0.0 clear sky to 1.0 deep convective towers)
    cloud_index = np.clip((humidity / 100.0) * 0.7 + rng.uniform(0.1, 0.35, size=n_samples), 0.0, 1.0)

    # Spatial coordinates for demo regions (approx across Hyderabad, Mumbai, Chennai, etc.)
    latitude = rng.uniform(12.5, 20.0, size=n_samples)
    longitude = rng.uniform(72.5, 85.0, size=n_samples)

    hour = rng.randint(0, 24, size=n_samples)
    day = rng.randint(1, 31, size=n_samples)

    # Previous rainfall and intensity
    previous_rainfall = rng.exponential(scale=15.0, size=n_samples) * (humidity / 85.0)
    rainfall_intensity = rng.exponential(scale=10.0, size=n_samples) * (cloud_index ** 1.5)

    # Radar and satellite estimates (multi-source fusion inputs)
    # Doppler Radar QPE with sensor noise
    radar_rainfall = rainfall_intensity * rng.uniform(0.85, 1.15, size=n_samples) + rng.normal(0, 2, size=n_samples)
    radar_rainfall = np.clip(radar_rainfall, 0.0, None)

    # INSAT Hydro-Estimator with atmospheric attenuation noise
    satellite_rainfall = rainfall_intensity * rng.uniform(0.80, 1.20, size=n_samples) + rng.normal(0, 3, size=n_samples)
    satellite_rainfall = np.clip(satellite_rainfall, 0.0, None)

    # NWP numerical model forecast (NCUM/WRF)
    nwp_forecast = (rainfall_intensity * 2.5) + rng.normal(0, 5, size=n_samples)
    nwp_forecast = np.clip(nwp_forecast, 0.0, None)

    # Realistic physical relationship for target predictions:
    # +1h, +3h, +6h rainfall based on cloud cover, moisture convergence, pressure depression
    convective_force = (humidity / 100.0) * (cloud_index ** 1.8) * np.maximum(0, (1012.0 - pressure) / 5.0)
    
    # 1-hour ahead predicted rainfall
    rainfall_1h = (rainfall_intensity * 0.7) + (convective_force * 18.0) + (radar_rainfall * 0.2) + rng.normal(0, 3.0, size=n_samples)
    rainfall_1h = np.clip(rainfall_1h, 0.0, 140.0)

    # 3-hour cumulative predicted rainfall
    rainfall_3h = (rainfall_1h * 1.8) + (nwp_forecast * 0.35) + (convective_force * 30.0) + rng.normal(0, 6.0, size=n_samples)
    rainfall_3h = np.clip(rainfall_3h, 0.0, 220.0)

    # 6-hour cumulative predicted rainfall
    rainfall_6h = (rainfall_3h * 1.6) + (nwp_forecast * 0.7) + rng.normal(0, 9.0, size=n_samples)
    rainfall_6h = np.clip(rainfall_6h, 0.0, 320.0)

    # Heavy rain binary classification target (> 64.5 mm in 24h or > 35 mm in 3h)
    is_heavy_rain = ((rainfall_3h >= 35.0) | (rainfall_1h >= 25.0)).astype(int)

    df = pd.DataFrame({
        "previous_rainfall": np.round(previous_rainfall, 2),
        "rainfall_intensity": np.round(rainfall_intensity, 2),
        "temperature": np.round(temperature, 1),
        "humidity": np.round(humidity, 1),
        "wind_speed": np.round(wind_speed, 1),
        "pressure": np.round(pressure, 1),
        "cloud_index": np.round(cloud_index, 3),
        "radar_rainfall": np.round(radar_rainfall, 2),
        "satellite_rainfall": np.round(satellite_rainfall, 2),
        "nwp_forecast": np.round(nwp_forecast, 2),
        "hour": hour,
        "day": day,
        "latitude": np.round(latitude, 4),
        "longitude": np.round(longitude, 4),
        "target_rainfall_1h": np.round(rainfall_1h, 2),
        "target_rainfall_3h": np.round(rainfall_3h, 2),
        "target_rainfall_6h": np.round(rainfall_6h, 2),
        "target_heavy_rain": is_heavy_rain,
    })

    return df
