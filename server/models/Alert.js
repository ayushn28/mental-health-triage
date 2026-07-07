/**
 * models/Alert.js
 *
 * Escalation alerts generated when a patient's severity is High/Crisis
 * or when CRF detects 3+ consecutive declining sessions.
 * Routed to the patient's assigned supervisor.
 */

const mongoose = require("mongoose");

const AlertSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: true,
    },
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Counselor",  // counselor who logged the triggering session
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Counselor",  // supervisor who should review this
    },
    alertType: {
      type: String,
      enum: [
        "severity_escalation",    // severity jumped to High or Crisis
        "trajectory_decline",     // 3+ consecutive declining sessions
        "missed_sessions",        // patient missed 2+ sessions
        "crisis_keywords",        // explicit crisis language detected
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ["Low", "Moderate", "High", "Crisis"],
    },
    trajectoryState: {
      type: String,
      enum: ["Stable", "Declining", "Crisis", "Recovering", "Unknown"],
    },
    message: {
      type: String,  // auto-generated human-readable alert message
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    isResolved: {
      type: Boolean,
      default: false,
    },
    resolvedAt: {
      type: Date,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Counselor",
    },
    resolutionNote: {
      type: String,
    },
  },
  { timestamps: true }
);

AlertSchema.index({ assignedTo: 1, isResolved: 1 });
AlertSchema.index({ patient: 1 });
AlertSchema.index({ isRead: 1 });

module.exports = mongoose.model("Alert", AlertSchema);
