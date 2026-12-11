from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional, Dict
from datetime import datetime, timezone
import json
from app.database import get_db
from app.models.models import Alert, Location
from app.schemas.schemas import AlertResponse, AlertAcknowledgeRequest, AlertTransitionRequest

router = APIRouter()

VALID_LIFECYCLE_STAGES = [
    "PREDICTION",
    "ALERT_GENERATED",
    "AUTHORITY_ACKNOWLEDGED",
    "ACTION_RECOMMENDED",
    "RESOLVED",
]


def _parse_lifecycle_timestamps(raw_json: Optional[str], created_at: datetime) -> Dict[str, str]:
    if raw_json:
        try:
            return json.loads(raw_json)
        except Exception:
            pass
    return {
        "PREDICTION": created_at.isoformat(),
        "ALERT_GENERATED": created_at.isoformat(),
        "AUTHORITY_ACKNOWLEDGED": None,
        "ACTION_RECOMMENDED": None,
        "RESOLVED": None,
    }


@router.get("/alerts", response_model=List[AlertResponse])
def get_alerts(level: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Alert, Location).join(Location, Alert.location_id == Location.id)
    if isinstance(level, str) and level.strip() and level.upper() != "ALL":
        query = query.filter(Alert.level == level.upper())

    results = query.order_by(Alert.created_at.desc()).all()

    alert_responses = []
    for alert, loc in results:
        actions = []
        try:
            actions = json.loads(alert.recommended_actions_json)
        except Exception:
            actions = [alert.recommended_actions_json]

        timestamps = _parse_lifecycle_timestamps(alert.lifecycle_timestamps_json, alert.created_at)

        inundation_risk = getattr(alert, "inundation_risk_score", alert.flood_probability)
        depth_min = getattr(alert, "estimated_depth_min_cm", 0.0) or 0.0
        depth_max = getattr(alert, "estimated_depth_max_cm", 0.0) or 0.0
        stage = getattr(alert, "lifecycle_stage", "ALERT_GENERATED") or "ALERT_GENERATED"

        alert_responses.append(
            AlertResponse(
                id=alert.id,
                location_id=alert.location_id,
                location_name=loc.name,
                level=alert.level,
                title=alert.title,
                reason=alert.reason,
                expected_rainfall_min=alert.expected_rainfall_min,
                expected_rainfall_max=alert.expected_rainfall_max,
                inundation_risk_score=inundation_risk,
                flood_probability=inundation_risk,
                estimated_depth_min_cm=depth_min,
                estimated_depth_max_cm=depth_max,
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
    return alert_responses


@router.post("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, payload: AlertAcknowledgeRequest = AlertAcknowledgeRequest(), db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    alert.acknowledged = True
    alert.status = payload.status or "ACKNOWLEDGED"
    alert.lifecycle_stage = "AUTHORITY_ACKNOWLEDGED"

    timestamps = _parse_lifecycle_timestamps(alert.lifecycle_timestamps_json, alert.created_at)
    timestamps["AUTHORITY_ACKNOWLEDGED"] = datetime.now(timezone.utc).isoformat()
    alert.lifecycle_timestamps_json = json.dumps(timestamps)

    db.commit()
    return {
        "status": "success",
        "alert_id": alert_id,
        "new_status": alert.status,
        "lifecycle_stage": alert.lifecycle_stage,
        "timestamp": timestamps["AUTHORITY_ACKNOWLEDGED"],
        "message": f"Alert #{alert_id} acknowledged by disaster authority.",
    }


@router.post("/alerts/{alert_id}/transition")
def transition_alert_stage(alert_id: int, payload: AlertTransitionRequest, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    new_stage = payload.stage.upper()
    if new_stage not in VALID_LIFECYCLE_STAGES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid stage '{new_stage}'. Must be one of: {VALID_LIFECYCLE_STAGES}",
        )

    timestamps = _parse_lifecycle_timestamps(alert.lifecycle_timestamps_json, alert.created_at)
    now_iso = datetime.now(timezone.utc).isoformat()
    timestamps[new_stage] = now_iso

    alert.lifecycle_stage = new_stage
    alert.lifecycle_timestamps_json = json.dumps(timestamps)

    if new_stage == "AUTHORITY_ACKNOWLEDGED":
        alert.acknowledged = True
        alert.status = "ACKNOWLEDGED"
    elif new_stage == "ACTION_RECOMMENDED":
        alert.acknowledged = True
        alert.status = "IN_RESPONSE"
    elif new_stage == "RESOLVED":
        alert.acknowledged = True
        alert.status = "RESOLVED"

    db.commit()

    return {
        "status": "success",
        "alert_id": alert_id,
        "lifecycle_stage": alert.lifecycle_stage,
        "status_code": alert.status,
        "timestamps": timestamps,
        "message": f"Alert #{alert_id} successfully transitioned to {new_stage}.",
    }
