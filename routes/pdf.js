const express = require("express");
const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");
const { db } = require("../db");
const { authMiddleware } = require("../middleware/auth");

const router = express.Router();

// Complete ordered field definitions — ALL fields always shown
const TEST_FIELDS = {
  cvc: [
    {
      key: "hemoglobin",
      label: "Hemoglobin",
      unit: "g/dL",
      ref: "13–17 (M) / 12–15 (F)",
    },
    {
      key: "hematocrit",
      label: "Hematocrit (PCV)",
      unit: "%",
      ref: "40–50 (M) / 36–46 (F)",
    },
    { key: "mcv", label: "MCV", unit: "fl", ref: "80–96" },
    { key: "mch", label: "MCH", unit: "pg", ref: "27–32" },
    { key: "mchc", label: "MCHC", unit: "g/dL", ref: "32–36" },
    { key: "rbc", label: "Total RBC", unit: "10⁶/mm³", ref: "4.5–5.5" },
    { key: "rdw_cv", label: "RDW CV", unit: "%", ref: "11.5–14.5" },
    { key: "rdw_sd", label: "RDW SD", unit: "fl", ref: "37–54" },
    { key: "wbc", label: "Total WBC", unit: "/mm³", ref: "4000–11000" },
    { key: "neutrophils", label: "Neutrophils", unit: "%", ref: "40–70" },
    { key: "lymphocytes", label: "Lymphocytes", unit: "%", ref: "20–40" },
    { key: "monocytes", label: "Monocytes", unit: "%", ref: "2–8" },
    { key: "eosinophils", label: "Eosinophils", unit: "%", ref: "1–4" },
    { key: "basophils", label: "Basophils", unit: "%", ref: "0–1" },
    {
      key: "platelets",
      label: "Platelet Count",
      unit: "Lac/mm³",
      ref: "1.5–4.0",
    },
  ],
  lft: [
    { key: "tbili", label: "Total Bilirubin", unit: "mg/dL", ref: "0.3–1.2" },
    {
      key: "cbili",
      label: "Conjugated Bilirubin",
      unit: "mg/dL",
      ref: "0–0.3",
    },
    { key: "ast", label: "AST / SGOT", unit: "U/L", ref: "10–40" },
    { key: "alt", label: "ALT / SGPT", unit: "U/L", ref: "7–56" },
    { key: "alp", label: "ALP", unit: "U/L", ref: "44–147" },
    { key: "lipid", label: "Lipid Profile", unit: "", ref: "" },
    { key: "sodium", label: "Sodium", unit: "mmol/L", ref: "135–145" },
    { key: "potassium", label: "Potassium", unit: "mmol/L", ref: "3.5–5.0" },
    { key: "chloride", label: "Chloride", unit: "mmol/L", ref: "98–106" },
    { key: "amylase", label: "Serum Amylase", unit: "U/L", ref: "30–110" },
  ],
  kft: [
    { key: "urea", label: "Serum Urea", unit: "mg/dL", ref: "15–40" },
    {
      key: "creatinine",
      label: "Serum Creatinine",
      unit: "mg/dL",
      ref: "0.7–1.2",
    },
    { key: "uric", label: "Serum Uric Acid", unit: "mg/dL", ref: "3.5–7.2" },
    { key: "tprotein", label: "Total Protein", unit: "g/dL", ref: "6.0–8.3" },
    { key: "albumin", label: "Albumin", unit: "g/dL", ref: "3.5–5.0" },
  ],
  infections: [
    { key: "malaria", label: "Malaria PV/PF", unit: "", ref: "Negative" },
    { key: "hiv", label: "HIV Test", unit: "", ref: "Non-Reactive" },
    { key: "hbsag", label: "HBsAg Test", unit: "", ref: "Non-Reactive" },
    { key: "vdrl", label: "VDRL Test", unit: "", ref: "Non-Reactive" },
    { key: "dengue", label: "Dengue Test", unit: "", ref: "Negative" },
  ],
};

const TEST_TITLES = {
  cvc: "Complete Blood Count (CVC)",
  lft: "Liver Function Test (LFT)",
  kft: "Kidney Function Test (KFT)",
  infections: "Infection Rapid Tests",
};

function buildReportLabel(patientId, testType, createdAt) {
  const d = new Date(createdAt);
  const mon = d.toLocaleString("en-IN", { month: "short" }).toUpperCase();
  const yr = String(d.getFullYear()).slice(2);
  return `${patientId}/${testType.toUpperCase()}/${mon}-${yr}`;
}

