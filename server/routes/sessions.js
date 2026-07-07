const express = require("express");
const router  = express.Router();
const { protect } = require("../middleware/auth");
const {
  createSession, getPatientSessions, getSession,
} = require("../controllers/sessionController");

router.use(protect);

router.post("/",                         createSession);
router.get("/patient/:patientId",        getPatientSessions);
router.get("/:id",                       getSession);

module.exports = router;
