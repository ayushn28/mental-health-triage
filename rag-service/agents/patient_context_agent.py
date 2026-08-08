"""
agents/patient_context_agent.py

Agent 1 — Patient Context Agent

Fetches a patient's full session history from the Node.js backend
and summarizes it into a concise clinical context string that is
passed to the Clinical Knowledge Agent as grounding context.
"""

import httpx
import logging
import os

logger = logging.getLogger(__name__)

NODE_BACKEND_URL = os.getenv("NODE_BACKEND_URL", "http://localhost:5000")


async def fetch_patient_context(patient_id: str, auth_token: str) -> dict:
    """
    Fetches patient info + all sessions from the Node backend.
    Returns a structured context dict.
    """
    headers = {"Authorization": f"Bearer {auth_token}"}

    async with httpx.AsyncClient(timeout=10.0) as client:
        # Fetch patient profile
        patient_resp = await client.get(
            f"{NODE_BACKEND_URL}/api/patients/{patient_id}",
            headers=headers
        )
        patient_resp.raise_for_status()
        patient = patient_resp.json().get("data", {})

        # Fetch all sessions
        sessions_resp = await client.get(
            f"{NODE_BACKEND_URL}/api/sessions/patient/{patient_id}",
            headers=headers
        )
        sessions_resp.raise_for_status()
        sessions = sessions_resp.json().get("data", [])

    return {"patient": patient, "sessions": sessions}


def summarize_patient_context(patient: dict, sessions: list) -> str:
    """
    Converts raw patient + sessions data into a concise clinical summary
    string for the LLM prompt.
    """
    if not patient:
        return "No patient data available."

    age_group       = patient.get("ageGroup", "unknown")
    diagnosis       = patient.get("diagnosisCategory", "not specified")
    severity        = patient.get("currentSeverity", "Unknown")
    trajectory      = patient.get("currentTrajectory", "Unknown")
    total_sessions  = patient.get("totalSessions", 0)
    missed          = patient.get("missedSessionsLastMonth", 0)

    summary_lines = [
        f"PATIENT PROFILE:",
        f"- Age group: {age_group}",
        f"- Diagnosis category: {diagnosis}",
        f"- Current severity (ML-assessed): {severity}",
        f"- Current mood trajectory (CRF model): {trajectory}",
        f"- Total sessions completed: {total_sessions}",
        f"- Missed sessions last month: {missed}",
        "",
        "SESSION HISTORY SUMMARY:",
    ]

    if not sessions:
        summary_lines.append("- No sessions recorded yet.")
    else:
        # Last 5 sessions for context (most recent first)
        recent = sorted(sessions, key=lambda s: s.get("sessionNumber", 0), reverse=True)[:5]
        for s in reversed(recent):
            sn        = s.get("sessionNumber", "?")
            traj      = s.get("trajectoryState", "Unknown")
            sev_res   = s.get("severityResult") or {}
            sev_lvl   = sev_res.get("severityLevel", "Unknown")
            nlp_res   = s.get("nlpResult") or {}
            distorts  = nlp_res.get("cognitiveDistortionTags", [])
            dominant  = nlp_res.get("dominantEmotion", "unknown")
            risk_kw   = nlp_res.get("riskKeywordCount", 0)

            line = (
                f"- Session {sn}: Severity={sev_lvl}, Trajectory={traj}, "
                f"DominantEmotion={dominant}, RiskKeywords={risk_kw}"
            )
            if distorts:
                line += f", Distortions=[{', '.join(distorts)}]"
            summary_lines.append(line)

        # Extract key themes from most recent session note
        if recent and recent[0].get("note"):
            note_preview = recent[0]["note"][:300]
            summary_lines.append(f"\nMost Recent Session Note (excerpt):")
            summary_lines.append(f'"{note_preview}..."')

    return "\n".join(summary_lines)


async def get_patient_context_string(patient_id: str, auth_token: str) -> str:
    """
    Main entry point for the Patient Context Agent.
    Returns a formatted clinical context string ready for the LLM prompt.
    """
    try:
        data    = await fetch_patient_context(patient_id, auth_token)
        context = summarize_patient_context(data["patient"], data["sessions"])
        return context
    except httpx.HTTPStatusError as e:
        logger.error("Failed to fetch patient context: %s", e)
        return f"Could not retrieve patient data (HTTP {e.response.status_code})."
    except Exception as e:
        logger.error("Patient context agent error: %s", e)
        return "Could not retrieve patient data — backend may be unavailable."