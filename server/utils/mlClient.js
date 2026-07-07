/**
 * utils/mlClient.js
 *
 * Axios-based client for calling the FastAPI ML service.
 * All ML calls go through here — centralises error handling,
 * timeout config, and base URL management.
 */

const axios = require("axios");

const ML_BASE = process.env.ML_SERVICE_URL || "http://localhost:8000";

const mlAxios = axios.create({
  baseURL: ML_BASE,
  timeout: 15000,   // 15s — ML inference can take a moment
  headers: { "Content-Type": "application/json" },
});

/**
 * Calls POST /analyze/full — NLP extraction + severity classification
 * in a single round trip.
 */
const analyzeSession = async ({
  sessionNote,
  daysSinceLastSession = 7,
  sessionNumber        = 1,
  counselorRating      = 3,
  missedSessionsLastMonth = 0,
  ageGroup             = "adult",
}) => {
  const { data } = await mlAxios.post("/analyze/full", {
    session_note:                sessionNote,
    days_since_last_session:     daysSinceLastSession,
    session_number:              sessionNumber,
    counselor_rating:            counselorRating,
    missed_sessions_last_month:  missedSessionsLastMonth,
    age_group:                   ageGroup,
  });
  return data;   // { nlp: {...}, severity: {...} }
};

/**
 * Calls POST /trajectory/predict — CRF mood trajectory across all sessions.
 * session_history: array of SessionFeatureVector objects.
 */
const predictTrajectory = async (patientId, sessionHistory) => {
  const { data } = await mlAxios.post("/trajectory/predict", {
    patient_id:      patientId,
    session_history: sessionHistory,
  });
  return data;
};

/**
 * Calls GET /health — check ML service is up.
 */
const checkHealth = async () => {
  const { data } = await mlAxios.get("/health");
  return data;
};

module.exports = { analyzeSession, predictTrajectory, checkHealth };
