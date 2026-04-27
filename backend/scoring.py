"""Pressure-scoring engine backed by a trained Random Forest model."""

import os
import pickle
from typing import Any, Dict, List
from dotenv import load_dotenv

load_dotenv()

import numpy as np
import pandas as pd

FEATURE_NAMES = [
    "er_wait_delta",
    "ambulance_count",
    "volunteer_availability",
    "incident_density_adjacent",
    "crowd_density",
    "time_of_day",
]

# Human-readable explanations keyed by feature name and direction.
_EXPLANATIONS: Dict[str, Dict[str, str]] = {
    "er_wait_delta":             {"high": "ER wait rising",        "low": "ER wait stable"},
    "ambulance_count":           {"high": "Units adequate",        "low": "Units depleted"},
    "volunteer_availability":    {"high": "Volunteers available",  "low": "Volunteers scarce"},
    "incident_density_adjacent": {"high": "Adjacent incidents high", "low": "Adjacent area calm"},
    "crowd_density":             {"high": "Crowd density high",    "low": "Crowd density low"},
    "time_of_day":               {"high": "Peak hours",            "low": "Off-peak hours"},
}

# Thresholds used to decide if a feature value is "high" (concerning).
_HIGH_THRESHOLDS: Dict[str, float] = {
    "er_wait_delta": 10.0,
    "ambulance_count": 2.0,        # <= this → "low" (inverted)
    "volunteer_availability": 0.3,  # <= this → "low" (inverted)
    "incident_density_adjacent": 5.0,
    "crowd_density": 0.5,
    "time_of_day": 17.0,
}


class ScoringEngine:
    """Loads the persisted RF model and exposes ``score_zones``."""

    def __init__(self) -> None:
        self.model = None
        model_path = os.getenv("MODEL_PATH", os.path.join(os.path.dirname(__file__), "data", "model.pkl"))
        try:
            with open(model_path, "rb") as f:
                self.model = pickle.load(f)
        except Exception as e:
            print(f"Warning: Failed to load ML model ({e}). Using fallback scoring.")

    # ------------------------------------------------------------------
    def score_zones(self, zones_state: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Return pressure score, status, and top-3 explanations per zone."""
        results: List[Dict[str, Any]] = []

        for zone in zones_state:
            sig = zone["signals"]
            feat_vals = [sig[fn] for fn in FEATURE_NAMES]
            X = np.array([feat_vals])

            use_fallback = False
            if self.model is None:
                use_fallback = True
            else:
                try:
                    proba = self.model.predict_proba(X)[0]
                    # Weighted combination: medium=50, high=100
                    pressure = float(proba[1] * 50 + proba[2] * 100)
                except Exception as e:
                    print(f"Prediction error for zone {zone['id']}: {e}")
                    use_fallback = True
                    
            if use_fallback:
                pressure = (sig["er_wait_delta"] * 0.4) + ((5 - sig["ambulance_count"]) * 10) + ((1 - sig["volunteer_availability"]) * 20)

            # --- per-zone feature contribution ---------------------------
            if not use_fallback:
                importances = self.model.feature_importances_
            else:
                importances = [1/6] * 6  # fallback uniform importances
            weighted: list[tuple[str, float]] = []
            for i, name in enumerate(FEATURE_NAMES):
                val = feat_vals[i]
                if name == "er_wait_delta":
                    extremeness = val / 50
                elif name == "ambulance_count":
                    extremeness = (5 - val) / 5
                elif name == "volunteer_availability":
                    extremeness = 1 - val
                elif name == "incident_density_adjacent":
                    extremeness = val / 15
                elif name == "crowd_density":
                    extremeness = val
                elif name == "time_of_day":
                    extremeness = 1.0 if (17 <= val <= 23 or 0 <= val <= 2) else 0.3
                else:
                    extremeness = 0.5
                weighted.append((name, importances[i] * max(extremeness, 0)))

            weighted.sort(key=lambda t: t[1], reverse=True)

            explanations: List[str] = []
            for name, _ in weighted[:3]:
                val = feat_vals[FEATURE_NAMES.index(name)]
                # For ambulance_count & volunteer_availability, low value = concerning
                if name in ("ambulance_count", "volunteer_availability"):
                    direction = "low" if val <= _HIGH_THRESHOLDS[name] else "high"
                else:
                    direction = "high" if val >= _HIGH_THRESHOLDS[name] else "low"
                explanations.append(_EXPLANATIONS[name][direction])

            # Status buckets
            alert_threshold = float(os.getenv("ALERT_THRESHOLD", "70"))
            if pressure >= alert_threshold:
                status = "red"
            elif pressure >= 40:
                status = "amber"
            else:
                status = "green"

            results.append({
                "zone_id": zone["id"],
                "pressure_score": round(pressure, 1),
                "status": status,
                "explanation": explanations,
            })

        return results


# ---------------------------------------------------------------------------
# Module-level convenience
# ---------------------------------------------------------------------------

_engine: ScoringEngine | None = None


def get_engine() -> ScoringEngine:
    global _engine
    if _engine is None:
        _engine = ScoringEngine()
    return _engine


def score_zones(zones_state: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Score all zones and return list of dicts with pressure_score, status, explanation."""
    return get_engine().score_zones(zones_state)
