from typing import Tuple


def determine_prediction_resolution(
    has_high_res_dem: bool,
    has_drainage_network: bool,
    data_adequacy_pct: float,
) -> Tuple[str, str]:
    """
    Progressive-Resolution Flood Risk Engine:
    - LOCALIZED (Street/Micro-Zone level): Requires high-res DEM (<10m) + drainage network + adequacy >= 75%
    - ZONE (Municipal Ward/Sub-Catchment level): Standard terrain + adequacy >= 60%
    - AREA (Regional/District Basin level): Missing drainage or coarse terrain; confidence reduced
    """
    if has_high_res_dem and has_drainage_network and data_adequacy_pct >= 75.0:
        resolution = "LOCALIZED"
        rationale = "High-resolution DEM (10m) and municipal stormwater GIS network available. Street/Micro-zone resolution enabled."
    elif data_adequacy_pct >= 60.0 and (has_high_res_dem or has_drainage_network):
        resolution = "ZONE LEVEL"
        rationale = "Municipal ward boundary elevation and hydrological proxy available. Ward/Zone level resolution enabled."
    else:
        resolution = "AREA LEVEL"
        rationale = "Critical drainage or micro-topography data unavailable. Resolution downgraded to broad catchment/area level with reduced confidence."

    return resolution, rationale
