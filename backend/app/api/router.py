"""Top-level API router registration."""

from fastapi import APIRouter

from app.api.routes import health, info, knowledge

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(info.router, prefix="/api/v1")
api_router.include_router(knowledge.router, prefix="/api/v1")
