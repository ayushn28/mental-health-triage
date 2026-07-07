"""
main.py

FastAPI application for the Mental Health Triage ML Service.

Endpoints:
  GET  /health                    → service + model status
  POST /nlp/extract               → NLP feature extraction from a session note
  POST /severity/predict          → distress severity classification + SHAP
  POST /trajectory/predict        → CRF longitudinal mood trajectory
  POST /analyze/full              → combined single-note analysis (NLP + severity)

All models are initialised at startup via FastAPI lifespan hooks.
"""

import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from schemas import (
    NLPRequest, NLPResponse, EmotionScores,
    SeverityRequest, SeverityResponse, SHAPFeature,
    TrajectoryRequest, TrajectoryResponse, TrajectoryState,
    HealthResponse,
)
from pipelines.nlp_extraction import extract_features
from pipelines.severity_model import get_classifier
from pipelines.mood_tracker   import get_tracker

logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(name)s | %(message)s")
logger = logging.getLogger(__name__)


# ─── Lifespan: warm up models at startup ──────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Warming up ML models...")
    get_classifier()    # trains GradientBoosting + SHAP explainer
    get_tracker()       # trains CRF
    logger.info("All models ready.")
    yield
    logger.info("ML service shutting down.")


# ─── App ──────────────────────────────────────────────────────────────────────

app = FastAPI(
    title="Mental Health Triage ML Service",
    description=(
        "FastAPI service providing NLP feature extraction, distress severity "
        "classification (Gradient Boosting + SHAP), and longitudinal mood "
        "trajectory tracking (CRF) for NGO counselor session notes."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],        # tighten to your MERN frontend URL in production
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Routes ───────────────────────────────────────────────────────────────────

@app.get("/health", response_model=HealthResponse, tags=["System"])
def health():
    clf     = get_classifier()
    tracker = get_tracker()
    return HealthResponse(
        status="ok",
        version="1.0.0",
        models_loaded={
            "severity_classifier": clf.is_trained,
            "mood_tracker_crf":    tracker.is_trained,
        }
    )


@app.post("/nlp/extract", response_model=NLPResponse, tags=["NLP"])
def nlp_extract(req: NLPRequest):
    """
    Extracts structured clinical features from a raw session note.

    Returns emotion scores, risk keyword count, hopelessness score,
    cognitive distortion tags, and extracted entities.
    """
    try:
        features = extract_features(req.session_note)
    except Exception as e:
        logger.error("NLP extraction failed: %s", e)
        raise HTTPException(status_code=500, detail=f"NLP extraction error: {e}")

    em = features["emotion_scores"]
    return NLPResponse(
        emotion_scores=EmotionScores(
            sadness=em.get("sadness",  0.0),
            fear=em.get("fear",        0.0),
            anger=em.get("anger",      0.0),
            joy=em.get("joy",          0.0),
            disgust=em.get("disgust",  0.0),
            surprise=em.get("surprise",0.0),
        ),
        risk_keyword_count=features["risk_keyword_count"],
        hopelessness_score=features["hopelessness_score"],
        cognitive_distortion_tags=features["cognitive_distortion_tags"],
        extracted_entities=features["extracted_entities"],
        dominant_emotion=features["dominant_emotion"],
    )


@app.post("/severity/predict", response_model=SeverityResponse, tags=["Severity"])
def severity_predict(req: SeverityRequest):
    """
    Classifies the distress severity of a single session note.

    Returns: severity level (Low/Moderate/High/Crisis), severity score,
    confidence, top SHAP feature explanations, and alert flag.
    """
    try:
        clf    = get_classifier()
        result = clf.predict(
            session_note=req.session_note,
            days_since_last_session=req.days_since_last_session,
            session_number=req.session_number,
            counselor_rating=req.counselor_rating,
            missed_sessions_last_month=req.missed_sessions_last_month,
            age_group=req.age_group,
        )
    except Exception as e:
        logger.error("Severity prediction failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Severity prediction error: {e}")

    return SeverityResponse(
        severity_level=result["severity_level"],
        severity_score=result["severity_score"],
        confidence=result["confidence"],
        top_shap_features=[SHAPFeature(**f) for f in result["top_shap_features"]],
        alert_triggered=result["alert_triggered"],
    )


@app.post("/trajectory/predict", response_model=TrajectoryResponse, tags=["Trajectory"])
def trajectory_predict(req: TrajectoryRequest):
    """
    Labels each session in a patient's history with a mood state
    (Stable / Declining / Crisis / Recovering) using a CRF sequence model.

    Input: ordered list of session feature vectors (oldest → newest).
    Returns: per-session states, current state, trend direction, alert flag.
    """
    try:
        tracker = get_tracker()
        session_dicts = [s.model_dump() for s in req.session_history]
        result = tracker.predict(session_dicts)
    except Exception as e:
        logger.error("Trajectory prediction failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Trajectory prediction error: {e}")

    return TrajectoryResponse(
        patient_id=req.patient_id,
        session_states=[TrajectoryState(s) for s in result["session_states"]],
        current_state=TrajectoryState(result["current_state"]),
        trend_direction=result["trend_direction"],
        consecutive_declines=result["consecutive_declines"],
        escalation_alert=result["escalation_alert"],
    )


@app.post("/analyze/full", tags=["Combined"])
def analyze_full(req: SeverityRequest):
    """
    Convenience endpoint: runs NLP extraction + severity classification
    on a single session note in one call.

    Returns combined NLP features and severity prediction.
    """
    try:
        # NLP
        features = extract_features(req.session_note)
        em = features["emotion_scores"]

        # Severity
        clf    = get_classifier()
        sev    = clf.predict(
            session_note=req.session_note,
            days_since_last_session=req.days_since_last_session,
            session_number=req.session_number,
            counselor_rating=req.counselor_rating,
            missed_sessions_last_month=req.missed_sessions_last_month,
            age_group=req.age_group,
        )
    except Exception as e:
        logger.error("Full analysis failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Analysis error: {e}")

    return {
        "nlp": {
            "emotion_scores":            em,
            "risk_keyword_count":        features["risk_keyword_count"],
            "hopelessness_score":        features["hopelessness_score"],
            "cognitive_distortion_tags": features["cognitive_distortion_tags"],
            "extracted_entities":        features["extracted_entities"],
            "dominant_emotion":          features["dominant_emotion"],
        },
        "severity": sev,
    }
