import express from 'express';
import { db, withTransaction } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth, requireRole('student'));

// Get full student profile + normalized skills + default resume info
router.get('/profile', (req, res) => {
  const student = db
    .prepare(`
      SELECT s.*, u.full_name, u.email, d.dept_code, d.dept_name,
             sf.original_name AS resume_name, sf.file_size_bytes AS resume_size
      FROM students s
      JOIN users u ON u.user_id = s.student_id
      JOIN departments d ON d.dept_id = s.dept_id
      LEFT JOIN stored_files sf ON sf.file_id = s.default_resume_file_id
      WHERE s.student_id = ?
    `)
    .get(req.user.user_id);

  if (!student) return res.status(404).json({ error: 'Student profile not found' });

  const skills = db
    .prepare(`
      SELECT sk.skill_id, sk.skill_name, sk.category, ss.proficiency
      FROM student_skills ss
      JOIN skills sk ON sk.skill_id = ss.skill_id
      WHERE ss.student_id = ?
      ORDER BY sk.skill_name
    `)
    .all(req.user.user_id);

  res.json({ student, skills });
});

// Update student profile & normalized skills
router.put('/profile', (req, res) => {
  try {
    const {
      cgpa,
      active_backlogs,
      tenth_percent,
      twelfth_percent,
      phone,
      skills_summary,
      default_resume_file_id,
      skill_ids,
    } = req.body;

    const updated = withTransaction(() => {
      db.prepare(`
        UPDATE students
        SET cgpa = COALESCE(?, cgpa),
            active_backlogs = COALESCE(?, active_backlogs),
            tenth_percent = COALESCE(?, tenth_percent),
            twelfth_percent = COALESCE(?, twelfth_percent),
            phone = COALESCE(?, phone),
            skills_summary = COALESCE(?, skills_summary),
            default_resume_file_id = COALESCE(?, default_resume_file_id)
        WHERE student_id = ?
      `).run(
        cgpa !== undefined ? Number(cgpa) : null,
        active_backlogs !== undefined ? Number(active_backlogs) : null,
        tenth_percent !== undefined ? Number(tenth_percent) : null,
        twelfth_percent !== undefined ? Number(twelfth_percent) : null,
        phone !== undefined ? phone : null,
        skills_summary !== undefined ? skills_summary : null,
        default_resume_file_id !== undefined ? Number(default_resume_file_id) : null,
        req.user.user_id
      );

      if (Array.isArray(skill_ids)) {
        db.prepare('DELETE FROM student_skills WHERE student_id = ?').run(req.user.user_id);
        const ins = db.prepare(
          'INSERT OR IGNORE INTO student_skills (student_id, skill_id, proficiency) VALUES (?, ?, ?)'
        );
        for (const item of skill_ids) {
          const sid = typeof item === 'object' ? Number(item.skill_id) : Number(item);
          const prof = typeof item === 'object' && item.proficiency ? item.proficiency : 'intermediate';
          ins.run(req.user.user_id, sid, prof);
        }
      }

      return db.prepare('SELECT * FROM students WHERE student_id = ?').get(req.user.user_id);
    });

    res.json({ student: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

function computeMatchScore(studentId, studentCgpa, minCgpa, driveId) {
  const reqSkills = db
    .prepare('SELECT skill_id FROM drive_required_skills WHERE drive_id = ?')
    .all(driveId)
    .map((r) => r.skill_id);
  const stuSkills = new Set(
    db
      .prepare('SELECT skill_id FROM student_skills WHERE student_id = ?')
      .all(studentId)
      .map((r) => r.skill_id)
  );

  let skillScore = 70;
  if (reqSkills.length > 0) {
    const matched = reqSkills.filter((id) => stuSkills.has(id)).length;
    skillScore = (matched / reqSkills.length) * 75;
  }
  const cgpaBonus = Math.min(25, Math.max(0, ((studentCgpa - minCgpa) / Math.max(1, 10 - minCgpa)) * 25 + 10));
  return Math.round(Math.min(100, skillScore + cgpaBonus));
}

// Browse job drives with real-time DBMS eligibility evaluation
router.get('/drives', (req, res) => {
  const student = db.prepare('SELECT * FROM students WHERE student_id = ?').get(req.user.user_id);
  if (!student) return res.status(404).json({ error: 'Student not found' });

  const drives = db
    .prepare(`
      SELECT jd.*, c.company_name, c.industry, c.hq_location, c.is_verified,
             sf.original_name AS jd_file_name,
             a.application_id, a.status AS my_application_status
      FROM job_drives jd
      JOIN companies c ON c.company_id = jd.company_id
      LEFT JOIN stored_files sf ON sf.file_id = jd.jd_file_id
      LEFT JOIN applications a ON a.drive_id = jd.drive_id AND a.student_id = ?
      WHERE c.is_verified = 1
      ORDER BY CASE jd.status WHEN 'open' THEN 1 WHEN 'upcoming' THEN 2 ELSE 3 END, jd.package_lpa DESC
    `)
    .all(req.user.user_id);

  const enriched = drives.map((drive) => {
    const eligibleDepts = db
      .prepare(`
        SELECT d.dept_id, d.dept_code, d.dept_name
        FROM drive_eligible_departments ded
        JOIN departments d ON d.dept_id = ded.dept_id
        WHERE ded.drive_id = ?
      `)
      .all(drive.drive_id);

    const requiredSkills = db
      .prepare(`
        SELECT sk.skill_id, sk.skill_name
        FROM drive_required_skills drs
        JOIN skills sk ON sk.skill_id = drs.skill_id
        WHERE drs.drive_id = ?
      `)
      .all(drive.drive_id);

    const deptAllowed = eligibleDepts.length === 0 || eligibleDepts.some((d) => d.dept_id === student.dept_id);
    const reasons = [];
    if (drive.status !== 'open') reasons.push(`Drive is ${drive.status}`);
    if (student.placement_status === 'opted_out') reasons.push('Student opted out of placements');
    if (!deptAllowed) reasons.push('Department not eligible');
    if (student.cgpa < drive.min_cgpa) reasons.push(`Requires CGPA >= ${drive.min_cgpa}`);
    if (student.active_backlogs > drive.max_backlogs) reasons.push(`Max ${drive.max_backlogs} active backlogs allowed`);

    return {
      ...drive,
      eligible_departments: eligibleDepts,
      required_skills: requiredSkills,
      is_eligible: reasons.length === 0,
      ineligibility_reasons: reasons,
      estimated_match_score: computeMatchScore(student.student_id, student.cgpa, drive.min_cgpa, drive.drive_id),
    };
  });

  res.json({ drives: enriched });
});

// Apply to a job drive (atomic transaction with DBMS eligibility checks)
router.post('/drives/:driveId/apply', (req, res) => {
  const driveId = Number(req.params.driveId);
  const { resume_file_id } = req.body || {};

  try {
    const application = withTransaction(() => {
      const student = db.prepare('SELECT * FROM students WHERE student_id = ?').get(req.user.user_id);
      const drive = db
        .prepare(`
          SELECT jd.*, c.is_verified
          FROM job_drives jd
          JOIN companies c ON c.company_id = jd.company_id
          WHERE jd.drive_id = ?
        `)
        .get(driveId);

      if (!drive) throw new Error('Job drive not found');
      if (!drive.is_verified) throw new Error('Company is not yet verified by TPO');
      if (drive.status !== 'open') throw new Error(`Drive is not open for applications (status: ${drive.status})`);
      if (student.placement_status === 'opted_out') throw new Error('Opted-out students cannot apply');

      const existing = db
        .prepare('SELECT application_id FROM applications WHERE drive_id = ? AND student_id = ?')
        .get(driveId, student.student_id);
      if (existing) throw new Error('You have already applied to this drive');

      const eligibleDepts = db
        .prepare('SELECT dept_id FROM drive_eligible_departments WHERE drive_id = ?')
        .all(driveId);
      if (eligibleDepts.length > 0 && !eligibleDepts.some((d) => d.dept_id === student.dept_id)) {
        throw new Error('Your department is not listed as eligible for this drive');
      }

      if (student.cgpa < drive.min_cgpa) {
        throw new Error(`CGPA (${student.cgpa}) is below minimum requirement (${drive.min_cgpa})`);
      }
      if (student.active_backlogs > drive.max_backlogs) {
        throw new Error(`Active backlogs (${student.active_backlogs}) exceed limit (${drive.max_backlogs})`);
      }

      const chosenResumeId = resume_file_id ? Number(resume_file_id) : student.default_resume_file_id;
      if (!chosenResumeId) {
        throw new Error('Please upload a resume in File Storage before applying');
      }

      const matchScore = computeMatchScore(student.student_id, student.cgpa, drive.min_cgpa, driveId);

      const info = db
        .prepare(`
          INSERT INTO applications (drive_id, student_id, resume_file_id, status, match_score)
          VALUES (?, ?, ?, 'applied', ?)
        `)
        .run(driveId, student.student_id, chosenResumeId, matchScore);

      return db.prepare('SELECT * FROM applications WHERE application_id = ?').get(Number(info.lastInsertRowid));
    });

    res.status(201).json({ application });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// View my applications, interview rounds, evaluations & offers
router.get('/applications', (req, res) => {
  const apps = db
    .prepare(`
      SELECT a.*, jd.job_title, jd.job_role_type, jd.package_lpa, jd.location, jd.drive_date,
             c.company_name, c.industry,
             sf.original_name AS resume_name,
             o.offer_id, o.offered_ctc_lpa, o.joining_date, o.acceptance_status,
             o.offer_letter_file_id, osf.original_name AS offer_letter_name
      FROM applications a
      JOIN job_drives jd ON jd.drive_id = a.drive_id
      JOIN companies c ON c.company_id = jd.company_id
      LEFT JOIN stored_files sf ON sf.file_id = a.resume_file_id
      LEFT JOIN offers o ON o.application_id = a.application_id
      LEFT JOIN stored_files osf ON osf.file_id = o.offer_letter_file_id
      WHERE a.student_id = ?
      ORDER BY a.applied_at DESC
    `)
    .all(req.user.user_id);

  const enriched = apps.map((app) => {
    const rounds = db
      .prepare(`
        SELECT ir.*, ie.score, ie.feedback, ie.result, ie.evaluated_at
        FROM interview_rounds ir
        LEFT JOIN interview_evaluations ie ON ie.round_id = ir.round_id AND ie.application_id = ?
        WHERE ir.drive_id = ?
        ORDER BY ir.round_number
      `)
      .all(app.application_id, app.drive_id);
    return { ...app, rounds };
  });

  res.json({ applications: enriched });
});

// Accept or decline an offer (triggers trg_offer_accepted_update_student on accept)
router.post('/offers/:offerId/respond', (req, res) => {
  const offerId = Number(req.params.offerId);
  const { decision } = req.body;
  if (!['accepted', 'declined'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be "accepted" or "declined"' });
  }

  try {
    const result = withTransaction(() => {
      const offer = db
        .prepare(`
          SELECT o.*, a.student_id
          FROM offers o
          JOIN applications a ON a.application_id = o.application_id
          WHERE o.offer_id = ?
        `)
        .get(offerId);

      if (!offer) throw new Error('Offer not found');
      if (offer.student_id !== req.user.user_id) throw new Error('Forbidden');
      if (offer.acceptance_status !== 'pending') {
        throw new Error(`Offer already ${offer.acceptance_status}`);
      }

      db.prepare(`
        UPDATE offers
        SET acceptance_status = ?, responded_at = datetime('now')
        WHERE offer_id = ?
      `).run(decision, offerId);

      if (decision === 'declined') {
        db.prepare(`
          UPDATE applications SET status = 'rejected' WHERE application_id = ?
        `).run(offer.application_id);
      }

      return db.prepare('SELECT * FROM offers WHERE offer_id = ?').get(offerId);
    });

    res.json({ offer: result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
