"""FastAPI application – REST endpoints + WebSocket for TriageFlow."""

import asyncio
import json
import os
import time
from contextlib import asynccontextmanager
from typing import List
from dotenv import load_dotenv

load_dotenv()

SCORING_INTERVAL = int(os.getenv("SCORING_INTERVAL", "5"))
CORS_ORIGIN = os.getenv("CORS_ORIGIN", "http://localhost:5173")
START_TIME = time.time()

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from models import HistoryEntry
from simulator import Simulator
from state import get_store

# ---------------------------------------------------------------------------
# WebSocket connection manager
# ---------------------------------------------------------------------------


class ConnectionManager:
    def __init__(self) -> None:
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, data: str) -> None:
        stale: List[WebSocket] = []
        for ws in self.active:
            try:
                await ws.send_text(data)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)


manager = ConnectionManager()


# ---------------------------------------------------------------------------
# Background loop – ticks every 5 seconds
# ---------------------------------------------------------------------------

async def _simulation_loop(sim: Simulator) -> None:
    while True:
        try:
            await asyncio.sleep(SCORING_INTERVAL)
            sim.tick()
            state = sim.store.get_state()
            payload = state.model_dump_json()
            await manager.broadcast(payload)
        except Exception as e:
            print(f"Error in simulation loop: {e}")


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    store = get_store()
    sim = Simulator(store)
    app.state.sim = sim
    # Run an initial scoring pass so first GET /state has scores
    store.run_scoring_pass()
    task = asyncio.create_task(_simulation_loop(sim))
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------

app = FastAPI(
    title="TriageFlow API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[CORS_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# REST endpoints
# ---------------------------------------------------------------------------

@app.get("/health")
def health_check():
    try:
        return {
            "status": "ok",
            "zones_active": len(get_store().zones),
            "scoring_loop": "running",
            "uptime_seconds": int(time.time() - START_TIME)
        }
    except Exception as e:
        print(f"Error in /health: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


@app.get("/state")
def get_state():
    """Full current state: zones, units, pending suggestions, recent incidents."""
    try:
        return get_store().get_state()
    except Exception as e:
        print(f"Error in /state: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


@app.get("/history/{zone_id}")
def get_history(zone_id: int):
    """30-minute pressure-score history for a single zone."""
    try:
        entries = get_store().get_history(zone_id)
        return [e.model_dump() for e in entries]
    except Exception as e:
        print(f"Error in /history: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


@app.post("/simulate/flood")
def simulate_flood():
    """Trigger the flood scenario (gradual spike over 3–4 min)."""
    try:
        sim: Simulator = app.state.sim
        sim.start_flood()
        return {"status": "flood_started", "message": "Flood scenario activated – Zone 12 will escalate over 3-4 minutes."}
    except Exception as e:
        print(f"Error in /simulate/flood: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


@app.post("/simulate/reset")
def simulate_reset():
    """Reset simulation to baseline."""
    try:
        sim: Simulator = app.state.sim
        sim.stop_flood()
        get_store().reset()
        return {"status": "reset", "message": "Simulation reset to baseline."}
    except Exception as e:
        print(f"Error in /simulate/reset: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


@app.post("/suggestions/{suggestion_id}/accept")
def accept_suggestion(suggestion_id: str):
    try:
        result = get_store().accept_suggestion(suggestion_id)
        if result is None:
            return JSONResponse(status_code=404, content={"error": "Suggestion not found or already handled"})
        return {"status": "accepted", "suggestion": result.model_dump()}
    except Exception as e:
        print(f"Error in accept_suggestion: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


@app.post("/suggestions/{suggestion_id}/dismiss")
def dismiss_suggestion(suggestion_id: str):
    try:
        result = get_store().dismiss_suggestion(suggestion_id)
        if result is None:
            return JSONResponse(status_code=404, content={"error": "Suggestion not found or already handled"})
        return {"status": "dismissed", "suggestion": result.model_dump()}
    except Exception as e:
        print(f"Error in dismiss_suggestion: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


@app.get("/audit")
def get_audit_log():
    """Audit log of accepted and dismissed suggestions."""
    try:
        return get_store().audit_log
    except Exception as e:
        print(f"Error in /audit: {e}")
        return JSONResponse(status_code=500, content={"error": "Internal Server Error"})


# ---------------------------------------------------------------------------
# WebSocket
# ---------------------------------------------------------------------------

@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    try:
        await manager.connect(ws)
        # Keep connection alive; client can send pings
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)
    except Exception as e:
        print(f"WebSocket error: {e}")
        manager.disconnect(ws)
