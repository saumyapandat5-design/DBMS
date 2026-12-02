import express from 'express';
import fs from 'node:fs';
import { db } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import {
  deleteStoredFileById,
  registerStoredFile,
  resolveStoredFilePath,
  uploadMiddleware,
} from '../services/fileStorage.js';

const router = express.Router();

// List files accessible to the current user (TPO sees all, others see their own + public JDs + their offers)
router.get('/', requireAuth, (req, res) => {
  const { category } = req.query;
  const params = [];
  let whereClause = '';

  if (req.user.role === 'tpo') {
    if (category) {
      whereClause = 'WHERE sf.category = ?';
      params.push(category);
    }
  } else {
    whereClause = `
      WHERE (
        sf.owner_user_id = ?
        OR sf.category = 'job_description'
        OR sf.file_id IN (
          SELECT o.offer_letter_file_id
          FROM offers o
          JOIN applications a ON a.application_id = o.application_id
          WHERE a.student_id = ? AND o.offer_letter_file_id IS NOT NULL
        )
        OR sf.file_id IN (
          SELECT a.resume_file_id
          FROM applications a
          JOIN job_drives jd ON jd.drive_id = a.drive_id
          JOIN companies c ON c.company_id = jd.company_id
          WHERE c.recruiter_user_id = ? AND a.resume_file_id IS NOT NULL
        )
      )
    `;
    params.push(req.user.user_id, req.user.user_id, req.user.user_id);
    if (category) {
      whereClause += ' AND sf.category = ?';
      params.push(category);
    }
  }

  const files = db
    .prepare(`
      SELECT sf.*, u.full_name AS owner_name, u.role AS owner_role
      FROM stored_files sf
      JOIN users u ON u.user_id = sf.owner_user_id
      ${whereClause}
      ORDER BY sf.uploaded_at DESC, sf.file_id DESC
    `)
    .all(...params);

  res.json({ files });
});

// Upload a file into categorized disk storage + DBMS metadata registry
router.post('/upload', requireAuth, (req, res) => {
  uploadMiddleware.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload error' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file attached in multipart field "file"' });
    }

    try {
      const category = req.body.category || 'other';
      const stored = registerStoredFile({
        ownerUserId: req.user.user_id,
        category,
        file: req.file,
      });

      // Optionally set as student's default resume when requested
      if (req.user.role === 'student' && category === 'resume' && req.body.set_as_default !== 'false') {
        db.prepare('UPDATE students SET default_resume_file_id = ? WHERE student_id = ?').run(
          stored.file_id,
          req.user.user_id
        );
      }

      res.status(201).json({ file: stored });
    } catch (dbErr) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      res.status(500).json({ error: dbErr.message });
    }
  });
});

function canAccessFile(user, fileRow) {
  if (!fileRow) return false;
  if (user.role === 'tpo') return true;
  if (fileRow.owner_user_id === user.user_id) return true;
  if (fileRow.category === 'job_description') return true;

  // Student viewing offer letter issued to them
  if (user.role === 'student' && fileRow.category === 'offer_letter') {
    const match = db
      .prepare(`
        SELECT 1 FROM offers o
        JOIN applications a ON a.application_id = o.application_id
        WHERE o.offer_letter_file_id = ? AND a.student_id = ?
      `)
      .get(fileRow.file_id, user.user_id);
    if (match) return true;
  }

  // Recruiter viewing resume attached to an application for their company's drive
  if (user.role === 'recruiter' && fileRow.category === 'resume') {
    const match = db
      .prepare(`
        SELECT 1 FROM applications a
        JOIN job_drives jd ON jd.drive_id = a.drive_id
        JOIN companies c ON c.company_id = jd.company_id
        WHERE (a.resume_file_id = ? OR a.student_id IN (
          SELECT s.student_id FROM students s WHERE s.default_resume_file_id = ?
        ))
        AND c.recruiter_user_id = ?
      `)
      .get(fileRow.file_id, fileRow.file_id, user.user_id);
    if (match) return true;
  }

  return false;
}

// Inline view or attachment download
router.get('/:id/view', requireAuth, (req, res) => serveFile(req, res, 'inline'));
router.get('/:id/download', requireAuth, (req, res) => serveFile(req, res, 'attachment'));

function serveFile(req, res, disposition) {
  const fileRow = db.prepare('SELECT * FROM stored_files WHERE file_id = ?').get(Number(req.params.id));
  if (!fileRow) {
    return res.status(404).json({ error: 'File metadata not found' });
  }
  if (!canAccessFile(req.user, fileRow)) {
    return res.status(403).json({ error: 'Forbidden: you do not have access to this file' });
  }

  const absPath = resolveStoredFilePath(fileRow.storage_path);
  if (!fs.existsSync(absPath)) {
    return res.status(404).json({ error: 'Physical file missing from storage volume' });
  }

  res.setHeader('Content-Type', fileRow.mime_type);
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${encodeURIComponent(fileRow.original_name)}"`
  );
  res.sendFile(absPath);
}

// Delete file (owner or TPO)
router.delete('/:id', requireAuth, (req, res) => {
  const fileId = Number(req.params.id);
  const fileRow = db.prepare('SELECT * FROM stored_files WHERE file_id = ?').get(fileId);
  if (!fileRow) return res.status(404).json({ error: 'File not found' });

  if (req.user.role !== 'tpo' && fileRow.owner_user_id !== req.user.user_id) {
    return res.status(403).json({ error: 'Forbidden: only the file owner or TPO can delete this file' });
  }

  const deleted = deleteStoredFileById(fileId, req.user.user_id);
  res.json({ deleted });
});

export default router;
