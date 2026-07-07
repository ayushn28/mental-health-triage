/**
 * tests/routes.test.js
 *
 * Integration-style route tests using supertest + in-memory MongoDB.
 * Tests auth, patients, sessions (with mocked ML client), and alerts.
 *
 * Run: npm test
 */

const request  = require("supertest");
const mongoose = require("mongoose");
const express  = require("express");
const cors     = require("cors");
const jwt      = require("jsonwebtoken");

// ── Set env vars before any module loads ──────────────────────────────────
process.env.JWT_SECRET    = "test_secret_key";
process.env.JWT_EXPIRES_IN = "1d";
process.env.ML_SERVICE_URL = "http://localhost:8000";

// ── Mock the ML client so tests don't need the FastAPI service running ────
jest.mock("../utils/mlClient", () => ({
  analyzeSession: jest.fn().mockResolvedValue({
    nlp: {
      emotion_scores:           { sadness: 0.3, fear: 0.2, anger: 0.0, joy: 0.5, disgust: 0.0, surprise: 0.0 },
      risk_keyword_count:       0,
      hopelessness_score:       0.1,
      cognitive_distortion_tags:[],
      extracted_entities:       [],
      dominant_emotion:         "joy",
    },
    severity: {
      severity_level:    "Low",
      severity_score:    0.2,
      confidence:        0.85,
      top_shap_features: [{ feature: "sadness_score", value: 0.3, impact: 0.12 }],
      alert_triggered:   false,
    },
  }),
  predictTrajectory: jest.fn().mockResolvedValue({
    patient_id:           "test-patient",
    session_states:       ["Stable"],
    current_state:        "Stable",
    trend_direction:      "stable",
    consecutive_declines: 0,
    escalation_alert:     false,
  }),
  checkHealth: jest.fn().mockResolvedValue({ status: "ok" }),
}));

// ── Build a minimal app for testing (no mongoose.connect) ─────────────────
const Counselor = require("../models/Counselor");
const Patient   = require("../models/Patient");
const Session   = require("../models/Session");
const Alert     = require("../models/Alert");
const mountRoutes = require("../routes/index");

const app = express();
app.use(cors());
app.use(express.json());
mountRoutes(app);

// ── Helpers ───────────────────────────────────────────────────────────────
let counselorToken, supervisorToken;
let counselorId, supervisorId;
let patientId, sessionId;

const makeToken = (id, role) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "1d" });

// ── Connect to in-memory MongoDB ──────────────────────────────────────────
beforeAll(async () => {
  // Use a simple in-process URI for tests (requires mongod running locally,
  // or swap in mongodb-memory-server for full isolation).
  const uri = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/mht_test";
  await mongoose.connect(uri);

  // Seed: counselor + supervisor
  const counselor = await Counselor.create({
    name: "Test Counselor", email: "counselor@test.com",
    password: "password123", role: "counselor", organization: "TestNGO",
  });
  counselorId    = counselor._id.toString();
  counselorToken = makeToken(counselorId, "counselor");

  const supervisor = await Counselor.create({
    name: "Test Supervisor", email: "supervisor@test.com",
    password: "password123", role: "supervisor", organization: "TestNGO",
  });
  supervisorId    = supervisor._id.toString();
  supervisorToken = makeToken(supervisorId, "supervisor");
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

// ─────────────────────────────────────────────────────────────────────────
// AUTH TESTS
// ─────────────────────────────────────────────────────────────────────────

describe("AUTH — /api/auth", () => {
  test("POST /register — creates a new counselor", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "New User", email: "new@test.com",
      password: "password123", role: "counselor",
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
  });

  test("POST /register — duplicate email returns 400", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Dup", email: "counselor@test.com", password: "password123",
    });
    expect(res.statusCode).toBe(400);
  });

  test("POST /login — valid credentials return token", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "counselor@test.com", password: "password123",
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  test("POST /login — wrong password returns 401", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "counselor@test.com", password: "wrongpassword",
    });
    expect(res.statusCode).toBe(401);
  });

  test("GET /me — returns logged-in counselor", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${counselorToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.email).toBe("counselor@test.com");
    expect(res.body.data.password).toBeUndefined();
  });

  test("GET /me — no token returns 401", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.statusCode).toBe(401);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// PATIENT TESTS
// ─────────────────────────────────────────────────────────────────────────

