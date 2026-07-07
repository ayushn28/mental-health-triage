/**
 * controllers/alertController.js
 * Supervisors and admins manage alerts here.
 */

const Alert = require("../models/Alert");

// ── GET /api/alerts — get alerts assigned to the logged-in supervisor ─────
exports.getAlerts = async (req, res) => {
  try {
    const filter =
      req.counselor.role === "counselor"
        ? { triggeredBy: req.counselor._id }      // counselors see what they triggered
        : { assignedTo:  req.counselor._id };     // supervisors see what's assigned to them

    const alerts = await Alert.find(filter)
      .populate("patient", "caseCode ageGroup currentSeverity currentTrajectory")
      .populate("session",     "sessionNumber sessionDate severityResult")
      .populate("triggeredBy", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, count: alerts.length, data: alerts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET /api/alerts/unread-count ──────────────────────────────────────────
exports.getUnreadCount = async (req, res) => {
  try {
    const count = await Alert.countDocuments({
      assignedTo: req.counselor._id,
      isRead:     false,
      isResolved: false,
    });
    res.status(200).json({ success: true, count });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── PUT /api/alerts/:id/read ──────────────────────────────────────────────
exports.markRead = async (req, res) => {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      { isRead: true },
      { new: true }
    );
    if (!alert) return res.status(404).json({ success: false, message: "Alert not found" });
    res.status(200).json({ success: true, data: alert });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── PUT /api/alerts/:id/resolve ───────────────────────────────────────────
exports.resolveAlert = async (req, res) => {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      {
        isResolved:     true,
        isRead:         true,
        resolvedAt:     new Date(),
        resolvedBy:     req.counselor._id,
        resolutionNote: req.body.resolutionNote || "",
      },
      { new: true }
    );
    if (!alert) return res.status(404).json({ success: false, message: "Alert not found" });
    res.status(200).json({ success: true, data: alert });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
