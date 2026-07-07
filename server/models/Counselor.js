/**
 * models/Counselor.js
 *
 * Represents an NGO counselor account.
 * Roles:
 *   - counselor : can manage their own patients and sessions
 *   - supervisor : can view all cases, receive escalation alerts
 *   - admin     : full access, can manage counselor accounts
 */

const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");

const CounselorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 6,
      select: false,       // never returned in queries by default
    },
    role: {
      type: String,
      enum: ["counselor", "supervisor", "admin"],
      default: "counselor",
    },
    organization: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// ── Hash password before save ──────────────────────────────────────────────
CounselorSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ── Instance method: compare password ─────────────────────────────────────
CounselorSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("Counselor", CounselorSchema);