describe("PATIENTS — /api/patients", () => {
  test("POST / — creates a patient", async () => {
    const res = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${counselorToken}`)
      .send({ caseCode: "NGO-2024-001", ageGroup: "adult", gender: "female", diagnosisCategory: "Anxiety" });
    expect(res.statusCode).toBe(201);
    expect(res.body.data.caseCode).toBe("NGO-2024-001");
    patientId = res.body.data._id;
  });

  test("POST / — duplicate case code returns 400", async () => {
    const res = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${counselorToken}`)
      .send({ caseCode: "NGO-2024-001", ageGroup: "adult" });
    expect(res.statusCode).toBe(400);
  });

  test("GET / — counselor sees only own patients", async () => {
    const res = await request(app)
      .get("/api/patients")
      .set("Authorization", `Bearer ${counselorToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.every(p => p.assignedCounselor._id === counselorId ||
                                    p.assignedCounselor === counselorId)).toBe(true);
  });

  test("GET /:id — returns patient detail", async () => {
    const res = await request(app)
      .get(`/api/patients/${patientId}`)
      .set("Authorization", `Bearer ${counselorToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data._id).toBe(patientId);
  });

  test("GET /:id — unauthenticated returns 401", async () => {
    const res = await request(app).get(`/api/patients/${patientId}`);
    expect(res.statusCode).toBe(401);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// SESSION TESTS (ML client mocked)
// ─────────────────────────────────────────────────────────────────────────

describe("SESSIONS — /api/sessions", () => {
  test("POST / — creates session and triggers ML analysis", async () => {
    const res = await request(app)
      .post("/api/sessions")
      .set("Authorization", `Bearer ${counselorToken}`)
      .send({
        patientId:      patientId,
        note:           "Patient reported feeling calmer this week. Sleep has improved.",
        counselorRating: 4,
      });
    expect(res.statusCode).toBe(201);
    expect(res.body.data.session.mlStatus).toBe("completed");
    expect(res.body.data.session.severityResult.severityLevel).toBe("Low");
    expect(res.body.data.session.nlpResult.dominantEmotion).toBe("joy");
    sessionId = res.body.data.session._id;
  });

  test("GET /patient/:patientId — returns sessions for patient", async () => {
    const res = await request(app)
      .get(`/api/sessions/patient/${patientId}`)
      .set("Authorization", `Bearer ${counselorToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.count).toBeGreaterThan(0);
  });

  test("GET /:id — returns session detail", async () => {
    const res = await request(app)
      .get(`/api/sessions/${sessionId}`)
      .set("Authorization", `Bearer ${counselorToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data._id).toBe(sessionId);
    expect(res.body.data.severityResult).toBeDefined();
    expect(res.body.data.nlpResult).toBeDefined();
  });

  test("POST / — missing note returns error", async () => {
    const res = await request(app)
      .post("/api/sessions")
      .set("Authorization", `Bearer ${counselorToken}`)
      .send({ patientId, counselorRating: 3 });
    expect([400, 500]).toContain(res.statusCode);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// ALERT TESTS
// ─────────────────────────────────────────────────────────────────────────

describe("ALERTS — /api/alerts", () => {
  let alertId;

  beforeAll(async () => {
    // Seed a test alert directly in DB
    const alert = await Alert.create({
      patient:     patientId,
      session:     sessionId,
      triggeredBy: counselorId,
      assignedTo:  supervisorId,
      alertType:   "severity_escalation",
      severity:    "High",
      message:     "Test alert message",
    });
    alertId = alert._id.toString();
  });

  test("GET / — supervisor sees assigned alerts", async () => {
    const res = await request(app)
      .get("/api/alerts")
      .set("Authorization", `Bearer ${supervisorToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.count).toBeGreaterThan(0);
  });

  test("GET /unread-count — returns numeric count", async () => {
    const res = await request(app)
      .get("/api/alerts/unread-count")
      .set("Authorization", `Bearer ${supervisorToken}`);
    expect(res.statusCode).toBe(200);
    expect(typeof res.body.count).toBe("number");
  });

  test("PUT /:id/read — marks alert as read", async () => {
    const res = await request(app)
      .put(`/api/alerts/${alertId}/read`)
      .set("Authorization", `Bearer ${supervisorToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.isRead).toBe(true);
  });

  test("PUT /:id/resolve — resolves alert with note", async () => {
    const res = await request(app)
      .put(`/api/alerts/${alertId}/resolve`)
      .set("Authorization", `Bearer ${supervisorToken}`)
      .send({ resolutionNote: "Reviewed with senior counselor. Crisis plan in place." });
    expect(res.statusCode).toBe(200);
    expect(res.body.data.isResolved).toBe(true);
    expect(res.body.data.resolutionNote).toContain("Crisis plan");
  });
});
