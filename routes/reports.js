const express = require('express');
const { db } = require('../db');
const { authMiddleware, adminOnly } = require('../middleware/auth');

const router = express.Router();

async function getReportWithValues(reportId) {
  const report = await db.get(`
    SELECT r.*, u.full_name as patient_name, u.phone as patient_phone
    FROM reports r JOIN users u ON u.patient_id = r.patient_id
    WHERE r.id = ?`, [reportId]);
  if (!report) return null;

  const values = await db.all(
    'SELECT param_key, param_value, param_unit FROM report_values WHERE report_id = ?', [reportId]
  );
  const params = {};
  values.forEach(v => { params[v.param_key] = { value: v.param_value, unit: v.param_unit }; });
  return { ...report, params };
}

// GET /api/reports
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { search, sort, test_type } = req.query;
    let sql, params = [];

    if (req.user.role === 'admin') {
      sql = `SELECT r.id, r.patient_id, u.full_name as patient_name, r.test_type, r.status, r.created_at, r.comments
             FROM reports r JOIN users u ON u.patient_id = r.patient_id WHERE 1=1`;
      if (search) { sql += ` AND (u.full_name LIKE ? OR r.patient_id LIKE ?)`; params.push(`%${search}%`, `%${search}%`); }
      if (test_type) { sql += ` AND r.test_type = ?`; params.push(test_type); }
    } else {
      sql = `SELECT r.id, r.patient_id, u.full_name as patient_name, r.test_type, r.status, r.created_at, r.comments
             FROM reports r JOIN users u ON u.patient_id = r.patient_id WHERE r.patient_id = ?`;
      params.push(req.user.patient_id);
      if (test_type) { sql += ` AND r.test_type = ?`; params.push(test_type); }
    }

    const sortMap = { newest: 'r.created_at DESC', oldest: 'r.created_at ASC', patient: 'u.full_name ASC' };
    sql += ` ORDER BY ${sortMap[sort] || 'r.created_at DESC'}`;

    const reports = await db.all(sql, params);
    return res.json(reports);
  } catch (err) { console.error(err); return res.status(500).json({ error: 'Failed to load reports.' }); }
});

// GET /api/reports/stats
router.get('/stats', authMiddleware, adminOnly, async (req, res) => {
  try {
    const total = (await db.get("SELECT COUNT(*) as c FROM reports")).c;
    const thisMonth = (await db.get(`SELECT COUNT(*) as c FROM reports WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')`)).c;
    const totalPatients = (await db.get("SELECT COUNT(*) as c FROM users WHERE role='patient'")).c;
    return res.json({ total_reports: total, this_month: thisMonth, total_patients: totalPatients });
  } catch (err) { return res.status(500).json({ error: 'Failed to load stats.' }); }
});

// GET /api/reports/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const report = await getReportWithValues(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    if (req.user.role !== 'admin' && report.patient_id !== req.user.patient_id)
      return res.status(403).json({ error: 'Access denied.' });
    return res.json(report);
  } catch (err) { return res.status(500).json({ error: 'Failed to load report.' }); }
});

// POST /api/reports
router.post('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { patient_id, test_type, comments, params } = req.body;
    if (!patient_id || !test_type)
      return res.status(400).json({ error: 'patient_id and test_type are required.' });

    const validTests = ['cvc', 'lft', 'kft', 'infections'];
    if (!validTests.includes(test_type))
      return res.status(400).json({ error: `test_type must be one of: ${validTests.join(', ')}` });

    const patient = await db.get("SELECT id FROM users WHERE patient_id = ? AND role = 'patient'", [patient_id]);
    if (!patient) return res.status(404).json({ error: 'Patient not found.' });

    let status = 'available';
    if (params && test_type === 'infections') {
      if (Object.values(params).some(v => v?.value === 'positive')) status = 'check';
    }

    const { lastID: reportId } = await db.run(
      `INSERT INTO reports (patient_id, test_type, status, comments, uploaded_by) VALUES (?, ?, ?, ?, ?)`,
      [patient_id, test_type, status, comments || null, req.user.patient_id]
    );

    if (params && typeof params === 'object') {
      for (const [key, data] of Object.entries(params)) {
        if (data?.value !== undefined && data.value !== '') {
          await db.run(
            `INSERT INTO report_values (report_id, param_key, param_value, param_unit) VALUES (?, ?, ?, ?)`,
            [reportId, key, String(data.value), data.unit || null]
          );
        }
      }
    }

    const report = await getReportWithValues(reportId);
    return res.status(201).json({ message: 'Report saved successfully.', report });
  } catch (err) { console.error(err); return res.status(500).json({ error: 'Failed to save report.' }); }
});

// PUT /api/reports/:id
router.put('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { comments, status, params } = req.body;
    const reportId = req.params.id;
    const report = await db.get('SELECT id FROM reports WHERE id = ?', [reportId]);
    if (!report) return res.status(404).json({ error: 'Report not found.' });

    await db.run(
      `UPDATE reports SET comments = ?, status = ?, updated_at = datetime('now') WHERE id = ?`,
      [comments || null, status || 'available', reportId]
    );

    if (params && typeof params === 'object') {
      await db.run('DELETE FROM report_values WHERE report_id = ?', [reportId]);
      for (const [key, data] of Object.entries(params)) {
        if (data?.value !== undefined && data.value !== '') {
          await db.run(
            `INSERT INTO report_values (report_id, param_key, param_value, param_unit) VALUES (?, ?, ?, ?)`,
            [reportId, key, String(data.value), data.unit || null]
          );
        }
      }
    }

    return res.json({ message: 'Report updated.', report: await getReportWithValues(reportId) });
  } catch (err) { return res.status(500).json({ error: 'Failed to update report.' }); }
});

// DELETE /api/reports/:id
router.delete('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const report = await db.get('SELECT id FROM reports WHERE id = ?', [req.params.id]);
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    await db.run('DELETE FROM report_values WHERE report_id = ?', [req.params.id]);
    await db.run('DELETE FROM reports WHERE id = ?', [req.params.id]);
    return res.json({ message: 'Report deleted.' });
  } catch (err) { return res.status(500).json({ error: 'Failed to delete report.' }); }
});

module.exports = router;
