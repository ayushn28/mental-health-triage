/**
 * controllers/sessionController.js
 *
 * Core logic of the system:
 *   1. Counselor submits a session note
 *   2. We call ML service → NLP + severity
 *   3. We call ML service → trajectory across ALL patient sessions
 *   4. We update the Patient's currentSeverity + currentTrajectory
 *   5. We generate an Alert if needed
 *   6. We return the full analysis to the frontend
 */

const Session = require("../models/Session");
const Patient = require("../models/Patient");
const Alert   = require("../models/Alert");
const { analyzeSession, predictTrajectory } = require("../utils/mlClient");

// ── Helper: build CRF-compatible feature vector from a session doc ────────
const sessionToFeatureVector = (session) => ({
  sadness_score:       session.nlpResult?.emotionScores?.sadness  || 0,
  fear_score:          session.nlpResult?.emotionScores?.fear     || 0,
  risk_keyword_count:  session.nlpResult?.riskKeywordCount        || 0,
  hopelessness_score:  session.nlpResult?.hopelessnessScore       || 0,
  severity_score:      session.severityResult?.severityScore      || 0,
  days_since_last:     session.daysSinceLastSession               || 7,
  missed_sessions:     0,
  counselor_rating:    session.counselorRating                    || 3,
});

// ── Helper: generate human-readable alert message ─────────────────────────
const buildAlertMessage = (alertType, severityLevel, caseCode) => {
  const messages = {
    severity_escalation: `Patient ${caseCode} has been flagged as ${severityLevel} risk. Immediate review recommended.`,
    trajectory_decline:  `Patient ${caseCode} has shown 3 or more consecutive declining sessions. Counselor intervention required.`,
    missed_sessions:     `Patient ${caseCode} has missed 2 or more sessions this month. Follow-up action required.`,
    crisis_keywords:     `Crisis-level language detected in session note for patient ${caseCode}. Urgent review needed.`,
  };
  return messages[alertType] || `Alert raised for patient ${caseCode}.`;
};

