/**
 * controllers/supervisorController.js
 * Supervisor-only endpoints.
 */

const Patient   = require("../models/Patient");
const Session   = require("../models/Session");
const Alert     = require("../models/Alert");
const Counselor = require("../models/Counselor");

// ── GET /api/supervisor/overview ──────────────────────────────────────────
// Org-wide stats + patients grouped by counselor
exports.getOverview = async (req, res) => {
  try {
    const counselors = await Counselor.find({ role: "counselor", isActive: true })
      .select("name email organization");

    const overview = await Promise.all(counselors.map(async (c) => {
      const patients = await Patient.find({ assignedCounselor: c._id });
      const severityCounts = { Low:0, Moderate:0, High:0, Crisis:0, Unknown:0 };
      patients.forEach(p => { severityCounts[p.currentSeverity] = (severityCounts[p.currentSeverity]||0) + 1; });
      const totalSessions = patients.reduce((sum, p) => sum + (p.totalSessions||0), 0);
      return {
        counselor: { _id: c._id, name: c.name, email: c.email },
        patientCount: patients.length,
        totalSessions,
        severityCounts,
        patients,
      };
    }));

    // Org-wide stats
    const allPatients = await Patient.find({});
    const allAlerts   = await Alert.find({ isResolved: false });
    const stats = {
      totalCounselors: counselors.length,
      totalPatients:   allPatients.length,
      crisis:          allPatients.filter(p => p.currentSeverity === "Crisis").length,
      high:            allPatients.filter(p => p.currentSeverity === "High").length,
      activeAlerts:    allAlerts.length,
    };

    res.status(200).json({ success: true, data: { stats, counselors: overview } });
  } catch(err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── PUT /api/supervisor/patients/:id/reassign ─────────────────────────────
exports.reassignPatient = async (req, res) => {
  try {
    const { newCounselorId } = req.body;
    if (!newCounselorId) return res.status(400).json({ success: false, message: "newCounselorId required" });

    const counselor = await Counselor.findById(newCounselorId);
    if (!counselor) return res.status(404).json({ success: false, message: "Counselor not found" });

    const patient = await Patient.findByIdAndUpdate(
      req.params.id,
      { assignedCounselor: newCounselorId },
      { new: true }
    ).populate("assignedCounselor", "name email");

    if (!patient) return res.status(404).json({ success: false, message: "Patient not found" });

    res.status(200).json({ success: true, data: patient });
  } catch(err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── PUT /api/supervisor/patients/:id/severity ─────────────────────────────
// Manual severity override
exports.overrideSeverity = async (req, res) => {
  try {
    const { severity, reason } = req.body;
    const valid = ["Low","Moderate","High","Crisis"];
    if (!valid.includes(severity)) return res.status(400).json({ success: false, message: "Invalid severity" });

    const patient = await Patient.findByIdAndUpdate(
      req.params.id,
      { currentSeverity: severity },
      { new: true }
    );
    if (!patient) return res.status(404).json({ success: false, message: "Patient not found" });

    // Log override as an alert note
    await Alert.create({
      patient:     req.params.id,
      session:     (await Session.findOne({ patient: req.params.id }).sort({ sessionNumber: -1 }))?._id,
      triggeredBy: req.counselor._id,
      assignedTo:  req.counselor._id,
      alertType:   "severity_escalation",
      severity,
      message:     `Supervisor manual override: Severity set to ${severity}. Reason: ${reason || "Not specified"}`,
    });

    res.status(200).json({ success: true, data: patient });
  } catch(err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── PUT /api/supervisor/patients/:id/toggle-active ────────────────────────
exports.togglePatientActive = async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id);
    if (!patient) return res.status(404).json({ success: false, message: "Patient not found" });
    patient.isActive = !patient.isActive;
    await patient.save();
    res.status(200).json({ success: true, data: patient });
  } catch(err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── POST /api/supervisor/sessions/:id/note ────────────────────────────────
// Add supervisor annotation to a session
exports.addSessionNote = async (req, res) => {
  try {
    const { note } = req.body;
    if (!note) return res.status(400).json({ success: false, message: "Note is required" });

    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ success: false, message: "Session not found" });

    // Append supervisor note to session note
    session.note = session.note + `\n\n[SUPERVISOR NOTE by ${req.counselor.name}]: ${note}`;
    await session.save();

    res.status(200).json({ success: true, data: session });
  } catch(err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET /api/supervisor/export/:patientId ─────────────────────────────────
// Export full case summary
exports.exportCaseSummary = async (req, res) => {
  try {
    const patient  = await Patient.findById(req.params.patientId).populate("assignedCounselor","name email");
    if (!patient) return res.status(404).json({ success: false, message: "Patient not found" });

    const sessions = await Session.find({ patient: req.params.patientId }).sort({ sessionNumber: 1 });

    const summary = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.counselor.name,
      patient: {
        caseCode:       patient.caseCode,
        ageGroup:       patient.ageGroup,
        gender:         patient.gender,
        diagnosis:      patient.diagnosisCategory,
        assignedTo:     patient.assignedCounselor?.name,
        currentSeverity:patient.currentSeverity,
        trajectory:     patient.currentTrajectory,
        totalSessions:  patient.totalSessions,
      },
      sessions: sessions.map(s => ({
        sessionNumber:  s.sessionNumber,
        date:           s.sessionDate,
        severity:       s.severityResult?.severityLevel,
        trajectory:     s.trajectoryState,
        dominantEmotion:s.nlpResult?.dominantEmotion,
        riskKeywords:   s.nlpResult?.riskKeywordCount,
        hopelessness:   s.nlpResult?.hopelessnessScore,
        distortions:    s.nlpResult?.cognitiveDistortionTags,
        alertGenerated: s.alertGenerated,
        notePreview:    s.note?.slice(0,300),
      })),
    };

    res.status(200).json({ success: true, data: summary });
  } catch(err) {
    res.status(500).json({ success: false, message: err.message });
  }
};