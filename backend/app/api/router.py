"""Top-level API router registration."""

from fastapi import APIRouter

from app.api.routes import agent, employee, evaluations, health, info, knowledge, tickets, voice

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(info.router, prefix="/api/v1")
api_router.include_router(knowledge.router, prefix="/api/v1")
api_router.include_router(agent.router, prefix="/api/v1")
api_router.include_router(voice.router, prefix="/api/v1")
api_router.include_router(employee.router, prefix="/api/v1")
api_router.include_router(tickets.router, prefix="/api/v1")
api_router.include_router(evaluations.router, prefix="/api/v1")
