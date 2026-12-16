from fastapi import APIRouter
from app.core.config import MODEL_VERSION
from app.schemas.triage import TriageAssessmentRequest, TriageAssessmentResponse
from app.services.triage_engine import assess_symptoms

router = APIRouter(prefix="/api/v1/triage", tags=["AI Triage"])


@router.get("/health")
def triage_health():
    return {
        "status": "ok",
        "model_version": MODEL_VERSION,
    }


@router.post("/assess", response_model=TriageAssessmentResponse)
def assess_triage(payload: TriageAssessmentRequest) -> TriageAssessmentResponse:
    return assess_symptoms(payload)
