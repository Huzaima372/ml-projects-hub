"""ML Projects Hub — one FastAPI service for five small machine-learning projects."""
from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Literal

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("hub")
MODELS = Path(__file__).resolve().parents[1] / "models"
ORIGINS = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]

app = FastAPI(title="ML Projects Hub API", version="1.0.0",
              description="House prices, marks, student grades, diabetes and heart-disease models. Educational use only.")
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_origin_regex=os.getenv("ALLOWED_ORIGIN_REGEX") or None,
                   allow_credentials=False, allow_methods=["GET", "POST", "OPTIONS"], allow_headers=["*"])


class Store:
    info: dict = {}
    m: dict = {}
    error: str | None = None


S = Store()


@app.on_event("startup")
def startup() -> None:
    try:
        S.info = json.loads((MODELS / "model_info.json").read_text())
        for k in ("house", "marks", "diabetes", "heart"):
            S.m[k] = joblib.load(MODELS / f"{k}.joblib")
        log.info("Loaded models: %s", ", ".join(S.m))
    except FileNotFoundError:
        S.error = "Model files missing. Run `python -m app.train` in backend/."
    except Exception as exc:
        S.error = f"Could not load models: {exc}"
        log.exception("startup failed")


def ready() -> None:
    if not S.m:
        raise HTTPException(status_code=503, detail=S.error or "Models not loaded.")


@app.get("/")
def root():
    return {"name": "ML Projects Hub API", "docs": "/docs", "health": "/health"}


@app.get("/health")
@app.get("/api/health")
def health():
    return {"status": "ok", "model_loaded": bool(S.m), "models": list(S.m), "error": S.error}


@app.get("/api/info")
def info():
    ready()
    return S.info


# ---------------------------------------------------------------- house ---
class House(BaseModel):
    MedInc: float = Field(ge=0.4, le=15.1, description="median income in $10,000s")
    HouseAge: float = Field(ge=1, le=52)
    AveRooms: float = Field(ge=1, le=20)
    AveBedrms: float = Field(ge=0.5, le=6)
    Population: float = Field(ge=3, le=40000)
    AveOccup: float = Field(ge=0.7, le=15)
    Latitude: float = Field(ge=32.5, le=42)
    Longitude: float = Field(ge=-124.4, le=-114.3)


@app.post("/api/house/predict")
def house(h: House):
    ready()
    i = S.info["house"]
    v = float(S.m["house"].predict(pd.DataFrame([h.model_dump()])[i["features"]])[0])
    v = min(max(v, 0.15), i["cap"])
    return {"price": round(v * 100_000, -3), "low": round(max(v - i["interval"], 0.15) * 100_000, -3),
            "high": round(min(v + i["interval"], i["cap"]) * 100_000, -3), "at_cap": v >= i["cap"] - 0.05}


# ---------------------------------------------------------------- marks ---
class Hours(BaseModel):
    hours: float = Field(ge=0, le=12)


@app.post("/api/marks/predict")
def marks(q: Hours):
    ready()
    m = S.m["marks"]
    lin = float(m["linear"].predict(pd.DataFrame({"Hours": [q.hours]}))[0])
    return {"marks": round(float(m["curve"].predict([q.hours])[0]), 1), "straight_line": round(lin, 1),
            "outside_data": q.hours > 10}


# ------------------------------------------------------------- pakistan ---
class Components(BaseModel):
    Midterm_Score: float = Field(ge=0, le=100)
    Final_Score: float = Field(ge=0, le=100)
    Assignments_Avg: float = Field(ge=0, le=100)
    Quizzes_Avg: float = Field(ge=0, le=100)
    Participation_Score: float = Field(ge=0, le=100)
    Projects_Score: float = Field(ge=0, le=100)


@app.post("/api/pakistan/grade")
def grade(c: Components):
    ready()
    i = S.info["pakistan"]
    vals = c.model_dump()
    weights = [w / sum(i["weights"]) for w in i["weights"]]  # stored weights are rounded; renormalise
    total = sum(vals[k] * w for k, w in zip(i["components"], weights))
    letter = next(g for g, cut in i["grade_cutoffs"] if total >= cut)
    nxt = next(((g, cut) for g, cut in reversed(i["grade_cutoffs"]) if cut > total), None)
    need = None
    if nxt:  # how much the final exam would have to rise to reach the next grade (weight 1/6)
        w_final = weights[i["components"].index("Final_Score")]
        gap = nxt[1] - total
        need = {"grade": nxt[0], "final_needed": round(vals["Final_Score"] + gap / w_final, 1)}
    return {"total": round(total, 2), "grade": letter, "next": need}


# ------------------------------------------------------------- diabetes ---
class Diabetes(BaseModel):
    Pregnancies: int = Field(ge=0, le=20)
    Glucose: float = Field(ge=0, le=250)
    BloodPressure: float = Field(ge=0, le=140)
    SkinThickness: float = Field(ge=0, le=100)
    Insulin: float = Field(ge=0, le=900)
    BMI: float = Field(ge=0, le=70)
    DiabetesPedigreeFunction: float = Field(ge=0, le=2.5)
    Age: int = Field(ge=18, le=100)


def risk(p: float) -> str:
    return "low" if p < 0.3 else "moderate" if p < 0.6 else "high"


@app.post("/api/diabetes/predict")
def diabetes(d: Diabetes):
    ready()
    feats = S.info["diabetes"]["features"]
    p = float(S.m["diabetes"].predict_proba(pd.DataFrame([d.model_dump()])[feats])[0, 1])
    return {"probability": round(p, 4), "positive": p >= 0.5, "risk": risk(p)}


# ---------------------------------------------------------------- heart ---
class Heart(BaseModel):
    age: int = Field(ge=18, le=100)
    sex: Literal[0, 1]
    cp: Literal[0, 1, 2, 3]
    trestbps: int = Field(ge=80, le=220)
    chol: int = Field(ge=100, le=600)
    fbs: Literal[0, 1]
    restecg: Literal[0, 1, 2]
    thalach: int = Field(ge=60, le=220)
    exang: Literal[0, 1]
    oldpeak: float = Field(ge=0, le=7)
    slope: Literal[0, 1, 2]
    ca: Literal[0, 1, 2, 3, 4]
    thal: Literal[0, 1, 2, 3]


@app.post("/api/heart/predict")
def heart(h: Heart):
    ready()
    feats = S.info["heart"]["features"]
    p = float(S.m["heart"].predict_proba(pd.DataFrame([h.model_dump()])[feats])[0, 1])
    return {"probability": round(p, 4), "positive": p >= 0.5, "risk": risk(p)}
