const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { db } = require("../db");
const { authMiddleware } = require("../middleware/auth");

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || "lis-secret-change-in-production";

// ── New Patient ID: ALIS-NAME-DDMM-NNNN ───────────────────────────────────
async function generatePatientId(name) {
  const namePart = name
    .replace(/\s+/g, "")
    .slice(0, 4)
    .toUpperCase()
    .padEnd(4, "X");
  const now = new Date();
  const datePart =
    String(now.getDate()).padStart(2, "0") +
    String(now.getMonth() + 1).padStart(2, "0");
  const count =
    (await db.get("SELECT COUNT(*) as c FROM users WHERE role='patient'")).c +
    1;
  return `ALIS-${namePart}-${datePart}-${String(count).padStart(4, "0")}`;
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { full_name, phone, email, gender, password } = req.body;
    if (!full_name || !phone || !password)
      return res
        .status(400)
        .json({ error: "full_name, phone, and password are required." });
    if (password.length < 6)
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters." });
    const existing = await db.get("SELECT id FROM users WHERE phone = ?", [
      phone.trim(),
    ]);
    if (existing)
      return res
        .status(409)
        .json({ error: "An account with this phone number already exists." });
    const hash = bcrypt.hashSync(password, 10);
    const patient_id = await generatePatientId(full_name);
    await db.run(
      `INSERT INTO users (patient_id,full_name,phone,email,gender,password,role) VALUES (?,?,?,?,?,?,'patient')`,
      [
        patient_id,
        full_name.trim(),
        phone.trim(),
        email?.trim() || null,
        gender || null,
        hash,
      ],
    );
    return res
      .status(201)
      .json({ message: "Registration successful.", patient_id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Registration failed." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password)
      return res
        .status(400)
        .json({ error: "Phone and password are required." });
    const user = await db.get("SELECT * FROM users WHERE phone = ?", [
      phone.trim(),
    ]);
    if (!user || !bcrypt.compareSync(password, user.password))
      return res
        .status(401)
        .json({ error: "Invalid phone number or password." });
    const token = jwt.sign(
      {
        id: user.id,
        patient_id: user.patient_id,
        role: user.role,
        full_name: user.full_name,
      },
      JWT_SECRET,
      { expiresIn: "7d" },
    );
    return res.json({
      token,
      user: {
        patient_id: user.patient_id,
        full_name: user.full_name,
        role: user.role,
        phone: user.phone,
        email: user.email,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Login failed." });
  }
});

// GET /api/auth/me
router.get("/me", authMiddleware, async (req, res) => {
  const user = await db.get(
    "SELECT patient_id,full_name,role,phone,email,gender,created_at FROM users WHERE id=?",
    [req.user.id],
  );
  if (!user) return res.status(404).json({ error: "User not found." });
  return res.json(user);
});

// PUT /api/auth/me — update own profile (admin: all fields; patient: email+gender only)
router.put("/me", authMiddleware, async (req, res) => {
  try {
    const { full_name, phone, email, gender } = req.body;
    const isAdmin = req.user.role === "admin";

    if (isAdmin) {
      // Admin can update name, phone, email, gender
      if (!full_name || !phone)
        return res
          .status(400)
          .json({ error: "full_name and phone are required." });
      // Check phone uniqueness (excluding self)
      const clash = await db.get(
        "SELECT id FROM users WHERE phone=? AND id!=?",
        [phone.trim(), req.user.id],
      );
      if (clash)
        return res
          .status(409)
          .json({
            error: "That phone number is already used by another account.",
          });
      await db.run(
        "UPDATE users SET full_name=?,phone=?,email=?,gender=? WHERE id=?",
        [
          full_name.trim(),
          phone.trim(),
          email?.trim() || null,
          gender || null,
          req.user.id,
        ],
      );
      // Return updated user for localStorage refresh
      const updated = await db.get(
        "SELECT patient_id,full_name,role,phone,email,gender FROM users WHERE id=?",
        [req.user.id],
      );
      return res.json({ message: "Profile updated.", user: updated });
    } else {
      // Patient: only email and gender
      await db.run("UPDATE users SET email=?,gender=? WHERE id=?", [
        email?.trim() || null,
        gender || null,
        req.user.id,
      ]);
      const updated = await db.get(
        "SELECT patient_id,full_name,role,phone,email,gender FROM users WHERE id=?",
        [req.user.id],
      );
      return res.json({ message: "Profile updated.", user: updated });
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to update profile." });
  }
});

// GET /api/auth/patients
router.get("/patients", authMiddleware, async (req, res) => {
  if (req.user.role !== "admin")
    return res.status(403).json({ error: "Admin only." });
  const { search } = req.query;
  let sql = "SELECT patient_id,full_name,phone FROM users WHERE role='patient'";
  let params = [];
  if (search) {
    sql += " AND (full_name LIKE ? OR patient_id LIKE ? OR phone LIKE ?)";
    params = [`%${search}`, `%${search}`, `%${search}`];
  }
  sql += " ORDER BY full_name";
  return res.json(await db.all(sql, params));
});

// GET /api/auth/patient/:patientId
router.get("/patient/:patientId", authMiddleware, async (req, res) => {
  const user = await db.get(
    "SELECT patient_id,full_name,phone,email,gender,created_at FROM users WHERE patient_id=? AND role='patient'",
    [req.params.patientId],
  );
  if (!user) return res.status(404).json({ error: "Patient not found." });
  if (req.user.role !== "admin" && req.user.patient_id !== req.params.patientId)
    return res.status(403).json({ error: "Access denied." });
  return res.json(user);
});

// POST /api/auth/change-password
router.post("/change-password", authMiddleware, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password)
      return res
        .status(400)
        .json({ error: "current_password and new_password are required." });
    if (new_password.length < 6)
      return res
        .status(400)
        .json({ error: "New password must be at least 6 characters." });
    if (current_password === new_password)
      return res
        .status(400)
        .json({ error: "New password must differ from current password." });
    const user = await db.get("SELECT * FROM users WHERE id=?", [req.user.id]);
    if (!bcrypt.compareSync(current_password, user.password))
      return res.status(401).json({ error: "Current password is incorrect." });
    await db.run("UPDATE users SET password=? WHERE id=?", [
      bcrypt.hashSync(new_password, 10),
      req.user.id,
    ]);
    return res.json({ message: "Password changed successfully." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to change password." });
  }
});

// POST /api/auth/reset-patient-password — admin only
router.post("/reset-patient-password", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "admin")
      return res.status(403).json({ error: "Admin access required." });
    const { patient_id, new_password } = req.body;
    if (!patient_id || !new_password)
      return res
        .status(400)
        .json({ error: "patient_id and new_password are required." });
    if (new_password.length < 6)
      return res
        .status(400)
        .json({ error: "New password must be at least 6 characters." });
    const patient = await db.get(
      "SELECT id FROM users WHERE patient_id=? AND role='patient'",
      [patient_id],
    );
    if (!patient) return res.status(404).json({ error: "Patient not found." });
    await db.run("UPDATE users SET password=? WHERE patient_id=?", [
      bcrypt.hashSync(new_password, 10),
      patient_id,
    ]);
    return res.json({ message: `Password reset for ${patient_id}.` });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to reset password." });
  }
});

module.exports = router;