// ── POST /api/sessions ─────────────────────────────────────────────────────
exports.createSession = async (req, res) => {
  try {
    const { patientId, note, counselorRating } = req.body;

    // 1. Verify patient exists and belongs to this counselor
    const patient = await Patient.findById(patientId);
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }
    if (
      req.counselor.role === "counselor" &&
      patient.assignedCounselor.toString() !== req.counselor._id.toString()
    ) {
      return res.status(403).json({ success: false, message: "Not authorised for this patient" });
    }

    // 2. Calculate days since last session
    const daysSinceLast = patient.lastSessionDate
      ? Math.floor((Date.now() - patient.lastSessionDate) / (1000 * 60 * 60 * 24))
      : 7;

    const sessionNumber = patient.totalSessions + 1;

    // 3. Create session doc (pending ML analysis)
    const session = await Session.create({
      patient:              patientId,
      counselor:            req.counselor._id,
      sessionNumber,
      note,
      counselorRating:      counselorRating || 3,
      daysSinceLastSession: daysSinceLast,
      mlStatus:             "pending",
    });

    // 4. Call ML service — NLP + severity analysis
    let mlAnalysis;
    try {
      mlAnalysis = await analyzeSession({
        sessionNote:            note,
        daysSinceLastSession:   daysSinceLast,
        sessionNumber,
        counselorRating:        counselorRating || 3,
        missedSessionsLastMonth: patient.missedSessionsLastMonth || 0,
        ageGroup:               patient.ageGroup,
      });
    } catch (mlErr) {
      // ML service down — save session without analysis, don't block the counselor
      session.mlStatus = "failed";
      await session.save();
      return res.status(207).json({
        success: true,
        warning: "Session saved but ML analysis failed. Retry later.",
        data: session,
      });
    }

    // 5. Store ML results in session
    const nlp = mlAnalysis.nlp;
    const sev = mlAnalysis.severity;

    session.nlpResult = {
      emotionScores: {
        sadness:  nlp.emotion_scores?.sadness  || 0,
        fear:     nlp.emotion_scores?.fear     || 0,
        anger:    nlp.emotion_scores?.anger    || 0,
        joy:      nlp.emotion_scores?.joy      || 0,
        disgust:  nlp.emotion_scores?.disgust  || 0,
        surprise: nlp.emotion_scores?.surprise || 0,
      },
      riskKeywordCount:        nlp.risk_keyword_count       || 0,
      hopelessnessScore:       nlp.hopelessness_score       || 0,
      cognitiveDistortionTags: nlp.cognitive_distortion_tags || [],
      extractedEntities:       nlp.extracted_entities        || [],
      dominantEmotion:         nlp.dominant_emotion          || "",
    };

    session.severityResult = {
      severityLevel:   sev.severity_level,
      severityScore:   sev.severity_score,
      confidence:      sev.confidence,
      topSHAPFeatures: (sev.top_shap_features || []).map((f) => ({
        feature: f.feature,
        value:   f.value,
        impact:  f.impact,
      })),
      alertTriggered: sev.alert_triggered,
    };

    session.mlStatus = "completed";

    // 6. Build trajectory across ALL completed sessions for this patient
    const allSessions = await Session.find({
      patient:  patientId,
      mlStatus: "completed",
    }).sort({ sessionNumber: 1 });

    // Include current session (not yet saved — add it manually)
    const historyVectors = [
      ...allSessions.map(sessionToFeatureVector),
      sessionToFeatureVector(session),
    ];

    let trajectoryResult;
    try {
      trajectoryResult = await predictTrajectory(patientId, historyVectors);
      // Label this session's state from the last position in trajectory
      session.trajectoryState =
        trajectoryResult.session_states[trajectoryResult.session_states.length - 1] || "Unknown";
    } catch {
      session.trajectoryState = "Unknown";
    }

    // 7. Save final session
    await session.save();

    // 8. Update patient's current severity and trajectory
    patient.currentSeverity   = sev.severity_level;
    patient.currentTrajectory = session.trajectoryState;
    patient.totalSessions     = sessionNumber;
    patient.lastSessionDate   = new Date();
    await patient.save();

    // 9. Alert logic ─────────────────────────────────────────────────────
    const alertsToCreate = [];

    // Alert: High or Crisis severity
    if (["High", "Crisis"].includes(sev.severity_level)) {
      alertsToCreate.push({
        alertType: sev.severity_level === "Crisis" ? "crisis_keywords" : "severity_escalation",
        severity:  sev.severity_level,
      });
      session.alertGenerated = true;
    }

    // Alert: 3+ consecutive declining sessions from CRF
    if (trajectoryResult?.consecutive_declines >= 3) {
      alertsToCreate.push({
        alertType:       "trajectory_decline",
        trajectoryState: session.trajectoryState,
      });
      session.alertGenerated = true;
    }

    // Alert: missed sessions
    if (patient.missedSessionsLastMonth >= 2) {
      alertsToCreate.push({ alertType: "missed_sessions" });
      session.alertGenerated = true;
    }

    if (alertsToCreate.length > 0) {
      await session.save();
      // Find a supervisor to assign alerts to
      const Counselor = require("../models/Counselor");
      const supervisor = await Counselor.findOne({ role: "supervisor", isActive: true });

      for (const a of alertsToCreate) {
        await Alert.create({
          patient:     patientId,
          session:     session._id,
          triggeredBy: req.counselor._id,
          assignedTo:  supervisor?._id,
          message:     buildAlertMessage(a.alertType, a.severity, patient.caseCode),
          ...a,
        });
      }
    }

    res.status(201).json({
      success: true,
      data: {
        session,
        trajectory: trajectoryResult || null,
        alertsGenerated: alertsToCreate.length,
      },
    });
  } catch (err) {
    console.error("createSession error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET /api/sessions/patient/:patientId ──────────────────────────────────
exports.getPatientSessions = async (req, res) => {
  try {
    const sessions = await Session.find({ patient: req.params.patientId })
      .populate("counselor", "name email")
      .sort({ sessionNumber: 1 });

    res.status(200).json({ success: true, count: sessions.length, data: sessions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET /api/sessions/:id ─────────────────────────────────────────────────
exports.getSession = async (req, res) => {
  try {
    const session = await Session.findById(req.params.id)
      .populate("patient", "caseCode ageGroup currentSeverity")
      .populate("counselor", "name email");

    if (!session) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }

    res.status(200).json({ success: true, data: session });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
