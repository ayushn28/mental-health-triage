const express = require("express");
const router  = express.Router();
const { protect, authorize } = require("../middleware/auth");
const {
  getOverview, reassignPatient, overrideSeverity,
  togglePatientActive, addSessionNote, exportCaseSummary,
} = require("../controllers/supervisorController");

// All supervisor routes require auth + supervisor/admin role
router.use(protect);
router.use(authorize("supervisor", "admin"));

router.get("/overview",                        getOverview);
router.put("/patients/:id/reassign",           reassignPatient);
router.put("/patients/:id/severity",           overrideSeverity);
router.put("/patients/:id/toggle-active",      togglePatientActive);
router.post("/sessions/:id/note",              addSessionNote);
router.get("/export/:patientId",               exportCaseSummary);

module.exports = router;