"""
pipelines/severity_model.py

Gradient Boosting classifier for per-session distress severity classification.

Output classes: Low | Moderate | High | Crisis

Feature vector built from:
  - NLP-extracted emotion/risk features (from nlp_extraction.py)
  - Session metadata (days since last, session number, counselor rating, etc.)

SHAP TreeExplainer provides feature-level explanations for every prediction.

On first import the model is trained on synthetic seed data so the API
starts up immediately. In production you would:
  1. Replace _generate_seed_data() with your real labelled dataset.
  2. Call train_model() once and persist the artefact:
       import joblib; joblib.dump(clf, "models/severity_clf.joblib")
  3. Load the artefact at startup instead of retraining.
"""

import logging
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.preprocessing import LabelEncoder
import shap

from pipelines.nlp_extraction import extract_features

logger = logging.getLogger(__name__)

# ─── Label map ────────────────────────────────────────────────────────────────
SEVERITY_LABELS = ["Low", "Moderate", "High", "Crisis"]
SEVERITY_THRESHOLDS = [0.0, 0.33, 0.60, 0.80]   # score → label boundaries

AGE_GROUP_MAP = {"child": 0, "adolescent": 1, "adult": 2, "elderly": 3}

# ─── Feature Engineering ──────────────────────────────────────────────────────

FEATURE_NAMES = [
    "sadness_score", "fear_score", "anger_score", "joy_score",
    "disgust_score", "surprise_score",
    "risk_keyword_count", "hopelessness_score",
    "n_cognitive_distortions",
    "days_since_last_session", "session_number",
    "counselor_rating", "missed_sessions_last_month",
    "age_group_encoded",
]

def build_feature_vector(
    session_note:               str,
    days_since_last_session:    int = 7,
    session_number:             int = 1,
    counselor_rating:           int = 3,
    missed_sessions_last_month: int = 0,
    age_group:                  str = "adult",
) -> np.ndarray:
    """
    Combines NLP features + session metadata into a single numeric vector.
    """
    nlp = extract_features(session_note)
    em  = nlp["emotion_scores"]

    vec = [
        em.get("sadness",  0.0),
        em.get("fear",     0.0),
        em.get("anger",    0.0),
        em.get("joy",      0.0),
        em.get("disgust",  0.0),
        em.get("surprise", 0.0),
        nlp["risk_keyword_count"],
        nlp["hopelessness_score"],
        len(nlp["cognitive_distortion_tags"]),
        days_since_last_session,
        session_number,
        counselor_rating,
        missed_sessions_last_month,
        AGE_GROUP_MAP.get(age_group, 2),
    ]
    return np.array(vec, dtype=float)


# ─── Seed Data Generator ──────────────────────────────────────────────────────

def _generate_seed_data() -> tuple[np.ndarray, np.ndarray]:
    """
    Generates synthetic but clinically plausible training examples.
    Replace with real labelled data for production use.
    Each row corresponds to FEATURE_NAMES order.
    """
    rng = np.random.default_rng(42)

    def _make(n, sadness, fear, risk_kw, hopeless, distortions,
              days, session, rating, missed, age, label):
        rows = []
        for _ in range(n):
            rows.append([
                sadness  + rng.uniform(-0.1, 0.1),
                fear     + rng.uniform(-0.1, 0.1),
                rng.uniform(0.0, 0.3),               # anger
                max(0, 0.8 - sadness + rng.uniform(-0.1, 0.1)),  # joy (inverse)
                rng.uniform(0.0, 0.2),               # disgust
                rng.uniform(0.0, 0.1),               # surprise
                max(0, risk_kw  + rng.integers(-1, 2)),
                max(0, min(1, hopeless + rng.uniform(-0.1, 0.1))),
                max(0, distortions + rng.integers(-1, 2)),
                max(1, days    + rng.integers(-3, 4)),
                max(1, session + rng.integers(-1, 2)),
                max(1, min(5, rating + rng.integers(-1, 2))),
                max(0, missed  + rng.integers(-1, 2)),
                age,
            ])
        return rows, [label] * n

    X, y = [], []
    for rows, labels in [
        _make(120, 0.2, 0.2, 0, 0.1, 0, 7, 3, 4, 0, 2, "Low"),
        _make(120, 0.5, 0.5, 1, 0.4, 2, 10, 5, 3, 1, 2, "Moderate"),
        _make(100, 0.75, 0.7, 2, 0.7, 4, 14, 7, 2, 2, 1, "High"),
        _make(80,  0.95, 0.9, 4, 0.9, 5, 21, 9, 1, 3, 1, "Crisis"),
    ]:
        X.extend(rows); y.extend(labels)

    return np.array(X, dtype=float), np.array(y)


