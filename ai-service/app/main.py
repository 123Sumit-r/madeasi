from fastapi import FastAPI

app = FastAPI(
    title="MediQueue AI Service",
    description="AI microservice for MediQueue Healthcare & Lifetime Digital Health ID Platform",
    version="0.1.0",
)


@app.get("/", tags=["Root"])
def read_root():
    return {
        "service": "MediQueue AI Service",
        "status": "initialized",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok"}