router.get("/:reportId", authMiddleware, async (req, res) => {
  try {
    const reportId = req.params.reportId;
    const report = await db.get(
      `
      SELECT r.*, u.full_name, u.phone, u.email, u.gender
      FROM reports r JOIN users u ON u.patient_id = r.patient_id
      WHERE r.id = ?`,
      [reportId],
    );

    if (!report) return res.status(404).json({ error: "Report not found." });
    if (req.user.role !== "admin" && report.patient_id !== req.user.patient_id)
      return res.status(403).json({ error: "Access denied." });

    // Build a map of stored values
    const storedValues = await db.all(
      "SELECT param_key, param_value, param_unit FROM report_values WHERE report_id = ?",
      [reportId],
    );
    const valueMap = {};
    storedValues.forEach((v) => {
      valueMap[v.param_key] = { value: v.param_value, unit: v.param_unit };
    });

    const qrDataUrl = await QRCode.toDataURL(
      `http://localhost:3000/report-detail.html?id=${reportId}`,
      { width: 90, margin: 1, color: { dark: "#1a2332", light: "#ffffff" } },
    );

    const qrBuffer = Buffer.from(qrDataUrl.split(",")[1], "base64");
    const reportLabel = buildReportLabel(
      report.patient_id,
      report.test_type,
      report.created_at,
    );
    const fields = TEST_FIELDS[report.test_type] || [];

    const doc = new PDFDocument({ margin: 50, size: "A4" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${reportLabel.replace(/\//g, "-")}.pdf"`,
    );
    doc.pipe(res);

    const W = doc.page.width - 100;

    // ── Header ─────────────────────────────────────────────────────────────
    doc.rect(50, 50, W, 60).fill("#1a2332");
    doc
      .fillColor("white")
      .fontSize(18)
      .font("Helvetica-Bold")
      .text("LIS — Lab Information Service", 65, 62);
    doc
      .fontSize(9)
      .font("Helvetica")
      .text("Railway Health Unit — Non-Railway Patient Portal", 65, 84);
    doc.image(qrBuffer, 50 + W - 66, 55, { width: 52 });

    let y = 130;

    // ── Report ID bar ───────────────────────────────────────────────────────
    doc.rect(50, y, W, 22).fill("#0d1f35");
    doc
      .fillColor("#00d4aa")
      .fontSize(9)
      .font("Helvetica-Bold")
      .text(`Report ID: ${reportLabel}`, 65, y + 7);
    y += 30;

    // ── Patient info ────────────────────────────────────────────────────────
    doc.rect(50, y, W, 72).fill("#f5f7fa").stroke("#dde2ea");
    doc
      .fillColor("#111")
      .fontSize(10)
      .font("Helvetica-Bold")
      .text("PATIENT INFORMATION", 65, y + 8);
    const iL = [
      ["Patient Name", report.full_name],
      ["Patient ID", report.patient_id],
      ["Gender", report.gender || "—"],
    ];
    const iR = [
      ["Phone", report.phone],
      ["Email", report.email || "—"],
      [
        "Date",
        new Date(report.created_at).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
      ],
    ];
    doc.fontSize(8.5).fillColor("#444");
    iL.forEach(([k, v], i) => {
      doc
        .font("Helvetica-Bold")
        .text(`${k}:`, 65, y + 24 + i * 14)
        .font("Helvetica")
        .text(v, 160, y + 24 + i * 14);
    });
    iR.forEach(([k, v], i) => {
      doc
        .font("Helvetica-Bold")
        .text(`${k}:`, 330, y + 24 + i * 14)
        .font("Helvetica")
        .text(v, 420, y + 24 + i * 14);
    });
    y += 82;

    // ── Test title ──────────────────────────────────────────────────────────
    doc.rect(50, y, W, 26).fill("#2a3f5f");
    doc
      .fillColor("white")
      .fontSize(12)
      .font("Helvetica-Bold")
      .text(
        TEST_TITLES[report.test_type] || report.test_type.toUpperCase(),
        65,
        y + 7,
      );
    y += 34;

    // ── Parameter table — ALL fields, "—" if not provided ──────────────────
    if (report.test_type === "infections") {
      const COL = [65, 230, 370];
      doc.rect(50, y, W, 16).fill("#e8edf3");
      doc.fillColor("#222").fontSize(8).font("Helvetica-Bold");
      ["TEST", "RESULT", "REFERENCE"].forEach((h, i) =>
        doc.text(h, COL[i], y + 4),
      );
      y += 16;
      fields.forEach((f, i) => {
        const val = valueMap[f.key]?.value;
        const isPos = val === "positive";
        if (i % 2 === 0) doc.rect(50, y, W, 16).fill("#fafbfc");
        doc
          .fillColor("#333")
          .fontSize(8.5)
          .font("Helvetica")
          .text(f.label, COL[0], y + 4);
        if (!val) {
          doc
            .fillColor("#aaa")
            .font("Helvetica-Oblique")
            .text("—", COL[1], y + 4);
        } else {
          doc
            .fillColor(isPos ? "#c0392b" : "#27ae60")
            .font("Helvetica-Bold")
            .text(val.toUpperCase(), COL[1], y + 4);
        }
        doc
          .fillColor("#888")
          .font("Helvetica")
          .text(f.ref || "—", COL[2], y + 4);
        doc
          .moveTo(50, y + 16)
          .lineTo(50 + W, y + 16)
          .strokeColor("#e0e0e0")
          .stroke();
        y += 16;
      });
    } else {
      const COL = [65, 200, 295, 375];
      doc.rect(50, y, W, 16).fill("#e8edf3");
      doc.fillColor("#222").fontSize(8).font("Helvetica-Bold");
      ["PARAMETER", "VALUE", "UNIT", "REFERENCE RANGE"].forEach((h, i) =>
        doc.text(h, COL[i], y + 4),
      );
      y += 16;
      fields.forEach((f, i) => {
        const val = valueMap[f.key]?.value;
        const unit = valueMap[f.key]?.unit || f.unit || "";
        if (i % 2 === 0) doc.rect(50, y, W, 16).fill("#fafbfc");
        doc
          .fillColor("#333")
          .fontSize(8.5)
          .font("Helvetica")
          .text(f.label, COL[0], y + 4);
        if (!val) {
          doc
            .fillColor("#aaa")
            .font("Helvetica-Oblique")
            .text("—", COL[1], y + 4);
        } else {
          doc
            .fillColor("#111")
            .font("Helvetica-Bold")
            .text(val, COL[1], y + 4);
        }
        doc
          .font("Helvetica")
          .fillColor("#666")
          .text(unit, COL[2], y + 4);
        doc.fillColor("#888").text(f.ref || "—", COL[3], y + 4);
        doc
          .moveTo(50, y + 16)
          .lineTo(50 + W, y + 16)
          .strokeColor("#e0e0e0")
          .stroke();
        y += 16;
      });
    }

    y += 10;
    if (report.comments) {
      doc.rect(50, y, W, 38).fill("#fffbf0").stroke("#e8dbb0");
      doc
        .fillColor("#7a5c00")
        .fontSize(8.5)
        .font("Helvetica-Bold")
        .text("REMARKS:", 65, y + 5);
      doc
        .fillColor("#555")
        .font("Helvetica")
        .text(report.comments, 65, y + 16, { width: W - 30 });
      y += 46;
    }

    // ── QR info block ───────────────────────────────────────────────────────
    y = Math.max(y + 16, doc.page.height - 160);
    doc.rect(50, y, W, 52).fill("#f0f4f8").stroke("#dde2ea");
    doc.image(qrBuffer, 58, y + 6, { width: 40 });
    doc
      .fillColor("#1a2332")
      .fontSize(8.5)
      .font("Helvetica-Bold")
      .text("Scan to view online", 108, y + 8);
    doc
      .fillColor("#555")
      .font("Helvetica")
      .fontSize(7.5)
      .text(`Report ID: ${reportLabel}`, 108, y + 20)
      .text(`Patient ID: ${report.patient_id}`, 108, y + 30)
      .text(
        "Scan the QR code to view this report in the LIS portal.",
        108,
        y + 40,
        { width: W - 120 },
      );

    // ── Footer ──────────────────────────────────────────────────────────────
    doc
      .moveTo(50, doc.page.height - 52)
      .lineTo(50 + W, doc.page.height - 52)
      .strokeColor("#ccc")
      .lineWidth(0.5)
      .stroke();
    doc
      .fillColor("#999")
      .fontSize(7.5)
      .font("Helvetica-Oblique")
      .text(
        "All results require clinical correlation. Consult your physician for interpretation.",
        65,
        doc.page.height - 44,
        { width: W - 30 },
      );
    doc.rect(50, doc.page.height - 30, W, 22).fill("#1a2332");
    doc
      .fillColor("white")
      .fontSize(7.5)
      .font("Helvetica")
      .text(
        `Generated: ${new Date().toLocaleString("en-IN")}   |   LIS — Lab Information Service`,
        65,
        doc.page.height - 22,
        { width: W - 30 },
      );

    doc.end();
  } catch (err) {
    console.error("PDF error:", err);
    if (!res.headersSent)
      res.status(500).json({ error: "Failed to generate PDF." });
  }
});

module.exports = router;
