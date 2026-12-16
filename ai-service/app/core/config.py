import os

APP_NAME = os.getenv("APP_NAME", "MADEASI AI Service")
APP_ENV = os.getenv("APP_ENV", "development")
APP_VERSION = "0.2.0"
MODEL_VERSION = "madeasi-triage-rules-v1"
DEFAULT_AVG_CONSULT_MINS = int(os.getenv("DEFAULT_AVG_CONSULT_MINS", "10"))

PRELIMINARY_GUIDANCE_DISCLAIMER = (
    "Preliminary triage and department-routing guidance only — NOT a medical diagnosis "
    "and does not prescribe medication. Always consult a qualified clinician or seek "
    "immediate emergency care (112 / 108) if symptoms worsen."
)
