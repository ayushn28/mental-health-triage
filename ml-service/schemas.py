"""
schemas.py
Pydantic models for all FastAPI request/response contracts.
"""

from pydantic import BaseModel, Field
from typing import Optional
from enum import Enum


# ─── Enums ────────────────────────────────────────────────────────────────────

class SeverityLevel(str, Enum):
    LOW      = "Low"
    MODERATE = "Moderate"
    HIGH     = "High"
    CRISIS   = "Crisis"

class TrajectoryState(str, Enum):
    STABLE     = "Stable"
    DECLINING  = "Declining"
    CRISIS     = "Crisis"
    RECOVERING = "Recovering"
    UNKNOWN    = "Unknown"


# ─── NLP Extraction ───────────────────────────────────────────────────────────

class NLPRequest(BaseModel):
    session_note: str = Field(..., min_length=10, description="Raw free-text session note from counselor")

class EmotionScores(BaseModel):
    sadness:  float = 0.0
    fear:     float = 0.0
    anger:    float = 0.0
    joy:      float = 0.0
    disgust:  float = 0.0
    surprise: float = 0.0

class NLPResponse(BaseModel):
    emotion_scores:            EmotionScores
    risk_keyword_count:        int
    hopelessness_score:        float
    cognitive_distortion_tags: list[str]
    extracted_entities:        list[str]
    dominant_emotion:          str


# ─── Severity Classification ───────────────────────────────────────────────────

class SeverityRequest(BaseModel):
    session_note:               str
    days_since_last_session:    int   = Field(default=7,  ge=0)
    session_number:             int   = Field(default=1,  ge=1)
    counselor_rating:           int   = Field(default=3,  ge=1, le=5)
    missed_sessions_last_month: int   = Field(default=0,  ge=0)
    age_group:                  str   = Field(default="adult",
                                              description="child | adolescent | adult | elderly")

class SHAPFeature(BaseModel):
    feature: str
    value:   float
    impact:  float   # SHAP value

class SeverityResponse(BaseModel):
    severity_level:  SeverityLevel
    severity_score:  float              # 0.0 – 1.0
    confidence:      float
    top_shap_features: list[SHAPFeature]
    alert_triggered: bool


# ─── Mood Trajectory (CRF) ────────────────────────────────────────────────────

class SessionFeatureVector(BaseModel):
    """One session's extracted feature snapshot — fed into the CRF sequence."""
    sadness_score:       float = 0.0
    fear_score:          float = 0.0
    risk_keyword_count:  int   = 0
    hopelessness_score:  float = 0.0
    severity_score:      float = 0.0
    days_since_last:     int   = 7
    missed_sessions:     int   = 0
    counselor_rating:    int   = 3

class TrajectoryRequest(BaseModel):
    patient_id:       str
    session_history:  list[SessionFeatureVector] = Field(
        ..., min_length=1,
        description="Ordered list of all sessions oldest→newest"
    )

class TrajectoryResponse(BaseModel):
    patient_id:           str
    session_states:       list[TrajectoryState]   # one label per session
    current_state:        TrajectoryState
    trend_direction:      str                      # "improving" | "worsening" | "stable"
    consecutive_declines: int
    escalation_alert:     bool


# ─── Health check ─────────────────────────────────────────────────────────────

class HealthResponse(BaseModel):
    status:  str
    version: str
    models_loaded: dict[str, bool]
