from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from app.api.routes.triage import router as triage_router
from app.core.config import APP_NAME, APP_VERSION

app = FastAPI(
    title=APP_NAME,
    description="Preliminary AI triage and wait-time estimation service for MADEASI",
    version=APP_VERSION,
)

app.include_router(triage_router)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "status": 422,
            "error": "Unprocessable Entity",
            "message": "Invalid triage request payload",
            "path": str(request.url.path),
            "details": [
                {"field": ".".join(str(part) for part in err.get("loc", [])), "msg": err.get("msg")}
                for err in exc.errors()
            ],
        },
    )


@app.exception_handler(Exception)
async def unexpected_exception_handler(request: Request, _exc: Exception):
    return JSONResponse(
        status_code=500,
        content={
            "status": 500,
            "error": "Internal Server Error",
            "message": "An unexpected error occurred in AI triage service",
            "path": str(request.url.path),
        },
    )


@app.get("/", tags=["Root"])
def read_root():
    return {
        "service": APP_NAME,
        "version": APP_VERSION,
        "status": "ready",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok"}
