const authRoutes       = require("./auth");
const patientRoutes    = require("./patients");
const sessionRoutes    = require("./sessions");
const alertRoutes      = require("./alerts");
const supervisorRoutes = require("./supervisor");

module.exports = (app) => {
  app.use("/api/auth",       authRoutes);
  app.use("/api/patients",   patientRoutes);
  app.use("/api/sessions",   sessionRoutes);
  app.use("/api/alerts",     alertRoutes);
  app.use("/api/supervisor", supervisorRoutes);
};