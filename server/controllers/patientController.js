/**
 * controllers/patientController.js
 *
 * CRUD for patients.
 * Counselors only see their own patients.
 * Supervisors/admins see all patients.
 */

const Patient = require("../models/Patient");

// ── GET /api/patients ─────────────────────────────────────────────────────
exports.getPatients = async (req, res) => {
  try {
    const filter =
      req.counselor.role === "counselor"
        ? { assignedCounselor: req.counselor._id }
        : {};

    const patients = await Patient.find(filter)
      .populate("assignedCounselor", "name email")
      .sort({ updatedAt: -1 });

    res.status(200).json({ success: true, count: patients.length, data: patients });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET /api/patients/:id ─────────────────────────────────────────────────
exports.getPatient = async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id)
      .populate("assignedCounselor", "name email role");

    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    // Counselors can only view their own patients
    if (
      req.counselor.role === "counselor" &&
      patient.assignedCounselor._id.toString() !== req.counselor._id.toString()
    ) {
      return res.status(403).json({ success: false, message: "Not authorised to view this patient" });
    }

    res.status(200).json({ success: true, data: patient });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── POST /api/patients ────────────────────────────────────────────────────
exports.createPatient = async (req, res) => {
  try {
    const { caseCode, ageGroup, gender, diagnosisCategory } = req.body;

    const patient = await Patient.create({
      caseCode,
      ageGroup,
      gender,
      diagnosisCategory,
      assignedCounselor: req.counselor._id,
    });

    res.status(201).json({ success: true, data: patient });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ success: false, message: "Case code already exists" });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── PUT /api/patients/:id ─────────────────────────────────────────────────
exports.updatePatient = async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id);
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    if (
      req.counselor.role === "counselor" &&
      patient.assignedCounselor.toString() !== req.counselor._id.toString()
    ) {
      return res.status(403).json({ success: false, message: "Not authorised" });
    }

    // Only allow safe field updates — not severity (that's ML-driven)
    const allowed = ["diagnosisCategory", "gender", "isActive", "missedSessionsLastMonth"];
    allowed.forEach((field) => {
      if (req.body[field] !== undefined) patient[field] = req.body[field];
    });

    await patient.save();
    res.status(200).json({ success: true, data: patient });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── DELETE /api/patients/:id (admin only) ─────────────────────────────────
exports.deletePatient = async (req, res) => {
  try {
    const patient = await Patient.findByIdAndDelete(req.params.id);
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }
    res.status(200).json({ success: true, message: "Patient deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
