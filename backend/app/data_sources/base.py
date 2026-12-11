from abc import ABC, abstractmethod
from typing import Dict, Any
from datetime import datetime


class BaseDataSource(ABC):
    """
    Abstract base class for all meteorological, hydrological, terrain,
    and historical flood data ingestion sources.
    """

    def __init__(self, name: str, code: str, mode: str = "DEMO"):
        self.name = name
        self.code = code
        self.mode = mode
        self.status = "SIMULATED"  # SIMULATED, LIVE, UNAVAILABLE
        self.quality_percent = 90.0

    @abstractmethod
    def fetch(self, location_code: str = "HYD-ZONE-01") -> Dict[str, Any]:
        """Fetch observational or modeled data."""
        pass

    def get_metadata(self) -> Dict[str, Any]:
        """Returns provider specifications and future integration metadata."""
        return {
            "name": self.name,
            "code": self.code,
            "mode": self.mode,
            "status": self.status,
            "quality_percent": self.quality_percent,
            "last_updated": datetime.utcnow().isoformat(),
        }
