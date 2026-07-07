/**
 * models/Session.js
 *
 * One counseling session for a patient.
 * Stores the raw note, NLP-extracted features, ML severity result,
 * and CRF trajectory snapshot — all returned by the FastAPI ML service.
 */

const mongoose = require("mongoose");

// ── Sub-schema: NLP features ───────────────────────────────────────────────
const EmotionScoresSchema = new mongoose.Schema(
  {
    sadness:  { type: Number, default: 0 },
    fear:     { type: Number, default: 0 },
    anger:    { type: Number, default: 0 },
    joy:      { type: Number, default: 0 },
    disgust:  { type: Number, default: 0 },
    surprise: { type: Number, default: 0 },
  },
  { _id: false }
);

const NLPResultSchema = new mongoose.Schema(
  {
    emotionScores:          { type: EmotionScoresSchema, default: () => ({}) },
    riskKeywordCount:       { type: Number, default: 0 },
    hopelessnessScore:      { type: Number, default: 0 },
    cognitiveDistortionTags:{ type: [String], default: [] },
    extractedEntities:      { type: [String], default: [] },
    dominantEmotion:        { type: String, default: "" },
  },
  { _id: false }
);

// ── Sub-schema: SHAP feature explanation ──────────────────────────────────
const SHAPFeatureSchema = new mongoose.Schema(
  {
    feature: String,
    value:   Number,
    impact:  Number,
  },
  { _id: false }
);

// ── Sub-schema: Severity result ────────────────────────────────────────────
const SeverityResultSchema = new mongoose.Schema(
  {
    severityLevel:    { type: String, enum: ["Low", "Moderate", "High", "Crisis"] },
    severityScore:    { type: Number },
    confidence:       { type: Number },
    topSHAPFeatures:  { type: [SHAPFeatureSchema], default: [] },
    alertTriggered:   { type: Boolean, default: false },
  },
  { _id: false }
);

// ── Main Session schema ────────────────────────────────────────────────────
const SessionSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    counselor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Counselor",
      required: true,
    },
    sessionNumber: {
      type: Number,
      required: true,
    },
    sessionDate: {
      type: Date,
      default: Date.now,
    },
    // Raw counselor note
    note: {
      type: String,
      required: [true, "Session note is required"],
      minlength: [10, "Note must be at least 10 characters"],
    },
    // Counselor's own manual severity rating (1–5)
    counselorRating: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
    daysSinceLastSession: {
      type: Number,
      default: 7,
    },
    // Results from ML service
    nlpResult:      { type: NLPResultSchema,      default: null },
    severityResult: { type: SeverityResultSchema, default: null },

    // CRF trajectory state for THIS session (snapshot from trajectory endpoint)
    trajectoryState: {
      type: String,
      enum: ["Stable", "Declining", "Crisis", "Recovering", "Unknown"],
      default: "Unknown",
    },

    // Was an alert generated for this session?
    alertGenerated: {
      type: Boolean,
      default: false,
    },

    // ML analysis status
    mlStatus: {
      type: String,
      enum: ["pending", "completed", "failed"],
      default: "pending",
    },
  },
  { timestamps: true }
);

// ── Indexes ────────────────────────────────────────────────────────────────
SessionSchema.index({ patient: 1, sessionNumber: 1 });
SessionSchema.index({ counselor: 1 });
SessionSchema.index({ alertGenerated: 1 });

module.exports = mongoose.model("Session", SessionSchema);
