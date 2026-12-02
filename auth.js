import express from 'express';
import bcrypt from 'bcryptjs';
import { db, withTransaction } from '../db/database.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = express.Router();

// Register a Student or Recruiter account
router.post('/register', (req, res) => {
  try {
    const { email, password, full_name, role } = req.body;
    if (!email || !password || !full_name || !role) {
      return res.status(400).json({ error: 'email, password, full_name, and role are required' });
    }
    if (!['student', 'recruiter'].includes(role)) {
      return res.status(400).json({ error: 'Public registration is only allowed for student or recruiter' });
    }

    const existing = db.prepare('SELECT user_id FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    const createdUser = withTransaction(() => {
      const info = db
        .prepare('INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, ?, ?)')
        .run(email.trim().toLowerCase(), passwordHash, role, full_name.trim());
      const userId = Number(info.lastInsertRowid);

      if (role === 'student') {
        const {
          roll_number,
          dept_id = 1,
          batch_year = 2026,
          cgpa = 7.5,
          active_backlogs = 0,
          tenth_percent = 85.0,
          twelfth_percent = 85.0,
          phone = '',
        } = req.body;

        if (!roll_number) {
          throw new Error('roll_number is required for student registration');
        }

        db.prepare(`
          INSERT INTO students (
            student_id, roll_number, dept_id, batch_year, cgpa,
            active_backlogs, tenth_percent, twelfth_percent, phone
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          userId,
          roll_number.trim().toUpperCase(),
          Number(dept_id),
          Number(batch_year),
          Number(cgpa),
          Number(active_backlogs),
          Number(tenth_percent),
          Number(twelfth_percent),
          phone
        );
      } else if (role === 'recruiter') {
        const {
          company_name,
          industry = 'Technology',
          website = '',
          hq_location = 'Bengaluru',
          hr_contact_email = email,
        } = req.body;

        if (!company_name) {
          throw new Error('company_name is required for recruiter registration');
        }

        db.prepare(`
          INSERT INTO companies (
            recruiter_user_id, company_name, industry, website, hq_location, hr_contact_email, is_verified
          ) VALUES (?, ?, ?, ?, ?, ?, 0)
        `).run(userId, company_name.trim(), industry, website, hq_location, hr_contact_email);
      }

      db.prepare(`
        INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
        VALUES ('users', ?, 'REGISTER', ?, ?)
      `).run(userId, userId, `New ${role} registered: ${email}`);

      return db.prepare('SELECT user_id, email, role, full_name, is_active, created_at FROM users WHERE user_id = ?').get(userId);
    });

    const token = signToken(createdUser);
    res.status(201).json({ token, user: createdUser });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Registration failed' });
  }
});

// Login
router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (!user.is_active) {
    return res.status(403).json({ error: 'Account is deactivated' });
  }

  const safeUser = {
    user_id: user.user_id,
    email: user.email,
    role: user.role,
    full_name: user.full_name,
    created_at: user.created_at,
  };
  const token = signToken(safeUser);
  res.json({ token, user: safeUser });
});

// Current User Profile
router.get('/me', requireAuth, (req, res) => {
  const user = db
    .prepare('SELECT user_id, email, role, full_name, is_active, created_at FROM users WHERE user_id = ?')
    .get(req.user.user_id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  let profile = null;
  if (user.role === 'student') {
    profile = db
      .prepare(`
        SELECT s.*, d.dept_code, d.dept_name
        FROM students s
        JOIN departments d ON d.dept_id = s.dept_id
        WHERE s.student_id = ?
      `)
      .get(user.user_id);
  } else if (user.role === 'recruiter') {
    profile = db.prepare('SELECT * FROM companies WHERE recruiter_user_id = ?').get(user.user_id);
  }

  res.json({ user, profile });
});

export default router;
