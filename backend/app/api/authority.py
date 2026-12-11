from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
import json
from app.database import get_db
from app.models.models import Location, RiskPrediction, Alert, Shelter, Hospital, Road
from app.schemas.schemas import (
    AuthorityResponse,
    AuthorityZonePriority,
    AlertResponse,
    ShelterResponse,
    HospitalResponse,
    RoadResponse,
)
from app.api.alerts import _parse_lifecycle_timestamps

router = APIRouter()


@router.get("/authority", response_model=AuthorityResponse)
def get_authority_overview(db: Session = Depends(get_db)):
    locations = db.query(Location).all()
    risks = {r.location_id: r for r in db.query(RiskPrediction).all()}
    alerts_query = db.query(Alert, Location).join(Location, Alert.location_id == Location.id).all()
    shelters = db.query(Shelter).all()
    hospitals = db.query(Hospital).all()
    roads = db.query(Road).all()

    priorities = []
    total_pop_exposed = 0
    critical_zones = 0
    high_risk_zones = 0

    for loc in locations:
        risk = risks.get(loc.id)
        inundation_risk = getattr(risk, "inundation_risk_score", 35.0) if risk else 35.0
        risk_lvl = risk.risk_level if risk else "MEDIUM"
        depth_min = getattr(risk, "estimated_depth_min_cm", 0.0) if risk else 0.0
        depth_max = getattr(risk, "estimated_depth_max_cm", 2.0) if risk else 2.0
        depth_range = f"{int(depth_min)}–{int(depth_max)} cm"

        total_pop_exposed += loc.population_exposure

        if risk_lvl == "CRITICAL":
            critical_zones += 1
            rank = "P1 — IMMEDIATE"
            rec_action = "Evacuation recommendation & causeway road closure"
            action_code = "EVACUATE"
            infra_note = "Causeways submerged; Hospitals on Red Triage"
            status = "IN RESPONSE"
        elif risk_lvl == "HIGH":
            high_risk_zones += 1
            rank = "P2 — HIGH"
            rec_action = "Shelter activation & emergency dewatering pump dispatch"
            action_code = "PREPARE"
            infra_note = "Arterials vulnerable; Shelters on Standby"
            status = "ACKNOWLEDGED"
        elif risk_lvl == "MEDIUM":
            rank = "P3 — MONITOR"
            rec_action = "Ward sluice monitoring & localized drainage watch"
            action_code = "MONITOR"
            infra_note = "Normal drainage clearance; Road open"
            status = "PENDING"
        else:
            rank = "P4 — ROUTINE"
            rec_action = "Routine telemetry surveillance"
            action_code = "SURVEILLANCE"
            infra_note = "Corridor clear"
            status = "RESOLVED"

        priorities.append(
            AuthorityZonePriority(
                priority_rank=rank,
                zone_name=loc.name,
                city=loc.city,
                risk_level=risk_lvl,
                inundation_risk_score=inundation_risk,
                flood_probability=inundation_risk,
                estimated_depth_range=depth_range,
                population_exposed=loc.population_exposure,
                recommended_action=rec_action,
                action_required=action_code,
                vulnerable_infrastructure=infra_note,
                response_status=status,
            )
        )

    rank_order = {
        "P1 — IMMEDIATE": 1,
        "P2 — HIGH": 2,
        "P3 — MONITOR": 3,
        "P4 — ROUTINE": 4,
    }
    priorities.sort(key=lambda p: (rank_order.get(p.priority_rank, 99), -p.inundation_risk_score))

    active_alerts_list = []
    for alert, loc in alerts_query:
        try:
            actions = json.loads(alert.recommended_actions_json)
        except Exception:
            actions = [alert.recommended_actions_json]

        timestamps = _parse_lifecycle_timestamps(alert.lifecycle_timestamps_json, alert.created_at)
        inundation_score = getattr(alert, "inundation_risk_score", alert.flood_probability)
        d_min = getattr(alert, "estimated_depth_min_cm", 0.0) or 0.0
        d_max = getattr(alert, "estimated_depth_max_cm", 0.0) or 0.0
        stage = getattr(alert, "lifecycle_stage", "ALERT_GENERATED") or "ALERT_GENERATED"

        active_alerts_list.append(
            AlertResponse(
                id=alert.id,
                location_id=alert.location_id,
                location_name=loc.name,
                level=alert.level,
                title=alert.title,
                reason=alert.reason,
                expected_rainfall_min=alert.expected_rainfall_min,
                expected_rainfall_max=alert.expected_rainfall_max,
                inundation_risk_score=inundation_score,
                flood_probability=inundation_score,
                estimated_depth_min_cm=d_min,
                estimated_depth_max_cm=d_max,
                lead_time_minutes=alert.lead_time_minutes,
                confidence=alert.confidence,
                resolution=alert.resolution,
                recommended_actions=actions,
                acknowledged=alert.acknowledged,
                status=alert.status,
                lifecycle_stage=stage,
                lifecycle_timestamps=timestamps,
                created_at=alert.created_at,
            )
        )

    affected_roads = [r for r in roads if r.status in ("CLOSED", "RESTRICTED") or r.inundation_risk != "PASSABLE"]
    hospitals_alert = [h for h in hospitals if h.status != "OPERATIONAL"]

    return AuthorityResponse(
        critical_zones_count=critical_zones,
        high_risk_zones_count=high_risk_zones,
        affected_roads_count=len(affected_roads),
        shelters_available_count=len(shelters),
        hospitals_alert_count=len(hospitals_alert),
        total_population_exposed=total_pop_exposed,
        evacuation_priorities=priorities,
        active_alerts=active_alerts_list,
        shelters=[ShelterResponse.model_validate(s) for s in shelters],
        hospitals=[HospitalResponse.model_validate(h) for h in hospitals],
        roads=[RoadResponse.model_validate(r) for r in roads],
    )
