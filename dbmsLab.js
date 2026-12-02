import express from 'express';
import { db } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

const PRESET_QUERIES = [
  {
    id: 'dept-stats',
    title: 'Department Placement Rate & CTC (SQL View)',
    description: 'Queries v_department_placement_stats aggregating GROUP BY across departments, students, applications & offers.',
    sql: 'SELECT * FROM v_department_placement_stats ORDER BY placement_percentage DESC;',
  },
  {
    id: 'drive-funnel',
    title: 'Recruitment Funnel per Drive (SQL View)',
    description: 'Uses v_drive_analytics to inspect applicant conversion from applied -> shortlisted -> offered -> accepted.',
    sql: 'SELECT company_name, job_title, package_lpa, total_applicants, shortlisted_count, offered_count, accepted_count, avg_match_score FROM v_drive_analytics ORDER BY package_lpa DESC;',
  },
  {
    id: 'skill-demand',
    title: 'Most In-Demand Skills vs Student Supply',
    description: 'Multi-table JOIN comparing how many drives require each skill vs how many students possess it.',
    sql: `SELECT sk.skill_name,
       COUNT(DISTINCT drs.drive_id) AS drives_requiring,
       COUNT(DISTINCT ss.student_id) AS students_possessing
FROM skills sk
LEFT JOIN drive_required_skills drs ON drs.skill_id = sk.skill_id
LEFT JOIN student_skills ss ON ss.skill_id = sk.skill_id
GROUP BY sk.skill_id
ORDER BY drives_requiring DESC, students_possessing DESC;`,
  },
  {
    id: 'unplaced-top',
    title: 'High-CGPA Unplaced Students (Subquery + Ranking)',
    description: 'Finds unplaced students with CGPA >= 8.0 and counts their active applications.',
    sql: `SELECT u.full_name, s.roll_number, d.dept_code, s.cgpa,
       (SELECT COUNT(*) FROM applications a WHERE a.student_id = s.student_id) AS apps_submitted
FROM students s
JOIN users u ON u.user_id = s.student_id
JOIN departments d ON d.dept_id = s.dept_id
WHERE s.placement_status = 'unplaced' AND s.cgpa >= 8.0
ORDER BY s.cgpa DESC;`,
  },
  {
    id: 'storage-audit',
    title: 'File Storage Inventory by Category',
    description: 'Aggregates stored_files metadata table showing file count and total KB per category.',
    sql: `SELECT category,
       COUNT(*) AS file_count,
       ROUND(SUM(file_size_bytes) / 1024.0, 2) AS total_kb
FROM stored_files
GROUP BY category
ORDER BY file_count DESC;`,
  },
  {
    id: 'trigger-audit',
    title: 'Recent Trigger & Transaction Audit Trail',
    description: 'Reads audit_logs populated automatically by SQLite AFTER INSERT / AFTER UPDATE triggers.',
    sql: 'SELECT log_id, table_name, action, details, created_at FROM audit_logs ORDER BY log_id DESC LIMIT 20;',
  },
];

// Inspect DBMS Schema, Foreign Keys, Indexes, Views & Triggers
router.get('/schema', (req, res) => {
  const objects = db
    .prepare(`
      SELECT type, name, tbl_name, sql
      FROM sqlite_master
      WHERE name NOT LIKE 'sqlite_%'
      ORDER BY CASE type WHEN 'table' THEN 1 WHEN 'view' THEN 2 WHEN 'trigger' THEN 3 WHEN 'index' THEN 4 ELSE 5 END, name
    `)
    .all();

  const tables = objects
    .filter((o) => o.type === 'table')
    .map((t) => {
      const columns = db.prepare(`PRAGMA table_info("${t.name}")`).all();
      const foreignKeys = db.prepare(`PRAGMA foreign_key_list("${t.name}")`).all();
      const rowCountObj = db.prepare(`SELECT COUNT(*) AS cnt FROM "${t.name}"`).get();
      return {
        name: t.name,
        row_count: rowCountObj?.cnt || 0,
        columns,
        foreign_keys: foreignKeys,
      };
    });

  const views = objects.filter((o) => o.type === 'view');
  const triggers = objects.filter((o) => o.type === 'trigger');
  const indexes = objects.filter((o) => o.type === 'index');

  res.json({ tables, views, triggers, indexes, presets: PRESET_QUERIES });
});

// Execute safe read-only SQL query (SELECT / WITH / EXPLAIN / PRAGMA)
router.post('/query', (req, res) => {
  const rawSql = String(req.body?.sql || '').trim();
  if (!rawSql) {
    return res.status(400).json({ error: 'SQL query is required' });
  }

  // Strip leading comments and enforce single read-only statement
  const cleaned = rawSql.replace(/^(--[^\n]*\n|\s)+/, '');
  const upper = cleaned.toUpperCase();
  const allowedPrefix =
    upper.startsWith('SELECT') ||
    upper.startsWith('WITH') ||
    upper.startsWith('EXPLAIN') ||
    upper.startsWith('PRAGMA');

  if (!allowedPrefix) {
    return res.status(403).json({
      error: 'Only read-only queries (SELECT, WITH, EXPLAIN, PRAGMA) are allowed in the DBMS Inspector',
    });
  }

  // Disallow multi-statement injection via semicolon followed by non-whitespace
  const withoutTrailingSemicolon = cleaned.replace(/;+\s*$/, '');
  if (withoutTrailingSemicolon.includes(';')) {
    return res.status(403).json({ error: 'Multiple SQL statements are not allowed in a single execution' });
  }

  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|DETACH|VACUUM)\b/i;
  if (forbidden.test(withoutTrailingSemicolon)) {
    return res.status(403).json({ error: 'Write/DDL statements are blocked in the read-only SQL Inspector' });
  }

  try {
    const start = performance.now();
    const rows = db.prepare(withoutTrailingSemicolon).all();
    const durationMs = Number((performance.now() - start).toFixed(2));
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    res.json({ columns, rows: rows.slice(0, 200), rowCount: rows.length, durationMs });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
