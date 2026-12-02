import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { db, getDbPath } from './db/database.js';
import { seedDatabaseIfEmpty } from './db/seed.js';
import authRoutes from './routes/auth.js';
import fileRoutes from './routes/files.js';
import studentRoutes from './routes/students.js';
import recruiterRoutes from './routes/recruiters.js';
import tpoRoutes from './routes/tpo.js';
import dbmsLabRoutes from './routes/dbmsLab.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Initialize schema and seed realistic capstone dataset on first boot
const seeded = seedDatabaseIfEmpty();
console.log(`[PlaceSmart DBMS] SQLite DB ready at ${getDbPath()} (seeded=${seeded})`);

// Public metadata endpoints for registration & filters
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', database: 'sqlite', timestamp: new Date().toISOString() });
});

app.get('/api/meta', (req, res) => {
  const departments = db.prepare('SELECT * FROM departments ORDER BY dept_code').all();
  const skills = db.prepare('SELECT * FROM skills ORDER BY skill_name').all();
  res.json({ departments, skills });
});

// Core API Routes
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/recruiters', recruiterRoutes);
app.use('/api/tpo', tpoRoutes);
app.use('/api/dbms', dbmsLabRoutes);

// Serve built frontend in production if present
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(frontendDist, 'index.html'));
    } else {
      res.status(404).json({ error: 'API route not found' });
    }
  });
}

app.use((err, req, res, _next) => {
  console.error('[Unhandled Error]', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`[PlaceSmart DBMS] Server running at http://localhost:${PORT}`);
});
