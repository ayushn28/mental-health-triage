"""
pipelines/mood_tracker.py

CRF (Conditional Random Field) longitudinal mood trajectory tracker.

Treats a patient's ordered session history as a sequence and labels each
session with a mood state: Stable | Declining | Crisis | Recovering

Why CRF over a simple trend line:
  - Session 7 being "high sadness" means something different if sessions 4-6
    were Recovering vs if they were already Declining.
  - CRF captures these transition dependencies explicitly.

The model is trained on synthetic sequence data at startup.
In production: fit on real labelled session sequences and persist with joblib.
"""

import logging
import numpy as np
import sklearn_crfsuite
from sklearn_crfsuite import metrics

logger = logging.getLogger(__name__)

# ─── State space ──────────────────────────────────────────────────────────────
STATES = ["Stable", "Declining", "Crisis", "Recovering"]

# ─── Feature extraction for CRF ───────────────────────────────────────────────

def _session_to_crf_features(session_vec: dict, position: int, seq_len: int) -> dict:
    """
    Converts one session's numeric feature dict into a CRF feature dict.
    CRF features are string-keyed (sklearn_crfsuite convention).
    """
    sadness   = session_vec.get("sadness_score", 0.0)
    fear      = session_vec.get("fear_score",    0.0)
    risk      = session_vec.get("risk_keyword_count", 0)
    hopeless  = session_vec.get("hopelessness_score", 0.0)
    severity  = session_vec.get("severity_score", 0.0)
    days      = session_vec.get("days_since_last", 7)
    missed    = session_vec.get("missed_sessions", 0)
    rating    = session_vec.get("counselor_rating", 3)

    # Discretise continuous values for CRF (CRF prefers symbolic features)
    def bucket(val, lo, hi):
        if val <= lo: return "low"
        if val >= hi: return "high"
        return "mid"

    feats = {
        "sadness":   bucket(sadness,   0.3, 0.7),
        "fear":      bucket(fear,      0.3, 0.7),
        "risk_kw":   "none" if risk == 0 else ("low" if risk <= 2 else "high"),
        "hopeless":  bucket(hopeless,  0.3, 0.7),
        "severity":  bucket(severity,  0.35, 0.65),
        "days_gap":  "short" if days <= 7 else ("medium" if days <= 14 else "long"),
        "missed":    "none" if missed == 0 else ("one" if missed == 1 else "many"),
        "rating":    "low" if rating <= 2 else ("high" if rating >= 4 else "mid"),
        "position":  "first" if position == 0 else ("last" if position == seq_len - 1 else "middle"),
        "BOS":       position == 0,    # beginning of sequence
        "EOS":       position == seq_len - 1,
    }
    return feats


def sessions_to_crf_sequence(session_list: list[dict]) -> list[dict]:
    """Converts a list of session feature dicts to a CRF feature sequence."""
    return [
        _session_to_crf_features(s, i, len(session_list))
        for i, s in enumerate(session_list)
    ]


# ─── Synthetic Training Data ──────────────────────────────────────────────────

