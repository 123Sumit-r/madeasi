from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


class TriageAssessmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    symptoms: str = Field(
        ...,
        min_length=3,
        max_length=2000,
        description="Anonymized symptom description without patient PII.",
    )
    age_group: Optional[Literal["CHILD", "ADULT", "SENIOR"]] = None
    duration_days: Optional[int] = Field(default=None, ge=0, le=365)
    severity_self_rating: Optional[int] = Field(default=None, ge=1, le=5)
    existing_queue_count: int = Field(default=0, ge=0, le=500)
    avg_consultation_mins: int = Field(default=10, ge=3, le=60)

    @field_validator("symptoms")
    @classmethod
    def validate_symptoms(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 3:
            raise ValueError("Symptoms description must contain at least 3 non-space characters.")
        letter_count = sum(1 for ch in cleaned if ch.isalpha())
        if letter_count < 2:
            raise ValueError("Symptoms description must include readable words.")
        return cleaned


class TriageAssessmentResponse(BaseModel):
    predicted_urgency: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]
    recommended_department: str
    estimated_wait_mins: int = Field(..., ge=0)
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    guidance_summary: str
    red_flag_warning: Optional[str] = None
    model_version: str
    is_medical_diagnosis: bool = False
    disclaimer: str
