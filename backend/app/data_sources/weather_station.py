from typing import Dict, Any
from datetime import datetime
from app.data_sources.base import BaseDataSource


class WeatherStationDataSource(BaseDataSource):
    """
    IMD Automatic Weather Station (AWS) & Automatic Rain Gauge (ARG) Network
    Future Real Integration: IMD AWS telemetry portal (REST API / MQTT stream)
    """

    def __init__(self):
        super().__init__(name="IMD Automatic Weather Station (AWS/ARG)", code="IMD_AWS")
        self.quality_percent = 95.0

    def fetch(self, location_code: str = "HYD-ZONE-01") -> Dict[str, Any]:
        return {
            "source": self.name,
            "code": self.code,
            "status": self.status,
            "temperature_c": 27.8,
            "humidity_percent": 88.0,
            "pressure_hpa": 1003.2,
            "wind_speed_kmh": 22.4,
            "rainfall_1h_mm": 18.2,
            "rainfall_cumulative_mm": 54.0,
            "timestamp": datetime.utcnow().isoformat(),
            "integration_note": "Future connector: IMD AWS telemetry data portal endpoint",
        }
