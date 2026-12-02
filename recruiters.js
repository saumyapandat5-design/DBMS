import express from 'express';
import { db, withTransaction } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth, requireRole('recruiter'));

function getRecruiterCompany(userId) {
  return db.prepare('SELECT * FROM companies WHERE recruiter_user_id = ?').get(userId);
}

// Company profile & stats
router.get('/company', (req, res) => {
  const company = getRecruiterCompany(req.user.user_id);
  if (!company) return res.status(404).json({ error: 'Company profile not found' });

  const drives = db
    .prepare('SELECT * FROM v_drive_analytics WHERE company_id = ? ORDER BY drive_id DESC')
    .all(company.company_id);

  res.json({ company, drives });
});

// Create a new Job Drive with eligible departments, required skills, and optional JD file
router.post('/drives', (req, res) => {
  const company = getRecruiterCompany(req.user.user_id);
  if (!company) return res.status(404).json({ error: 'Company profile not found' });

  try {
    const {
      job_title,
      job_role_type = 'Full-Time',
      package_lpa,
      stipend_monthly = 0,
      location,
      min_cgpa = 6.5,
      max_backlogs = 0,
      application_deadline,
      drive_date,
      status = 'open',
      jd_file_id = null,
      description,
      eligible_dept_ids = [],
      required_skill_ids = [],
      rounds = [],
    } = req.body;

    if (!job_title || !package_lpa || !location || !application_deadline || !drive_date || !description) {
      return res.status(400).json({
        error: 'job_title, package_lpa, location, application_deadline, drive_date, and description are required',
      });
    }

    const createdDrive = withTransaction(() => {
      const info = db
        .prepare(`
          INSERT INTO job_drives (
            company_id, job_title, job_role_type, package_lpa, stipend_monthly,
            location, min_cgpa, max_backlogs, application_deadline, drive_date,
            status, jd_file_id, description
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          company.company_id,
          job_title.trim(),
          job_role_type,
          Number(package_lpa),
          Number(stipend_monthly),
          location.trim(),
          Number(min_cgpa),
          Number(max_backlogs),
          application_deadline,
          drive_date,
          status,
          jd_file_id ? Number(jd_file_id) : null,
          description.trim()
        );

      const driveId = Number(info.lastInsertRowid);

      const insDept = db.prepare('INSERT OR IGNORE INTO drive_eligible_departments (drive_id, dept_id) VALUES (?, ?)');
      for (const did of eligible_dept_ids) {
        insDept.run(driveId, Number(did));
      }

      const insSkill = db.prepare('INSERT OR IGNORE INTO drive_required_skills (drive_id, skill_id) VALUES (?, ?)');
      for (const sid of required_skill_ids) {
        insSkill.run(driveId, Number(sid));
      }

      const insRound = db.prepare(`
        INSERT INTO interview_rounds (drive_id, round_number, round_name, round_type, scheduled_at, venue_or_link)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      rounds.forEach((r, idx) => {
        insRound.run(
          driveId,
          r.round_number || idx + 1,
          r.round_name,
          r.round_type || 'Technical',
          r.scheduled_at || drive_date,
          r.venue_or_link || 'Placement Cell / Online'
        );
      });

      return db.prepare('SELECT * FROM job_drives WHERE drive_id = ?').get(driveId);
    });

    res.status(201).json({ drive: createdDrive });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// List applicants for a specific drive owned by this recruiter
router.get('/drives/:driveId/applicants', (req, res) => {
  const company = getRecruiterCompany(req.user.user_id);
  const driveId = Number(req.params.driveId);
  const drive = db
    .prepare('SELECT * FROM job_drives WHERE drive_id = ? AND company_id = ?')
    .get(driveId, company?.company_id);

  if (!drive) return res.status(404).json({ error: 'Drive not found for your company' });

  const applicants = db
    .prepare(`
      SELECT a.*, u.full_name, u.email, s.roll_number, s.cgpa, s.active_backlogs,
             s.skills_summary, s.placement_status, d.dept_code, d.dept_name,
             sf.original_name AS resume_name,
             o.offer_id, o.offered_ctc_lpa, o.acceptance_status, o.offer_letter_file_id
      FROM applications a
      JOIN students s ON s.student_id = a.student_id
      JOIN users u ON u.user_id = s.student_id
      JOIN departments d ON d.dept_id = s.dept_id
      LEFT JOIN stored_files sf ON sf.file_id = a.resume_file_id
      LEFT JOIN offers o ON o.application_id = a.application_id
      WHERE a.drive_id = ?
      ORDER BY a.match_score DESC, s.cgpa DESC
    `)
    .all(driveId);

  const rounds = db
    .prepare('SELECT * FROM interview_rounds WHERE drive_id = ? ORDER BY round_number')
    .all(driveId);

  res.json({ drive, rounds, applicants });
});

// Update applicant status (shortlisted, interviewing, rejected)
router.patch('/applications/:applicationId/status', (req, res) => {
  const company = getRecruiterCompany(req.user.user_id);
  const applicationId = Number(req.params.applicationId);
  const { status } = req.body;

  if (!['applied', 'shortlisted', 'interviewing', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status transition' });
  }

  const app = db
    .prepare(`
      SELECT a.*
      FROM applications a
      JOIN job_drives jd ON jd.drive_id = a.drive_id
      WHERE a.application_id = ? AND jd.company_id = ?
    `)
    .get(applicationId, company?.company_id);

  if (!app) return res.status(404).json({ error: 'Application not found for your company' });

  db.prepare('UPDATE applications SET status = ? WHERE application_id = ?').run(status, applicationId);
  const updated = db.prepare('SELECT * FROM applications WHERE application_id = ?').get(applicationId);
  res.json({ application: updated });
});

// Add interview round to a drive
router.post('/drives/:driveId/rounds', (req, res) => {
  const company = getRecruiterCompany(req.user.user_id);
  const driveId = Number(req.params.driveId);
  const drive = db
    .prepare('SELECT * FROM job_drives WHERE drive_id = ? AND company_id = ?')
    .get(driveId, company?.company_id);
  if (!drive) return res.status(404).json({ error: 'Drive not found' });

  try {
    const { round_number, round_name, round_type, scheduled_at, venue_or_link } = req.body;
    const info = db
      .prepare(`
        INSERT INTO interview_rounds (drive_id, round_number, round_name, round_type, scheduled_at, venue_or_link)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(driveId, Number(round_number), round_name, round_type, scheduled_at, venue_or_link);

    const round = db.prepare('SELECT * FROM interview_rounds WHERE round_id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ round });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Record interview evaluation
router.post('/evaluations', (req, res) => {
  const company = getRecruiterCompany(req.user.user_id);
  const { application_id, round_id, score, feedback = '', result } = req.body;

  const validApp = db
    .prepare(`
      SELECT a.application_id
      FROM applications a
      JOIN job_drives jd ON jd.drive_id = a.drive_id
      WHERE a.application_id = ? AND jd.company_id = ?
    `)
    .get(Number(application_id), company?.company_id);

  if (!validApp) return res.status(404).json({ error: 'Application not found for your company' });

  try {
    db.prepare(`
      INSERT INTO interview_evaluations (application_id, round_id, score, feedback, result)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(application_id, round_id) DO UPDATE SET
        score = excluded.score,
        feedback = excluded.feedback,
        result = excluded.result,
        evaluated_at = datetime('now')
    `).run(Number(application_id), Number(round_id), Number(score), feedback, result);

    const evaluation = db
      .prepare('SELECT * FROM interview_evaluations WHERE application_id = ? AND round_id = ?')
      .get(Number(application_id), Number(round_id));

    res.json({ evaluation });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Issue an Offer (atomic transaction: inserts offer + links offer letter file + updates application status)
router.post('/applications/:applicationId/offer', (req, res) => {
  const company = getRecruiterCompany(req.user.user_id);
  const applicationId = Number(req.params.applicationId);
  const { offered_ctc_lpa, joining_date, offer_letter_file_id = null } = req.body;

  if (!offered_ctc_lpa || !joining_date) {
    return res.status(400).json({ error: 'offered_ctc_lpa and joining_date are required' });
  }

  try {
    const offer = withTransaction(() => {
      const app = db
        .prepare(`
          SELECT a.*, jd.package_lpa
          FROM applications a
          JOIN job_drives jd ON jd.drive_id = a.drive_id
          WHERE a.application_id = ? AND jd.company_id = ?
        `)
        .get(applicationId, company?.company_id);

      if (!app) throw new Error('Application not found for your company');

      const existingOffer = db
        .prepare('SELECT offer_id FROM offers WHERE application_id = ?')
        .get(applicationId);
      if (existingOffer) throw new Error('An offer has already been issued for this application');

      const info = db
        .prepare(`
          INSERT INTO offers (application_id, offered_ctc_lpa, joining_date, offer_letter_file_id)
          VALUES (?, ?, ?, ?)
        `)
        .run(
          applicationId,
          Number(offered_ctc_lpa),
          joining_date,
          offer_letter_file_id ? Number(offer_letter_file_id) : null
        );

      db.prepare("UPDATE applications SET status = 'offered' WHERE application_id = ?").run(applicationId);

      db.prepare(`
        INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
        VALUES ('offers', ?, 'ISSUE_OFFER', ?, ?)
      `).run(
        Number(info.lastInsertRowid),
        req.user.user_id,
        `Issued offer of ${offered_ctc_lpa} LPA for application #${applicationId}`
      );

      return db.prepare('SELECT * FROM offers WHERE offer_id = ?').get(Number(info.lastInsertRowid));
    });

    res.status(201).json({ offer });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
