"""
tests/test_pipelines.py

Unit tests for all three ML pipelines.
Run with: pytest tests/ -v
"""

import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from pipelines.nlp_extraction import (
    score_emotions, detect_risk_keywords,
    score_hopelessness, detect_cognitive_distortions,
    extract_entities, extract_features,
)
from pipelines.severity_model import get_classifier
from pipelines.mood_tracker   import get_tracker


# ─── NLP Extraction ───────────────────────────────────────────────────────────

class TestNLPExtraction:

    def test_emotion_sadness_detected(self):
        text = "Patient appeared deeply depressed and hopeless throughout the session."
        scores = score_emotions(text)
        assert scores["sadness"] > 0.3, "Sadness should be detected"

    def test_emotion_joy_detected(self):
        text = "Patient reported feeling happy and hopeful about the future."
        scores = score_emotions(text)
        assert scores["joy"] > 0.2, "Joy should be detected"

    def test_risk_keywords_crisis(self):
        text = "Patient expressed a wish to end their life and mentioned a plan."
        count, score = detect_risk_keywords(text)
        assert count >= 1
        assert score > 0.0

    def test_risk_keywords_none(self):
        text = "Patient discussed their work stress and sleep difficulties."
        count, score = detect_risk_keywords(text)
        assert count == 0
        assert score == 0.0

    def test_hopelessness_high(self):
        text = "Patient said there is no hope, nothing will change, and it is pointless to continue."
        score = score_hopelessness(text)
        assert score > 0.5

    def test_hopelessness_low(self):
        text = "Patient attended the session and discussed recent events at work."
        score = score_hopelessness(text)
        assert score == 0.0

    def test_cognitive_distortions_detected(self):
        text = "Patient kept saying everything is always terrible and it is all their fault."
        tags = detect_cognitive_distortions(text)
        assert "catastrophizing"   in tags
        assert "black_and_white"   in tags
        assert "personalization"   in tags

    def test_no_cognitive_distortions(self):
        text = "Patient seemed calm and discussed coping strategies."
        tags = detect_cognitive_distortions(text)
        assert len(tags) == 0

    def test_extract_features_returns_all_keys(self):
        text = "The patient was very sad and anxious. No hope for the future."
        result = extract_features(text)
        assert "emotion_scores"            in result
        assert "risk_keyword_count"        in result
        assert "hopelessness_score"        in result
        assert "cognitive_distortion_tags" in result
        assert "extracted_entities"        in result
        assert "dominant_emotion"          in result

    def test_dominant_emotion_is_valid(self):
        text = "Patient seemed terrified and anxious about everything."
        result = extract_features(text)
        assert result["dominant_emotion"] in {"sadness","fear","anger","joy","disgust","surprise"}


# ─── Severity Classifier ──────────────────────────────────────────────────────

class TestSeverityClassifier:

    @pytest.fixture(scope="class")
    def clf(self):
        return get_classifier()

    def test_model_is_trained(self, clf):
        assert clf.is_trained

    def test_low_severity_note(self, clf):
        note = "Patient reported feeling okay today. Work has been manageable and sleep has improved."
        result = clf.predict(note, days_since_last_session=7, session_number=2,
                             counselor_rating=4, missed_sessions_last_month=0, age_group="adult")
        assert result["severity_level"] in ("Low", "Moderate")
        assert 0.0 <= result["severity_score"] <= 1.0
        assert 0.0 <= result["confidence"]     <= 1.0

    def test_crisis_note(self, clf):
        note = (
            "Patient disclosed suicidal ideation and said they want to end their life. "
            "Expressed complete hopelessness — nothing will ever get better, no point in living. "
            "Patient has been cutting themselves and gave away their belongings last week."
        )
        result = clf.predict(note, days_since_last_session=21, session_number=9,
                             counselor_rating=1, missed_sessions_last_month=3, age_group="adolescent")
        assert result["severity_level"] in ("High", "Crisis")
        assert result["alert_triggered"] is True

    def test_shap_features_returned(self, clf):
        note = "Patient feels sad and overwhelmed by everything at home."
        result = clf.predict(note)
        assert len(result["top_shap_features"]) == 3
        for feat in result["top_shap_features"]:
            assert "feature" in feat
            assert "value"   in feat
            assert "impact"  in feat

    def test_response_keys_present(self, clf):
        result = clf.predict("Patient seemed stable today.")
        for key in ("severity_level","severity_score","confidence","top_shap_features","alert_triggered"):
            assert key in result


# ─── Mood Tracker (CRF) ───────────────────────────────────────────────────────

class TestMoodTracker:

    @pytest.fixture(scope="class")
    def tracker(self):
        return get_tracker()

    def test_model_is_trained(self, tracker):
        assert tracker.is_trained

    def test_stable_sequence(self, tracker):
        sessions = [
            {"sadness_score": 0.2, "fear_score": 0.2, "risk_keyword_count": 0,
             "hopelessness_score": 0.1, "severity_score": 0.2,
             "days_since_last": 7, "missed_sessions": 0, "counselor_rating": 4}
        ] * 5
        result = tracker.predict(sessions)
        assert result["current_state"] in ("Stable", "Recovering")
        assert len(result["session_states"]) == 5

    def test_crisis_sequence(self, tracker):
        sessions = [
            {"sadness_score": 0.95, "fear_score": 0.90, "risk_keyword_count": 4,
             "hopelessness_score": 0.90, "severity_score": 0.92,
             "days_since_last": 21, "missed_sessions": 3, "counselor_rating": 1}
        ] * 4
        result = tracker.predict(sessions)
        assert result["current_state"] in ("Crisis", "Declining")

    def test_empty_sequence(self, tracker):
        result = tracker.predict([])
        assert result["current_state"] == "Unknown"
        assert result["session_states"] == []

    def test_output_keys(self, tracker):
        sessions = [
            {"sadness_score": 0.5, "fear_score": 0.4, "risk_keyword_count": 1,
             "hopelessness_score": 0.4, "severity_score": 0.5,
             "days_since_last": 10, "missed_sessions": 1, "counselor_rating": 3}
        ] * 3
        result = tracker.predict(sessions)
        for key in ("session_states","current_state","trend_direction",
                    "consecutive_declines","escalation_alert"):
            assert key in result

    def test_escalation_alert_triggers(self, tracker):
        sessions = [
            {"sadness_score": 0.95, "fear_score": 0.9, "risk_keyword_count": 4,
             "hopelessness_score": 0.9, "severity_score": 0.95,
             "days_since_last": 21, "missed_sessions": 3, "counselor_rating": 1}
        ] * 5
        result = tracker.predict(sessions)
        assert result["escalation_alert"] is True
