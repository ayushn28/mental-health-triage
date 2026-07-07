const express    = require("express");
const router     = express.Router();
const { protect, authorize } = require("../middleware/auth");
const {
  getPatients, getPatient, createPatient, updatePatient, deletePatient,
} = require("../controllers/patientController");

router.use(protect);   // all patient routes require auth

router.route("/")
  .get(getPatients)
  .post(createPatient);

router.route("/:id")
  .get(getPatient)
  .put(updatePatient)
  .delete(authorize("admin"), deletePatient);

module.exports = router;
