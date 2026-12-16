from app.core.config import MODEL_VERSION, PRELIMINARY_GUIDANCE_DISCLAIMER
from app.schemas.triage import TriageAssessmentRequest, TriageAssessmentResponse

CRITICAL_KEYWORDS = (
    "chest pain",
    "chest tightness",
    "shortness of breath",
    "difficulty breathing",
    "can't breathe",
    "cannot breathe",
    "unconscious",
    "seizure",
    "stroke",
    "facial droop",
    "slurred speech",
    "severe bleeding",
    "heavy bleeding",
    "anaphylaxis",
    "suicidal",
)

HIGH_KEYWORDS = (
    "high fever",
    "persistent vomiting",
    "severe abdominal pain",
    "fracture",
    "broken bone",
    "palpitations",
    "fainting",
    "wheezing",
    "blood in urine",
    "blood in stool",
    "severe headache",
)

DEPARTMENT_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "Cardiology",
        ("chest pain", "chest tightness", "palpitations", "irregular heartbeat", "heart"),
    ),
    (
        "Pulmonology",
        ("shortness of breath", "difficulty breathing", "wheezing", "asthma", "chronic cough"),
    ),
    (
        "Neurology",
        ("stroke", "seizure", "facial droop", "slurred speech", "migraine", "numbness", "vertigo"),
    ),
    (
        "Orthopedics",
        ("fracture", "broken bone", "sprain", "joint pain", "back pain", "knee swelling"),
    ),
    (
        "Gastroenterology",
        ("abdominal pain", "vomiting", "diarrhea", "acid reflux", "stomach pain"),
    ),
    (
        "Dermatology",
        ("rash", "hives", "skin lesion", "itching", "eczema"),
    ),
    (
        "ENT",
        ("ear pain", "sore throat", "sinus", "hearing loss", "tonsil"),
    ),
)

URGENCY_RANK = {"LOW": 0, "MODERATE": 1, "HIGH": 2, "CRITICAL": 3}
RANK_TO_URGENCY = {v: k for k, v in URGENCY_RANK.items()}


def _detect_department(lower_text: str, urgency: str) -> tuple[str, float]:
    for department, keywords in DEPARTMENT_KEYWORDS:
        matches = sum(1 for kw in keywords if kw in lower_text)
        if matches > 0:
            confidence = min(0.95, 0.78 + 0.06 * matches)
            return department, round(confidence, 4)
    if urgency == "CRITICAL":
        return "Emergency Medicine", 0.90
    return "General Medicine", 0.74


def _estimate_wait_mins(urgency: str, queue_count: int, avg_mins: int) -> int:
    base_wait = queue_count * avg_mins
    if urgency == "CRITICAL":
        return 0
    if urgency == "HIGH":
        return 5 if queue_count <= 1 else max(5, round(base_wait * 0.4))
    if urgency == "MODERATE":
        return base_wait + max(5, avg_mins // 2)
    return base_wait + avg_mins


def _build_guidance(urgency: str, department: str) -> tuple[str, str | None]:
    if urgency == "CRITICAL":
        return (
            f"Urgent preliminary routing to {department}. Please proceed immediately to "
            "the nearest emergency department or alert hospital triage staff upon arrival.",
            "Potential emergency warning signs detected. Call emergency services (112 / 108) "
            "or go to the emergency room immediately.",
        )
    if urgency == "HIGH":
        return (
            f"Prioritized OPD evaluation recommended in {department}. Stay hydrated, avoid "
            "exertion, and inform reception if symptoms intensify while waiting.",
            "Seek immediate emergency attention if breathing worsens, dizziness increases, or "
            "new severe symptoms appear.",
        )
    if urgency == "MODERATE":
        return (
            f"Standard same-day clinical consultation recommended in {department}. Keep a "
            "note of symptom onset and temperature/vitals for the doctor.",
            None,
        )
    return (
        f"Routine OPD evaluation suggested in {department}. Monitor symptoms and book an "
        "appointment slot at your convenience.",
        None,
    )


def assess_symptoms(request: TriageAssessmentRequest) -> TriageAssessmentResponse:
    lower_text = request.symptoms.lower()

    if any(kw in lower_text for kw in CRITICAL_KEYWORDS):
        rank = URGENCY_RANK["CRITICAL"]
    elif any(kw in lower_text for kw in HIGH_KEYWORDS):
        rank = URGENCY_RANK["HIGH"]
    elif any(
        kw in lower_text
        for kw in ("fever", "cough", "pain", "migraine", "rash", "dizziness", "vomiting", "infection")
    ):
        rank = URGENCY_RANK["MODERATE"]
    else:
        rank = URGENCY_RANK["LOW"]

    if request.severity_self_rating is not None:
        if request.severity_self_rating == 5 and rank < URGENCY_RANK["HIGH"]:
            rank = URGENCY_RANK["HIGH"]
        elif request.severity_self_rating >= 4 and rank < URGENCY_RANK["MODERATE"]:
            rank = URGENCY_RANK["MODERATE"]

    if request.duration_days is not None and request.duration_days >= 7 and rank == URGENCY_RANK["LOW"]:
        rank = URGENCY_RANK["MODERATE"]

    if request.age_group in ("CHILD", "SENIOR") and rank == URGENCY_RANK["MODERATE"] and (
        request.severity_self_rating is not None and request.severity_self_rating >= 4
    ):
        rank = URGENCY_RANK["HIGH"]

    urgency = RANK_TO_URGENCY[rank]
    department, confidence = _detect_department(lower_text, urgency)
    wait_mins = _estimate_wait_mins(
        urgency, request.existing_queue_count, request.avg_consultation_mins
    )
    guidance_summary, red_flag_warning = _build_guidance(urgency, department)

    return TriageAssessmentResponse(
        predicted_urgency=urgency,
        recommended_department=department,
        estimated_wait_mins=wait_mins,
        confidence_score=confidence,
        guidance_summary=guidance_summary,
        red_flag_warning=red_flag_warning,
        model_version=MODEL_VERSION,
        is_medical_diagnosis=False,
        disclaimer=PRELIMINARY_GUIDANCE_DISCLAIMER,
    )
