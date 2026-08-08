"""
tests/test_rag.py
Basic tests for RAG service components (no Groq API call needed).
"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from agents.patient_context_agent import summarize_patient_context


def test_summarize_empty_patient():
    result = summarize_patient_context({}, [])
    assert "No patient data" in result


def test_summarize_patient_basic():
    patient = {
        "ageGroup": "adolescent",
        "diagnosisCategory": "Anxiety",
        "currentSeverity": "High",
        "currentTrajectory": "Declining",
        "totalSessions": 5,
        "missedSessionsLastMonth": 1,
    }
    sessions = [
        {
            "sessionNumber": 1,
            "trajectoryState": "Stable",
            "severityResult": {"severityLevel": "Low"},
            "nlpResult": {
                "dominantEmotion": "fear",
                "riskKeywordCount": 0,
                "cognitiveDistortionTags": [],
            },
            "note": "Patient seemed calm today.",
        },
        {
            "sessionNumber": 2,
            "trajectoryState": "Declining",
            "severityResult": {"severityLevel": "High"},
            "nlpResult": {
                "dominantEmotion": "sadness",
                "riskKeywordCount": 2,
                "cognitiveDistortionTags": ["catastrophizing"],
            },
            "note": "Patient expressed hopelessness and distress.",
        },
    ]
    result = summarize_patient_context(patient, sessions)
    assert "adolescent"    in result
    assert "Anxiety"       in result
    assert "High"          in result
    assert "Declining"     in result
    assert "Session 1"     in result
    assert "Session 2"     in result
    assert "catastrophizing" in result


def test_summarize_no_sessions():
    patient = {
        "ageGroup": "adult",
        "diagnosisCategory": "Depression",
        "currentSeverity": "Moderate",
        "currentTrajectory": "Stable",
        "totalSessions": 0,
        "missedSessionsLastMonth": 0,
    }
    result = summarize_patient_context(patient, [])
    assert "No sessions recorded" in result