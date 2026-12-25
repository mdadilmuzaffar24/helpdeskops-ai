"""Top-level API router registration."""

from fastapi import APIRouter

from app.api.routes import agent, employee, health, info, knowledge, tickets

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(info.router, prefix="/api/v1")
api_router.include_router(knowledge.router, prefix="/api/v1")
api_router.include_router(agent.router, prefix="/api/v1")
api_router.include_router(employee.router, prefix="/api/v1")
api_router.include_router(tickets.router, prefix="/api/v1")
