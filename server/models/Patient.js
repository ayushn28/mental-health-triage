/**
 * models/Patient.js
 *
 * Represents a patient registered under an NGO.
 * Sensitive fields are kept minimal — no full name stored,
 * only a case code + demographics to protect identity.
 */

const mongoose = require("mongoose");

const PatientSchema = new mongoose.Schema(
  {
    // De-identified case code (e.g. "NGO-2024-0042")
    caseCode: {
      type: String,
      required: [true, "Case code is required"],
      unique: true,
      trim: true,
    },
    ageGroup: {
      type: String,
      enum: ["child", "adolescent", "adult", "elderly"],
      required: true,
    },
    gender: {
      type: String,
      enum: ["male", "female", "non_binary", "prefer_not_to_say"],
      default: "prefer_not_to_say",
    },
    diagnosisCategory: {
      type: String,
      trim: true,
      // e.g. "Anxiety", "Depression", "Trauma", "Substance Use"
    },
    assignedCounselor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Counselor",
      required: true,
    },
    // Current ML-derived severity — updated after each session
    currentSeverity: {
      type: String,
      enum: ["Low", "Moderate", "High", "Crisis", "Unknown"],
      default: "Unknown",
    },
    // Current CRF trajectory state
    currentTrajectory: {
      type: String,
      enum: ["Stable", "Declining", "Crisis", "Recovering", "Unknown"],
      default: "Unknown",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    totalSessions: {
      type: Number,
      default: 0,
    },
    lastSessionDate: {
      type: Date,
    },
    missedSessionsLastMonth: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// ── Index for fast counselor→patient lookups ───────────────────────────────
PatientSchema.index({ assignedCounselor: 1 });
PatientSchema.index({ currentSeverity: 1 });
PatientSchema.index({ caseCode: 1 });

module.exports = mongoose.model("Patient", PatientSchema);
