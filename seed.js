import bcrypt from 'bcryptjs';
import { db, initSchema, withTransaction } from './database.js';
import { createSamplePdfFile } from '../services/fileStorage.js';

export function seedDatabaseIfEmpty() {
  initSchema();

  const existingUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (existingUsers.cnt > 0) {
    return false;
  }

  const hash = (pw) => bcrypt.hashSync(pw, 10);

  withTransaction(() => {
    // 1. Departments
    const deptData = [
      ['CSE', 'Computer Science & Engineering', 'Dr. A. K. Sharma'],
      ['IT', 'Information Technology', 'Dr. Meera Nair'],
      ['ECE', 'Electronics & Communication Engineering', 'Dr. R. Subramanian'],
      ['ME', 'Mechanical Engineering', 'Dr. Vikram Deshmukh'],
    ];
    const insDept = db.prepare('INSERT INTO departments (dept_code, dept_name, hod_name) VALUES (?, ?, ?)');
    const deptIds = {};
    for (const [code, name, hod] of deptData) {
      const info = insDept.run(code, name, hod);
      deptIds[code] = Number(info.lastInsertRowid);
    }

    // 2. Skills
    const skillData = [
      ['SQL & DBMS', 'Database'],
      ['React', 'Frontend'],
      ['Node.js', 'Backend'],
      ['Python', 'Programming'],
      ['Java', 'Programming'],
      ['System Design', 'Architecture'],
      ['Machine Learning', 'AI/ML'],
      ['Docker & Cloud', 'DevOps'],
      ['C++ / DSA', 'Programming'],
      ['Embedded C', 'Hardware'],
    ];
    const insSkill = db.prepare('INSERT INTO skills (skill_name, category) VALUES (?, ?)');
    const skillIds = {};
    for (const [sName, sCat] of skillData) {
      const info = insSkill.run(sName, sCat);
      skillIds[sName] = Number(info.lastInsertRowid);
    }

    // 3. TPO Admin User
    const insUser = db.prepare('INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, ?, ?)');
    const tpoId = Number(insUser.run('tpo@college.edu', hash('password123'), 'tpo', 'Prof. Rajeshwari Verma (TPO)').lastInsertRowid);

    // 4. Recruiters & Companies
    const rec1Id = Number(insUser.run('hr@cloudscale.io', hash('password123'), 'recruiter', 'Ananya Kapoor').lastInsertRowid);
    const rec2Id = Number(insUser.run('talent@finpulse.in', hash('password123'), 'recruiter', 'Siddharth Malhotra').lastInsertRowid);
    const rec3Id = Number(insUser.run('careers@neuratech.ai', hash('password123'), 'recruiter', 'Priya Iyer').lastInsertRowid);

    const insComp = db.prepare(`
      INSERT INTO companies (recruiter_user_id, company_name, industry, website, hq_location, hr_contact_email, is_verified)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const comp1Id = Number(insComp.run(rec1Id, 'CloudScale Systems', 'Cloud Infrastructure', 'https://cloudscale.io', 'Bengaluru', 'hr@cloudscale.io', 1).lastInsertRowid);
    const comp2Id = Number(insComp.run(rec2Id, 'FinPulse Technologies', 'FinTech & Payments', 'https://finpulse.in', 'Mumbai', 'talent@finpulse.in', 1).lastInsertRowid);
    const comp3Id = Number(insComp.run(rec3Id, 'NeuraTech Labs', 'Artificial Intelligence', 'https://neuratech.ai', 'Hyderabad', 'careers@neuratech.ai', 0).lastInsertRowid);

    // 5. Students + Real PDF Resumes stored on disk
    const studentsSpec = [
      {
        email: 'aarav@college.edu',
        name: 'Aarav Mehta',
        roll: '22CSE001',
        dept: 'CSE',
        cgpa: 9.15,
        backlogs: 0,
        tenth: 94.2,
        twelfth: 92.8,
        phone: '+91-9876543210',
        summary: 'Full-Stack Developer | SQL, Node.js, React, DSA',
        skills: ['SQL & DBMS', 'React', 'Node.js', 'C++ / DSA', 'Docker & Cloud'],
      },
      {
        email: 'diya@college.edu',
        name: 'Diya Kulkarni',
        roll: '22CSE014',
        dept: 'CSE',
        cgpa: 8.75,
        backlogs: 0,
        tenth: 91.0,
        twelfth: 90.5,
        phone: '+91-9876543211',
        summary: 'Backend & Data Engineering | Python, SQL, ML',
        skills: ['Python', 'SQL & DBMS', 'Machine Learning', 'Docker & Cloud'],
      },
      {
        email: 'rohan@college.edu',
        name: 'Rohan Deshpande',
        roll: '22IT008',
        dept: 'IT',
        cgpa: 8.20,
        backlogs: 0,
        tenth: 88.4,
        twelfth: 86.0,
        phone: '+91-9876543212',
        summary: 'Java & Spring Boot Enthusiast | SQL, System Design',
        skills: ['Java', 'SQL & DBMS', 'System Design', 'React'],
      },
      {
        email: 'sneha@college.edu',
        name: 'Sneha Nair',
        roll: '22ECE019',
        dept: 'ECE',
        cgpa: 7.90,
        backlogs: 0,
        tenth: 89.0,
        twelfth: 87.2,
        phone: '+91-9876543213',
        summary: 'Embedded Systems & Python Developer',
        skills: ['Embedded C', 'Python', 'C++ / DSA', 'SQL & DBMS'],
      },
      {
        email: 'kabir@college.edu',
        name: 'Kabir Joshi',
        roll: '22IT025',
        dept: 'IT',
        cgpa: 6.45,
        backlogs: 1,
        tenth: 79.5,
        twelfth: 76.0,
        phone: '+91-9876543214',
        summary: 'Web Developer | React, Node.js',
        skills: ['React', 'Node.js'],
      },
      {
        email: 'ananya.s@college.edu',
        name: 'Ananya Sengupta',
        roll: '22ME005',
        dept: 'ME',
        cgpa: 8.40,
        backlogs: 0,
        tenth: 90.0,
        twelfth: 88.5,
        phone: '+91-9876543215',
        summary: 'Data Analytics & Operations | Python, SQL',
        skills: ['Python', 'SQL & DBMS'],
      },
    ];

    const insStudent = db.prepare(`
      INSERT INTO students (
        student_id, roll_number, dept_id, batch_year, cgpa, active_backlogs,
        tenth_percent, twelfth_percent, phone, skills_summary, default_resume_file_id
      ) VALUES (?, ?, ?, 2026, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insStuSkill = db.prepare('INSERT INTO student_skills (student_id, skill_id, proficiency) VALUES (?, ?, ?)');

    const studentMap = {};
    for (const st of studentsSpec) {
      const uid = Number(insUser.run(st.email, hash('password123'), 'student', st.name).lastInsertRowid);
      const resumeFileId = createSamplePdfFile({
        ownerUserId: uid,
        category: 'resume',
        filename: `${st.roll}_Resume.pdf`,
        title: `CURRICULUM VITAE - ${st.name} (${st.roll})`,
        lines: [
          `Department: ${st.dept} | Batch: 2026 | CGPA: ${st.cgpa} | Backlogs: ${st.backlogs}`,
          `Email: ${st.email} | Phone: ${st.phone}`,
          `Profile: ${st.summary}`,
          `Core Skills: ${st.skills.join(', ')}`,
          `Education: 10th (${st.tenth}%), 12th (${st.twelfth}%)`,
          `Capstone Project: Smart College Placement & Recruitment DBMS`,
        ],
      });

      insStudent.run(uid, st.roll, deptIds[st.dept], st.cgpa, st.backlogs, st.tenth, st.twelfth, st.phone, st.summary, resumeFileId);
      for (const sk of st.skills) {
        insStuSkill.run(uid, skillIds[sk], 'advanced');
      }
      studentMap[st.roll] = { uid, resumeFileId };
    }

    // 6. Job Description PDFs & Job Drives
    const jd1FileId = createSamplePdfFile({
      ownerUserId: rec1Id,
      category: 'job_description',
      filename: 'CloudScale_SDE1_JD.pdf',
      title: 'CloudScale Systems - Software Development Engineer I (JD)',
      lines: [
        'Package: 18.5 LPA | Location: Bengaluru | Role Type: Full-Time',
        'Eligibility: CSE, IT | Min CGPA: 7.5 | Max Active Backlogs: 0',
        'Key Skills: SQL & DBMS, Node.js, React, Docker & Cloud, C++ / DSA',
        'Responsibilities: Build resilient cloud microservices & relational data pipelines.',
      ],
    });

    const jd2FileId = createSamplePdfFile({
      ownerUserId: rec2Id,
      category: 'job_description',
      filename: 'FinPulse_Backend_Engineer_JD.pdf',
      title: 'FinPulse Technologies - Backend & Payments Engineer (JD)',
      lines: [
        'Package: 14.0 LPA | Location: Mumbai | Role Type: Full-Time',
        'Eligibility: CSE, IT, ECE | Min CGPA: 7.0 | Max Active Backlogs: 0',
        'Key Skills: Java, SQL & DBMS, System Design',
        'Responsibilities: Design ACID-compliant ledger & payment settlement APIs.',
      ],
    });

    const jd3FileId = createSamplePdfFile({
      ownerUserId: rec1Id,
      category: 'job_description',
      filename: 'CloudScale_Data_Intern_JD.pdf',
      title: 'CloudScale Systems - Data Engineering Intern (JD)',
      lines: [
        'CTC on PPO: 12.0 LPA | Stipend: Rs. 45,000/month | Location: Remote/Bengaluru',
        'Eligibility: CSE, IT, ECE, ME | Min CGPA: 7.5 | Max Active Backlogs: 0',
        'Key Skills: Python, SQL & DBMS, Machine Learning',
      ],
    });

    const insDrive = db.prepare(`
      INSERT INTO job_drives (
        company_id, job_title, job_role_type, package_lpa, stipend_monthly, location,
        min_cgpa, max_backlogs, application_deadline, drive_date, status, jd_file_id, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const drive1Id = Number(
      insDrive.run(
        comp1Id,
        'Software Development Engineer I',
        'Full-Time',
        18.5,
        0,
        'Bengaluru',
        7.5,
        0,
        '2026-12-20',
        '2026-12-28',
        'open',
        jd1FileId,
        'Build high-throughput distributed backend services, relational query engines, and modern React dashboards.'
      ).lastInsertRowid
    );

    const drive2Id = Number(
      insDrive.run(
        comp2Id,
        'Backend & Payments Engineer',
        'Full-Time',
        14.0,
        0,
        'Mumbai',
        7.0,
        0,
        '2026-12-22',
        '2026-12-30',
        'open',
        jd2FileId,
        'Architect ACID-compliant transaction systems, settlement pipelines, and fraud detection microservices.'
      ).lastInsertRowid
    );

    const drive3Id = Number(
      insDrive.run(
        comp1Id,
        'Data & Analytics Intern (PPO)',
        'Internship',
        12.0,
        45000,
        'Bengaluru / Hybrid',
        7.5,
        0,
        '2026-12-25',
        '2027-01-05',
        'open',
        jd3FileId,
        '6-month internship working on telemetry ETL, SQL warehouse modeling, and ML feature pipelines.'
      ).lastInsertRowid
    );

    const drive4Id = Number(
      insDrive.run(
        comp3Id,
        'Applied AI Engineer',
        'Full-Time',
        21.0,
        0,
        'Hyderabad',
        8.0,
        0,
        '2027-01-10',
        '2027-01-18',
        'upcoming',
        null,
        'Pending TPO verification. Work on LLM evaluation and vector database indexing.'
      ).lastInsertRowid
    );

    // Eligible departments
    const insEligDept = db.prepare('INSERT INTO drive_eligible_departments (drive_id, dept_id) VALUES (?, ?)');
    for (const dc of ['CSE', 'IT']) insEligDept.run(drive1Id, deptIds[dc]);
    for (const dc of ['CSE', 'IT', 'ECE']) insEligDept.run(drive2Id, deptIds[dc]);
    for (const dc of ['CSE', 'IT', 'ECE', 'ME']) insEligDept.run(drive3Id, deptIds[dc]);
    for (const dc of ['CSE', 'IT']) insEligDept.run(drive4Id, deptIds[dc]);

    // Required skills
    const insReqSkill = db.prepare('INSERT INTO drive_required_skills (drive_id, skill_id) VALUES (?, ?)');
    for (const sk of ['SQL & DBMS', 'Node.js', 'React', 'C++ / DSA']) insReqSkill.run(drive1Id, skillIds[sk]);
    for (const sk of ['Java', 'SQL & DBMS', 'System Design']) insReqSkill.run(drive2Id, skillIds[sk]);
    for (const sk of ['Python', 'SQL & DBMS', 'Machine Learning']) insReqSkill.run(drive3Id, skillIds[sk]);

    // Interview Rounds
    const insRound = db.prepare(`
      INSERT INTO interview_rounds (drive_id, round_number, round_name, round_type, scheduled_at, venue_or_link)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const d1r1 = Number(insRound.run(drive1Id, 1, 'Online Coding & SQL Assessment', 'Coding', '2026-12-28 10:00', 'HackerRank / Lab-1').lastInsertRowid);
    const d1r2 = Number(insRound.run(drive1Id, 2, 'Technical System Design & DBMS', 'Technical', '2026-12-28 14:30', 'Auditorium Block B').lastInsertRowid);
    const d2r1 = Number(insRound.run(drive2Id, 1, 'Core Java & SQL Round', 'Technical', '2026-12-30 11:00', 'Seminar Hall 2').lastInsertRowid);

    // 7. Applications, Evaluations & Offers (triggers will automatically populate audit_logs!)
    const insApp = db.prepare(`
      INSERT INTO applications (drive_id, student_id, resume_file_id, status, match_score)
      VALUES (?, ?, ?, ?, ?)
    `);

    // Aarav -> Drive 1 (Accepted Offer!)
    const app1Id = Number(insApp.run(drive1Id, studentMap['22CSE001'].uid, studentMap['22CSE001'].resumeFileId, 'offered', 96).lastInsertRowid);
    // Diya -> Drive 1 (Interviewing) & Drive 3 (Shortlisted)
    const app2Id = Number(insApp.run(drive1Id, studentMap['22CSE014'].uid, studentMap['22CSE014'].resumeFileId, 'interviewing', 88).lastInsertRowid);
    insApp.run(drive3Id, studentMap['22CSE014'].uid, studentMap['22CSE014'].resumeFileId, 'shortlisted', 95);
    // Rohan -> Drive 2 (Pending Offer!) & Drive 1 (Applied)
    const app4Id = Number(insApp.run(drive2Id, studentMap['22IT008'].uid, studentMap['22IT008'].resumeFileId, 'offered', 92).lastInsertRowid);
    insApp.run(drive1Id, studentMap['22IT008'].uid, studentMap['22IT008'].resumeFileId, 'applied', 78);
    // Sneha -> Drive 2 (Shortlisted)
    insApp.run(drive2Id, studentMap['22ECE019'].uid, studentMap['22ECE019'].resumeFileId, 'shortlisted', 74);

    // Evaluations
    const insEval = db.prepare(`
      INSERT INTO interview_evaluations (application_id, round_id, score, feedback, result)
      VALUES (?, ?, ?, ?, ?)
    `);
    insEval.run(app1Id, d1r1, 95, 'Solved all SQL window function and graph problems cleanly.', 'passed');
    insEval.run(app1Id, d1r2, 92, 'Strong normalization & indexing knowledge.', 'passed');
    insEval.run(app2Id, d1r1, 88, 'Clean Python & SQL solutions.', 'passed');
    insEval.run(app4Id, d2r1, 90, 'Great concurrency & relational locking fundamentals.', 'passed');

    // Offer Letters stored in storage/offer_letters/
    const offer1FileId = createSamplePdfFile({
      ownerUserId: rec1Id,
      category: 'offer_letter',
      filename: 'Offer_22CSE001_CloudScale.pdf',
      title: 'OFFICIAL OFFER LETTER - CLOUDSCALE SYSTEMS',
      lines: [
        'Candidate: Aarav Mehta (Roll No: 22CSE001)',
        'Role: Software Development Engineer I (Full-Time)',
        'Compensation: INR 18.50 LPA | Location: Bengaluru',
        'Joining Date: 2027-07-01 | Status: Confirmed',
      ],
    });

    const offer2FileId = createSamplePdfFile({
      ownerUserId: rec2Id,
      category: 'offer_letter',
      filename: 'Offer_22IT008_FinPulse.pdf',
      title: 'OFFICIAL OFFER LETTER - FINPULSE TECHNOLOGIES',
      lines: [
        'Candidate: Rohan Deshpande (Roll No: 22IT008)',
        'Role: Backend & Payments Engineer (Full-Time)',
        'Compensation: INR 14.00 LPA | Location: Mumbai',
        'Joining Date: 2027-07-15 | Status: Awaiting Student Response',
      ],
    });

    const insOffer = db.prepare(`
      INSERT INTO offers (application_id, offered_ctc_lpa, joining_date, offer_letter_file_id, acceptance_status)
      VALUES (?, ?, ?, ?, 'pending')
    `);
    const offer1Id = Number(insOffer.run(app1Id, 18.5, '2027-07-01', offer1FileId).lastInsertRowid);
    insOffer.run(app4Id, 14.0, '2027-07-15', offer2FileId);

    // Accept offer 1 -> fires trg_offer_accepted_update_student automatically!
    db.prepare("UPDATE offers SET acceptance_status = 'accepted', responded_at = datetime('now') WHERE offer_id = ?").run(offer1Id);

    db.prepare(`
      INSERT INTO audit_logs (table_name, record_id, action, actor_user_id, details)
      VALUES ('system', 0, 'SEED', ?, 'Initialized PlaceSmart DBMS sample dataset & file storage')
    `).run(tpoId);
  });

  return true;
}

if (import.meta.url === `file://${process.argv[1].replaceAll('\\', '/')}`) {
  const seeded = seedDatabaseIfEmpty();
  console.log(seeded ? 'Database seeded successfully.' : 'Database already contains data.');
}