def _generate_training_sequences() -> tuple[list, list]:
    """
    Generates synthetic but plausible labelled session sequences.
    Patterns covered:
      - Stable throughout
      - Declining → Crisis
      - Declining → Crisis → Recovering
      - Recovering throughout
      - Fluctuating (Stable → Declining → Stable)
    """
    rng = np.random.default_rng(99)

    def jitter(val, lo=0.0, hi=1.0, noise=0.08):
        return float(np.clip(val + rng.uniform(-noise, noise), lo, hi))

    def make_session(sadness, fear, risk, hopeless, severity, days=7, missed=0, rating=3):
        return {
            "sadness_score": jitter(sadness),
            "fear_score":    jitter(fear),
            "risk_keyword_count": max(0, int(risk + rng.integers(-1, 2))),
            "hopelessness_score": jitter(hopeless),
            "severity_score":     jitter(severity),
            "days_since_last":    max(1, int(days + rng.integers(-2, 3))),
            "missed_sessions":    max(0, int(missed + rng.integers(0, 2))),
            "counselor_rating":   int(np.clip(rating + rng.integers(-1, 2), 1, 5)),
        }

    X, y = [], []

    # Pattern 1: Stable throughout (30 sequences)
    for _ in range(30):
        seq = [make_session(0.25, 0.20, 0, 0.10, 0.20, rating=4) for _ in range(rng.integers(4, 9))]
        lbl = ["Stable"] * len(seq)
        X.append(seq); y.append(lbl)

    # Pattern 2: Declining → Crisis (25 sequences)
    for _ in range(25):
        n = int(rng.integers(5, 10))
        seq, lbl = [], []
        for i in range(n):
            prog = i / (n - 1)
            seq.append(make_session(0.2 + 0.75*prog, 0.2 + 0.7*prog,
                                    int(3*prog), 0.1 + 0.8*prog, 0.2 + 0.75*prog,
                                    days=7+int(7*prog), missed=int(2*prog), rating=4-int(2*prog)))
            lbl.append("Stable" if prog < 0.35 else ("Declining" if prog < 0.75 else "Crisis"))
        X.append(seq); y.append(lbl)

    # Pattern 3: Crisis → Recovering (25 sequences)
    for _ in range(25):
        n = int(rng.integers(6, 10))
        seq, lbl = [], []
        for i in range(n):
            prog = i / (n - 1)
            # Starts at Crisis, improves
            seq.append(make_session(0.95 - 0.7*prog, 0.9 - 0.65*prog,
                                    max(0, 3 - int(3*prog)), 0.9 - 0.7*prog, 0.9 - 0.7*prog,
                                    rating=1+int(3*prog)))
            lbl.append("Crisis" if prog < 0.25 else ("Declining" if prog < 0.45 else "Recovering"))
        X.append(seq); y.append(lbl)

    # Pattern 4: Declining → Crisis → Recovering (full arc, 25 sequences)
    for _ in range(25):
        n = 9
        seq = [
            make_session(0.25, 0.20, 0, 0.10, 0.20, rating=4),
            make_session(0.35, 0.30, 0, 0.20, 0.30, rating=4),
            make_session(0.50, 0.50, 1, 0.45, 0.50, rating=3),
            make_session(0.65, 0.65, 2, 0.60, 0.65, rating=2),
            make_session(0.90, 0.85, 4, 0.85, 0.90, rating=1, missed=1),
            make_session(0.85, 0.80, 3, 0.80, 0.85, rating=1, missed=1),
            make_session(0.65, 0.60, 1, 0.55, 0.60, rating=2),
            make_session(0.40, 0.35, 0, 0.25, 0.35, rating=3),
            make_session(0.20, 0.20, 0, 0.10, 0.20, rating=4),
        ]
        lbl = ["Stable","Stable","Declining","Declining","Crisis","Crisis","Declining","Recovering","Recovering"]
        X.append(seq); y.append(lbl)

    # Convert sessions to CRF feature format
    X_crf = [sessions_to_crf_sequence(seq) for seq in X]
    return X_crf, y


# ─── CRF Model ────────────────────────────────────────────────────────────────

class MoodTracker:
    def __init__(self):
        self.crf = sklearn_crfsuite.CRF(
            algorithm="lbfgs",
            c1=0.1, c2=0.1,
            max_iterations=150,
            all_possible_transitions=True,
        )
        self.is_trained = False

    def train(self):
        X, y = _generate_training_sequences()
        self.crf.fit(X, y)
        self.is_trained = True
        logger.info("MoodTracker CRF trained on %d sequences.", len(y))

    def predict(self, session_history: list[dict]) -> dict:
        """
        Args:
            session_history: list of session feature dicts, ordered oldest → newest.
                             Each dict must have the keys used in _session_to_crf_features.
        Returns:
            Dict with per-session state labels, current state, trend, and alert flag.
        """
        if not self.is_trained:
            raise RuntimeError("MoodTracker not trained. Call train() first.")

        if not session_history:
            return {
                "session_states":       [],
                "current_state":        "Unknown",
                "trend_direction":      "unknown",
                "consecutive_declines": 0,
                "escalation_alert":     False,
            }

        crf_seq   = sessions_to_crf_sequence(session_history)
        states    = self.crf.predict([crf_seq])[0]

        current   = states[-1]

        # Count consecutive declines/crisis from the end
        decline_states = {"Declining", "Crisis"}
        consecutive = 0
        for s in reversed(states):
            if s in decline_states:
                consecutive += 1
            else:
                break

        # Trend: compare last 2 sessions (if available)
        if len(states) >= 2:
            prev, curr = states[-2], states[-1]
            state_rank = {"Stable": 0, "Recovering": 1, "Declining": 2, "Crisis": 3}
            diff = state_rank.get(curr, 0) - state_rank.get(prev, 0)
            trend = "worsening" if diff > 0 else ("improving" if diff < 0 else "stable")
        else:
            trend = "stable"

        alert = consecutive >= 3 or current == "Crisis"

        return {
            "session_states":       states,
            "current_state":        current,
            "trend_direction":      trend,
            "consecutive_declines": consecutive,
            "escalation_alert":     alert,
        }


# ─── Singleton ────────────────────────────────────────────────────────────────
_tracker = MoodTracker()

def get_tracker() -> MoodTracker:
    if not _tracker.is_trained:
        _tracker.train()
    return _tracker