# ─── Model Training ───────────────────────────────────────────────────────────

class SeverityClassifier:
    def __init__(self):
        self.clf     = GradientBoostingClassifier(
            n_estimators=200, max_depth=4, learning_rate=0.08,
            min_samples_split=8, random_state=42
        )
        self.le      = LabelEncoder()
        self.explainer: shap.TreeExplainer | None = None
        self.is_trained = False

    def train(self):
        X, y = _generate_seed_data()
        y_enc = self.le.fit_transform(y)
        self.clf.fit(X, y_enc)
        # Use PermutationExplainer — works for any multiclass sklearn model
        self.explainer = shap.PermutationExplainer(
            self.clf.predict_proba,
            X[:50],   # small background sample for speed
        )
        self.is_trained = True
        logger.info("SeverityClassifier trained on %d samples.", len(y))

    def predict(
        self,
        session_note:               str,
        days_since_last_session:    int = 7,
        session_number:             int = 1,
        counselor_rating:           int = 3,
        missed_sessions_last_month: int = 0,
        age_group:                  str = "adult",
    ) -> dict:
        if not self.is_trained:
            raise RuntimeError("Model not trained. Call train() first.")

        fv = build_feature_vector(
            session_note, days_since_last_session, session_number,
            counselor_rating, missed_sessions_last_month, age_group
        ).reshape(1, -1)

        proba     = self.clf.predict_proba(fv)[0]
        pred_idx  = int(np.argmax(proba))
        label     = self.le.inverse_transform([pred_idx])[0]
        confidence= float(proba[pred_idx])

        # Severity score: weighted average of class probabilities
        class_order = list(self.le.classes_)
        severity_score = sum(
            proba[i] * (SEVERITY_LABELS.index(cls) / (len(SEVERITY_LABELS) - 1))
            for i, cls in enumerate(class_order)
            if cls in SEVERITY_LABELS
        )

        # SHAP for top-3 feature explanations (PermutationExplainer returns list of arrays)
        shap_vals = self.explainer(fv).values
        # shap_vals shape: (1, n_features, n_classes) — average absolute across classes
        if shap_vals.ndim == 3:
            abs_shap = np.abs(shap_vals[0]).mean(axis=1)
        else:
            abs_shap = np.abs(shap_vals[0])

        top3_idx = abs_shap.argsort()[::-1][:3]
        top_features = [
            {
                "feature": FEATURE_NAMES[i],
                "value":   round(float(fv[0][i]), 4),
                "impact":  round(float(abs_shap[i]), 4),
            }
            for i in top3_idx
        ]

        alert = label in ("High", "Crisis")

        return {
            "severity_level":    label,
            "severity_score":    round(severity_score, 4),
            "confidence":        round(confidence, 4),
            "top_shap_features": top_features,
            "alert_triggered":   alert,
        }


# ─── Singleton ────────────────────────────────────────────────────────────────
_classifier = SeverityClassifier()

def get_classifier() -> SeverityClassifier:
    if not _classifier.is_trained:
        _classifier.train()
    return _classifier
