from fastapi import FastAPI

app = FastAPI(
    title="MADEASI AI Service",
    description="AI microservice for MADEASI – Unified Digital Healthcare Platform",
    version="0.1.0",
)


@app.get("/", tags=["Root"])
def read_root():
    return {
        "service": "MADEASI AI Service",
        "status": "initialized",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok"}
