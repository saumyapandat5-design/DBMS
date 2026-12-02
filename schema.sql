-- ============================================================================
-- Smart College Placement & Recruitment Management System (PlaceSmart DBMS)
-- Normalized Relational Schema (3NF / BCNF), Constraints, Indexes, Views & Triggers
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Departments
CREATE TABLE IF NOT EXISTS departments (
    dept_id INTEGER PRIMARY KEY AUTOINCREMENT,
    dept_code TEXT NOT NULL UNIQUE,
    dept_name TEXT NOT NULL,
    hod_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Users (Unified Auth Identity for Student, Recruiter, TPO Admin)
CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('student', 'recruiter', 'tpo')),
    full_name TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Stored Files Registry (Centralized Metadata for File Storage Subsystem)
CREATE TABLE IF NOT EXISTS stored_files (
    file_id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_user_id INTEGER NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('resume', 'offer_letter', 'job_description', 'certificate', 'other')),
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL UNIQUE,
    storage_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
    sha256_checksum TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (owner_user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- 4. Students (1:1 Specialization of Users)
CREATE TABLE IF NOT EXISTS students (
    student_id INTEGER PRIMARY KEY,
    roll_number TEXT NOT NULL UNIQUE,
    dept_id INTEGER NOT NULL,
    batch_year INTEGER NOT NULL CHECK (batch_year BETWEEN 2020 AND 2035),
    cgpa REAL NOT NULL CHECK (cgpa >= 0.0 AND cgpa <= 10.0),
    active_backlogs INTEGER NOT NULL DEFAULT 0 CHECK (active_backlogs >= 0),
    tenth_percent REAL NOT NULL CHECK (tenth_percent >= 0.0 AND tenth_percent <= 100.0),
    twelfth_percent REAL NOT NULL CHECK (twelfth_percent >= 0.0 AND twelfth_percent <= 100.0),
    phone TEXT,
    skills_summary TEXT DEFAULT '',
    placement_status TEXT NOT NULL DEFAULT 'unplaced' CHECK (placement_status IN ('unplaced', 'placed', 'opted_out')),
    default_resume_file_id INTEGER,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (dept_id) REFERENCES departments(dept_id) ON DELETE RESTRICT,
    FOREIGN KEY (default_resume_file_id) REFERENCES stored_files(file_id) ON DELETE SET NULL
);

-- 5. Skills Catalog
CREATE TABLE IF NOT EXISTS skills (
    skill_id INTEGER PRIMARY KEY AUTOINCREMENT,
    skill_name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    category TEXT NOT NULL DEFAULT 'Technical'
);

-- 6. Student Skills (M:N Junction)
CREATE TABLE IF NOT EXISTS student_skills (
    student_id INTEGER NOT NULL,
    skill_id INTEGER NOT NULL,
    proficiency TEXT NOT NULL DEFAULT 'intermediate' CHECK (proficiency IN ('beginner', 'intermediate', 'advanced')),
    PRIMARY KEY (student_id, skill_id),
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE,
    FOREIGN KEY (skill_id) REFERENCES skills(skill_id) ON DELETE CASCADE
);

-- 7. Companies
CREATE TABLE IF NOT EXISTS companies (
    company_id INTEGER PRIMARY KEY AUTOINCREMENT,
    recruiter_user_id INTEGER NOT NULL,
    company_name TEXT NOT NULL UNIQUE,
    industry TEXT NOT NULL,
    website TEXT,
    hq_location TEXT NOT NULL,
    hr_contact_email TEXT NOT NULL,
    is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (recruiter_user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- 8. Job Drives
CREATE TABLE IF NOT EXISTS job_drives (
    drive_id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL,
    job_title TEXT NOT NULL,
    job_role_type TEXT NOT NULL CHECK (job_role_type IN ('Full-Time', 'Internship', 'PPO')),
    package_lpa REAL NOT NULL CHECK (package_lpa > 0),
    stipend_monthly INTEGER DEFAULT 0 CHECK (stipend_monthly >= 0),
    location TEXT NOT NULL,
    min_cgpa REAL NOT NULL DEFAULT 6.0 CHECK (min_cgpa >= 0.0 AND min_cgpa <= 10.0),
    max_backlogs INTEGER NOT NULL DEFAULT 0 CHECK (max_backlogs >= 0),
    application_deadline TEXT NOT NULL,
    drive_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('upcoming', 'open', 'closed', 'completed')),
    jd_file_id INTEGER,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (jd_file_id) REFERENCES stored_files(file_id) ON DELETE SET NULL
);

-- 9. Drive Eligible Departments (M:N Junction)
CREATE TABLE IF NOT EXISTS drive_eligible_departments (
    drive_id INTEGER NOT NULL,
    dept_id INTEGER NOT NULL,
    PRIMARY KEY (drive_id, dept_id),
    FOREIGN KEY (drive_id) REFERENCES job_drives(drive_id) ON DELETE CASCADE,
    FOREIGN KEY (dept_id) REFERENCES departments(dept_id) ON DELETE CASCADE
);

-- 10. Drive Required Skills (M:N Junction)
CREATE TABLE IF NOT EXISTS drive_required_skills (
    drive_id INTEGER NOT NULL,
    skill_id INTEGER NOT NULL,
    PRIMARY KEY (drive_id, skill_id),
    FOREIGN KEY (drive_id) REFERENCES job_drives(drive_id) ON DELETE CASCADE,
    FOREIGN KEY (skill_id) REFERENCES skills(skill_id) ON DELETE CASCADE
);

-- 11. Applications (Student <-> Job Drive with Unique Constraint)
CREATE TABLE IF NOT EXISTS applications (
    application_id INTEGER PRIMARY KEY AUTOINCREMENT,
    drive_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    resume_file_id INTEGER,
    status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'shortlisted', 'interviewing', 'offered', 'accepted', 'rejected', 'withdrawn')),
    match_score REAL NOT NULL DEFAULT 0.0 CHECK (match_score >= 0.0 AND match_score <= 100.0),
    applied_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (drive_id, student_id),
    FOREIGN KEY (drive_id) REFERENCES job_drives(drive_id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE,
    FOREIGN KEY (resume_file_id) REFERENCES stored_files(file_id) ON DELETE SET NULL
);

-- 12. Interview Rounds
CREATE TABLE IF NOT EXISTS interview_rounds (
    round_id INTEGER PRIMARY KEY AUTOINCREMENT,
    drive_id INTEGER NOT NULL,
    round_number INTEGER NOT NULL CHECK (round_number >= 1),
    round_name TEXT NOT NULL,
    round_type TEXT NOT NULL CHECK (round_type IN ('Aptitude', 'Coding', 'Technical', 'HR', 'GD')),
    scheduled_at TEXT NOT NULL,
    venue_or_link TEXT NOT NULL,
    UNIQUE (drive_id, round_number),
    FOREIGN KEY (drive_id) REFERENCES job_drives(drive_id) ON DELETE CASCADE
);

-- 13. Interview Evaluations
CREATE TABLE IF NOT EXISTS interview_evaluations (
    eval_id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    round_id INTEGER NOT NULL,
    score REAL CHECK (score >= 0.0 AND score <= 100.0),
    feedback TEXT DEFAULT '',
    result TEXT NOT NULL DEFAULT 'pending' CHECK (result IN ('pending', 'passed', 'failed')),
    evaluated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (application_id, round_id),
    FOREIGN KEY (application_id) REFERENCES applications(application_id) ON DELETE CASCADE,
    FOREIGN KEY (round_id) REFERENCES interview_rounds(round_id) ON DELETE CASCADE
);

-- 14. Offers (1:1 Optional with Applications)
CREATE TABLE IF NOT EXISTS offers (
    offer_id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL UNIQUE,
    offered_ctc_lpa REAL NOT NULL CHECK (offered_ctc_lpa > 0),
    joining_date TEXT NOT NULL,
    offer_letter_file_id INTEGER,
    acceptance_status TEXT NOT NULL DEFAULT 'pending' CHECK (acceptance_status IN ('pending', 'accepted', 'declined')),
    issued_at TEXT NOT NULL DEFAULT (datetime('now')),
    responded_at TEXT,
    FOREIGN KEY (application_id) REFERENCES applications(application_id) ON DELETE CASCADE,
    FOREIGN KEY (offer_letter_file_id) REFERENCES stored_files(file_id) ON DELETE SET NULL
);

-- 15. Audit Logs (Populated by Triggers & Critical Transactions)
CREATE TABLE IF NOT EXISTS audit_logs (
    log_id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    actor_user_id INTEGER,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- INDEXES FOR QUERY PERFORMANCE
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_students_dept_cgpa ON students(dept_id, cgpa DESC);
CREATE INDEX IF NOT EXISTS idx_students_status ON students(placement_status);
CREATE INDEX IF NOT EXISTS idx_drives_status_cgpa ON job_drives(status, min_cgpa);
CREATE INDEX IF NOT EXISTS idx_applications_student ON applications(student_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_drive ON applications(drive_id, status);
CREATE INDEX IF NOT EXISTS idx_stored_files_owner ON stored_files(owner_user_id, category);
CREATE INDEX IF NOT EXISTS idx_audit_logs_table ON audit_logs(table_name, created_at DESC);

-- ============================================================================
-- VIEWS (ANALYTICAL & REPORTING ABSTRACTION)
-- ============================================================================
CREATE VIEW IF NOT EXISTS v_student_placement_summary AS
SELECT
    s.student_id,
    u.full_name,
    u.email,
    s.roll_number,
    d.dept_code,
    d.dept_name,
    s.batch_year,
    s.cgpa,
    s.active_backlogs,
    s.placement_status,
    s.default_resume_file_id,
    COUNT(DISTINCT a.application_id) AS total_applications,
    MAX(CASE WHEN o.acceptance_status = 'accepted' THEN c.company_name END) AS placed_company,
    MAX(CASE WHEN o.acceptance_status = 'accepted' THEN o.offered_ctc_lpa END) AS accepted_ctc_lpa
FROM students s
JOIN users u ON u.user_id = s.student_id
JOIN departments d ON d.dept_id = s.dept_id
LEFT JOIN applications a ON a.student_id = s.student_id
LEFT JOIN offers o ON o.application_id = a.application_id
LEFT JOIN job_drives jd ON jd.drive_id = a.drive_id
LEFT JOIN companies c ON c.company_id = jd.company_id
GROUP BY s.student_id;

CREATE VIEW IF NOT EXISTS v_drive_analytics AS
SELECT
    jd.drive_id,
    c.company_id,
    c.company_name,
    c.is_verified,
    jd.job_title,
    jd.job_role_type,
    jd.package_lpa,
    jd.min_cgpa,
    jd.max_backlogs,
    jd.status,
    jd.drive_date,
    jd.application_deadline,
    COUNT(DISTINCT a.application_id) AS total_applicants,
    SUM(CASE WHEN a.status = 'shortlisted' THEN 1 ELSE 0 END) AS shortlisted_count,
    SUM(CASE WHEN a.status = 'interviewing' THEN 1 ELSE 0 END) AS interviewing_count,
    SUM(CASE WHEN a.status IN ('offered', 'accepted') THEN 1 ELSE 0 END) AS offered_count,
    SUM(CASE WHEN o.acceptance_status = 'accepted' THEN 1 ELSE 0 END) AS accepted_count,
    ROUND(AVG(a.match_score), 1) AS avg_match_score
FROM job_drives jd
JOIN companies c ON c.company_id = jd.company_id
LEFT JOIN applications a ON a.drive_id = jd.drive_id
LEFT JOIN offers o ON o.application_id = a.application_id
GROUP BY jd.drive_id;

CREATE VIEW IF NOT EXISTS v_department_placement_stats AS
SELECT
    d.dept_id,
    d.dept_code,
    d.dept_name,
    COUNT(DISTINCT s.student_id) AS total_students,
    SUM(CASE WHEN s.placement_status = 'placed' THEN 1 ELSE 0 END) AS placed_students,
    ROUND(
        CASE WHEN COUNT(DISTINCT s.student_id) > 0
             THEN (SUM(CASE WHEN s.placement_status = 'placed' THEN 1.0 ELSE 0.0 END) * 100.0) / COUNT(DISTINCT s.student_id)
             ELSE 0.0
        END, 1
    ) AS placement_percentage,
    ROUND(AVG(CASE WHEN o.acceptance_status = 'accepted' THEN o.offered_ctc_lpa END), 2) AS avg_ctc_lpa,
    MAX(CASE WHEN o.acceptance_status = 'accepted' THEN o.offered_ctc_lpa END) AS highest_ctc_lpa
FROM departments d
LEFT JOIN students s ON s.dept_id = d.dept_id
LEFT JOIN applications a ON a.student_id = s.student_id
LEFT JOIN offers o ON o.application_id = a.application_id
GROUP BY d.dept_id;

-- ============================================================================
-- TRIGGERS (AUTOMATED INTEGRITY & AUDIT TRAIL)
-- ============================================================================
CREATE TRIGGER IF NOT EXISTS trg_application_audit_insert
AFTER INSERT ON applications
BEGIN
    INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
    VALUES (
        'applications',
        NEW.application_id,
        'INSERT',
        NEW.student_id,
        'Student #' || NEW.student_id || ' applied to Drive #' || NEW.drive_id || ' (match=' || NEW.match_score || '%)'
    );
END;

CREATE TRIGGER IF NOT EXISTS trg_application_status_audit
AFTER UPDATE OF status ON applications
WHEN OLD.status != NEW.status
BEGIN
    UPDATE applications SET updated_at = datetime('now') WHERE application_id = NEW.application_id;
    INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
    VALUES (
        'applications',
        NEW.application_id,
        'STATUS_CHANGE',
        NULL,
        'Application #' || NEW.application_id || ' transitioned from ' || OLD.status || ' -> ' || NEW.status
    );
END;

CREATE TRIGGER IF NOT EXISTS trg_offer_accepted_update_student
AFTER UPDATE OF acceptance_status ON offers
WHEN NEW.acceptance_status = 'accepted' AND OLD.acceptance_status != 'accepted'
BEGIN
    UPDATE applications
    SET status = 'accepted', updated_at = datetime('now')
    WHERE application_id = NEW.application_id;

    UPDATE students
    SET placement_status = 'placed', updated_at = datetime('now')
    WHERE student_id = (SELECT student_id FROM applications WHERE application_id = NEW.application_id);

    INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
    VALUES (
        'offers',
        NEW.offer_id,
        'OFFER_ACCEPTED',
        (SELECT student_id FROM applications WHERE application_id = NEW.application_id),
        'Offer #' || NEW.offer_id || ' accepted at ' || NEW.offered_ctc_lpa || ' LPA'
    );
END;

CREATE TRIGGER IF NOT EXISTS trg_student_updated_at
AFTER UPDATE OF cgpa, active_backlogs, skills_summary, default_resume_file_id ON students
BEGIN
    UPDATE students SET updated_at = datetime('now') WHERE student_id = NEW.student_id;
END;
