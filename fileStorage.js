import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { db, withTransaction } from '../db/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const STORAGE_ROOT = path.resolve(__dirname, '../../storage');

const CATEGORY_DIRS = {
  resume: 'resumes',
  offer_letter: 'offer_letters',
  job_description: 'jd_docs',
  certificate: 'certificates',
  other: 'other',
};

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'text/plain',
]);

for (const sub of Object.values(CATEGORY_DIRS)) {
  fs.mkdirSync(path.join(STORAGE_ROOT, sub), { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const category = CATEGORY_DIRS[req.body?.category] ? req.body.category : 'other';
    const targetDir = path.join(STORAGE_ROOT, CATEGORY_DIRS[category]);
    fs.mkdirSync(targetDir, { recursive: true });
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const uniqueId = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `${uniqueId}${ext}`);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB limit
  },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}. Allowed: PDF, DOC, DOCX, PNG, JPG, TXT.`));
    }
  },
});

export function computeSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const buffer = fs.readFileSync(filePath);
  hash.update(buffer);
  return hash.digest('hex');
}

export function registerStoredFile({ ownerUserId, category, file }) {
  const safeCategory = CATEGORY_DIRS[category] ? category : 'other';
  const relativePath = path.relative(STORAGE_ROOT, file.path).replaceAll('\\', '/');
  const checksum = computeSha256(file.path);

  return withTransaction(() => {
    const stmt = db.prepare(`
      INSERT INTO stored_files (
        owner_user_id, category, original_name, stored_name,
        storage_path, mime_type, file_size_bytes, sha256_checksum
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      ownerUserId,
      safeCategory,
      file.originalname,
      file.filename,
      relativePath,
      file.mimetype,
      file.size,
      checksum
    );

    const fileId = Number(info.lastInsertRowid);

    db.prepare(`
      INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
      VALUES ('stored_files', ?, 'UPLOAD', ?, ?)
    `).run(fileId, ownerUserId, `Uploaded ${safeCategory}: ${file.originalname} (${file.size} bytes)`);

    return db.prepare('SELECT * FROM stored_files WHERE file_id = ?').get(fileId);
  });
}

export function createSamplePdfFile({ ownerUserId, category, filename, title, lines }) {
  const safeCategory = CATEGORY_DIRS[category] ? category : 'other';
  const targetDir = path.join(STORAGE_ROOT, CATEGORY_DIRS[safeCategory]);
  fs.mkdirSync(targetDir, { recursive: true });
  const storedName = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}-${filename}`;
  const fullPath = path.join(targetDir, storedName);

  // Generate a minimal valid PDF 1.4 document with readable text
  const escapedLines = [title, ...lines].map((l) =>
    String(l).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  );
  const textCommands = escapedLines
    .map((line, idx) => `BT /F1 ${idx === 0 ? 15 : 11} Tf 50 ${760 - idx * 22} Td (${line}) Tj ET`)
    .join('\n');

  const streamContent = `${textCommands}\n`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf-8')} >> stream\n${streamContent}endstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf-8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf-8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  fs.writeFileSync(fullPath, pdf, 'utf-8');
  const stats = fs.statSync(fullPath);
  const relativePath = path.relative(STORAGE_ROOT, fullPath).replaceAll('\\', '/');
  const checksum = computeSha256(fullPath);

  const info = db.prepare(`
    INSERT INTO stored_files (
      owner_user_id, category, original_name, stored_name,
      storage_path, mime_type, file_size_bytes, sha256_checksum
    ) VALUES (?, ?, ?, ?, ?, 'application/pdf', ?, ?)
  `).run(ownerUserId, safeCategory, filename, storedName, relativePath, stats.size, checksum);

  return Number(info.lastInsertRowid);
}

export function resolveStoredFilePath(storagePath) {
  const resolved = path.resolve(STORAGE_ROOT, storagePath);
  if (!resolved.startsWith(STORAGE_ROOT)) {
    throw new Error('Invalid storage path traversal detected');
  }
  return resolved;
}

export function deleteStoredFileById(fileId, actorUserId) {
  const record = db.prepare('SELECT * FROM stored_files WHERE file_id = ?').get(fileId);
  if (!record) return null;

  withTransaction(() => {
    db.prepare('DELETE FROM stored_files WHERE file_id = ?').run(fileId);
    db.prepare(`
      INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
      VALUES ('stored_files', ?, 'DELETE', ?, ?)
    `).run(fileId, actorUserId, `Deleted file ${record.original_name}`);
  });

  const absPath = resolveStoredFilePath(record.storage_path);
  if (fs.existsSync(absPath)) {
    fs.unlinkSync(absPath);
  }
  return record;
}
