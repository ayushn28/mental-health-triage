/**
 * middleware/auth.js
 *
 * Two middleware functions:
 *   protect(req, res, next)        — verifies JWT, attaches req.counselor
 *   authorize(...roles)            — restricts route to specific roles
 */

const jwt       = require("jsonwebtoken");
const Counselor = require("../models/Counselor");

// ── Verify JWT and attach counselor to request ────────────────────────────
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({ success: false, message: "Not authorised — no token" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // Attach full counselor doc (without password) to req
    req.counselor = await Counselor.findById(decoded.id);
    if (!req.counselor) {
      return res.status(401).json({ success: false, message: "Counselor not found" });
    }
    if (!req.counselor.isActive) {
      return res.status(401).json({ success: false, message: "Account is deactivated" });
    }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Token invalid or expired" });
  }
};

// ── Role-based access control ─────────────────────────────────────────────
// Usage: router.get("/admin-only", protect, authorize("admin"), handler)
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.counselor.role)) {
      return res.status(403).json({
        success: false,
        message: `Role '${req.counselor.role}' is not authorised for this route`,
      });
    }
    next();
  };
};

module.exports = { protect, authorize };
