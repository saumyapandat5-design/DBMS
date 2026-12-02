import express from 'express';
import { db } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth, requireRole('tpo'));

// TPO Overview Metrics powered by SQL Views & Aggregations
router.get('/dashboard', (req, res) => {
  const kpis = db
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM students) AS total_students,
        (SELECT COUNT(*) FROM students WHERE placement_status = 'placed') AS placed_students,
        (SELECT COUNT(*) FROM companies) AS total_companies,
        (SELECT COUNT(*) FROM companies WHERE is_verified = 1) AS verified_companies,
        (SELECT COUNT(*) FROM job_drives WHERE status = 'open') AS open_drives,
        (SELECT COUNT(*) FROM applications) AS total_applications,
        (SELECT COUNT(*) FROM offers) AS total_offers,
        (SELECT COUNT(*) FROM offers WHERE acceptance_status = 'accepted') AS accepted_offers,
        (SELECT ROUND(AVG(offered_ctc_lpa), 2) FROM offers WHERE acceptance_status = 'accepted') AS avg_ctc_lpa,
        (SELECT MAX(offered_ctc_lpa) FROM offers WHERE acceptance_status = 'accepted') AS highest_ctc_lpa,
        (SELECT COUNT(*) FROM stored_files) AS total_files,
        (SELECT COALESCE(SUM(file_size_bytes), 0) FROM stored_files) AS total_storage_bytes
    `)
    .get();

  const departmentStats = db.prepare('SELECT * FROM v_department_placement_stats ORDER BY dept_code').all();
  const driveAnalytics = db.prepare('SELECT * FROM v_drive_analytics ORDER BY drive_id DESC').all();
  const recentLogs = db
    .prepare(`
      SELECT al.*, u.full_name AS actor_name
      FROM audit_logs al
      LEFT JOIN users u ON u.user_id = al.actor_user_id
      ORDER BY al.log_id DESC
      LIMIT 30
    `)
    .all();

  res.json({ kpis, departmentStats, driveAnalytics, recentLogs });
});

// List all students using v_student_placement_summary
router.get('/students', (req, res) => {
  const students = db
    .prepare('SELECT * FROM v_student_placement_summary ORDER BY cgpa DESC, roll_number ASC')
    .all();
  res.json({ students });
});

// List all companies
router.get('/companies', (req, res) => {
  const companies = db
    .prepare(`
      SELECT c.*, u.full_name AS recruiter_name, u.email AS recruiter_email,
             (SELECT COUNT(*) FROM job_drives jd WHERE jd.company_id = c.company_id) AS drive_count
      FROM companies c
      JOIN users u ON u.user_id = c.recruiter_user_id
      ORDER BY c.is_verified ASC, c.company_name ASC
    `)
    .all();
  res.json({ companies });
});

// Verify or unverify a company
router.patch('/companies/:companyId/verify', (req, res) => {
  const companyId = Number(req.params.companyId);
  const { is_verified } = req.body;
  const val = is_verified ? 1 : 0;

  const existing = db.prepare('SELECT * FROM companies WHERE company_id = ?').get(companyId);
  if (!existing) return res.status(404).json({ error: 'Company not found' });

  db.prepare('UPDATE companies SET is_verified = ? WHERE company_id = ?').run(val, companyId);
  db.prepare(`
    INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
    VALUES ('companies', ?, ?, ?, ?)
  `).run(companyId, val ? 'VERIFY' : 'UNVERIFY', req.user.user_id, `${existing.company_name} verified=${val}`);

  const updated = db.prepare('SELECT * FROM companies WHERE company_id = ?').get(companyId);
  res.json({ company: updated });
});

// Update drive status (open/closed/completed)
router.patch('/drives/:driveId/status', (req, res) => {
  const driveId = Number(req.params.driveId);
  const { status } = req.body;
  if (!['upcoming', 'open', 'closed', 'completed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid drive status' });
  }
  const existing = db.prepare('SELECT * FROM job_drives WHERE drive_id = ?').get(driveId);
  if (!existing) return res.status(404).json({ error: 'Drive not found' });

  db.prepare('UPDATE job_drives SET status = ? WHERE drive_id = ?').run(status, driveId);
  const updated = db.prepare('SELECT * FROM job_drives WHERE drive_id = ?').get(driveId);
  res.json({ drive: updated });
});

// Add a new department
router.post('/departments', (req, res) => {
  const { dept_code, dept_name, hod_name } = req.body;
  if (!dept_code || !dept_name || !hod_name) {
    return res.status(400).json({ error: 'dept_code, dept_name, and hod_name are required' });
  }
  try {
    const info = db
      .prepare('INSERT INTO departments (dept_code, dept_name, hod_name) VALUES (?, ?, ?)')
      .run(dept_code.trim().toUpperCase(), dept_name.trim(), hod_name.trim());
    const department = db.prepare('SELECT * FROM departments WHERE dept_id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ department });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
