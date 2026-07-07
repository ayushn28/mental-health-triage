/**
 * controllers/authController.js
 *
 * Handles: register, login, getMe
 */

const jwt       = require("jsonwebtoken");
const Counselor = require("../models/Counselor");

// ── Helper: sign JWT ───────────────────────────────────────────────────────
const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

const sendToken = (counselor, statusCode, res) => {
  const token = signToken(counselor._id);
  // Remove password from output
  counselor.password = undefined;
  res.status(statusCode).json({ success: true, token, data: counselor });
};

// ── POST /api/auth/register ────────────────────────────────────────────────
exports.register = async (req, res) => {
  try {
    const { name, email, password, role, organization } = req.body;
    const counselor = await Counselor.create({ name, email, password, role, organization });
    sendToken(counselor, 201, res);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── POST /api/auth/login ───────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }
    const counselor = await Counselor.findOne({ email }).select("+password");
    if (!counselor || !(await counselor.matchPassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }
    sendToken(counselor, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET /api/auth/me ───────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  res.status(200).json({ success: true, data: req.counselor });
};
