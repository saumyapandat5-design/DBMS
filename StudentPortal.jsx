import React, { useEffect, useState } from 'react';
import { Award, Briefcase, CheckCircle2, Download, FileText, UserCheck, XCircle } from 'lucide-react';
import { apiFetch, getFileAccessUrl } from '../api';

const STATUS_BADGE = {
  applied: 'badge-info',
  shortlisted: 'badge-primary',
  interviewing: 'badge-warning',
  offered: 'badge-success',
  accepted: 'badge-success',
  rejected: 'badge-danger',
  withdrawn: 'badge-neutral',
};

export default function StudentPortal({ activeTab }) {
  const [profileData, setProfileData] = useState(null);
  const [allSkills, setAllSkills] = useState([]);
  const [drives, setDrives] = useState([]);
  const [applications, setApplications] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [selectedResumeMap, setSelectedResumeMap] = useState({});
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [editForm, setEditForm] = useState({
    cgpa: '',
    active_backlogs: '',
    tenth_percent: '',
    twelfth_percent: '',
    phone: '',
    skills_summary: '',
    default_resume_file_id: '',
    skill_ids: [],
  });

  async function loadAll() {
    try {
      const [meta, prof, drv, apps, filesRes] = await Promise.all([
        apiFetch('/api/meta'),
        apiFetch('/api/students/profile'),
        apiFetch('/api/students/drives'),
        apiFetch('/api/students/applications'),
        apiFetch('/api/files?category=resume'),
      ]);
      setAllSkills(meta.skills || []);
      setProfileData(prof);
      setDrives(drv.drives || []);
      setApplications(apps.applications || []);
      setResumes(filesRes.files || []);

      const s = prof.student;
      setEditForm({
        cgpa: s.cgpa,
        active_backlogs: s.active_backlogs,
        tenth_percent: s.tenth_percent,
        twelfth_percent: s.twelfth_percent,
        phone: s.phone || '',
        skills_summary: s.skills_summary || '',
        default_resume_file_id: s.default_resume_file_id || '',
        skill_ids: (prof.skills || []).map((sk) => sk.skill_id),
      });
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      await apiFetch('/api/students/profile', {
        method: 'PUT',
        body: JSON.stringify({
          ...editForm,
          default_resume_file_id: editForm.default_resume_file_id || undefined,
        }),
      });
      setMsg({ type: 'success', text: 'Academic profile & skills updated!' });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleApply(driveId) {
    setMsg({ type: '', text: '' });
    try {
      const chosenResume = selectedResumeMap[driveId] || profileData?.student?.default_resume_file_id;
      await apiFetch(`/api/students/drives/${driveId}/apply`, {
        method: 'POST',
        body: JSON.stringify({ resume_file_id: chosenResume ? Number(chosenResume) : undefined }),
      });
      setMsg({ type: 'success', text: 'Application submitted! Trigger logged event in audit_logs.' });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleRespondOffer(offerId, decision) {
    setMsg({ type: '', text: '' });
    try {
      await apiFetch(`/api/students/offers/${offerId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setMsg({
        type: 'success',
        text:
          decision === 'accepted'
            ? 'Offer accepted! Database trigger automatically marked your placement status as PLACED.'
            : 'Offer declined.',
      });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  function toggleSkill(skillId) {
    setEditForm((prev) => {
      const exists = prev.skill_ids.includes(skillId);
      return {
        ...prev,
        skill_ids: exists ? prev.skill_ids.filter((id) => id !== skillId) : [...prev.skill_ids, skillId],
      };
    });
  }

  if (!profileData) return <div className="card">Loading student portal...</div>;

  const { student } = profileData;

  return (
    <div>
      {msg.text && (
        <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          <span>{msg.text}</span>
          <button className="btn btn-sm btn-secondary" onClick={() => setMsg({ type: '', text: '' })}>
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <>
          <div className="page-header">
            <div>
              <h2>Welcome, {student.full_name}</h2>
              <p>
                {student.roll_number} • {student.dept_name} ({student.dept_code}) • Batch {student.batch_year}
              </p>
            </div>
            <span
              className={`badge ${
                student.placement_status === 'placed' ? 'badge-success' : 'badge-warning'
              }`}
              style={{ padding: '7px 14px', fontSize: 13 }}
            >
              Status: {student.placement_status.toUpperCase()}
            </span>
          </div>

          <div className="grid-kpi">
            <div className="kpi-card">
              <div className="kpi-label">Current CGPA</div>
              <div className="kpi-value">{student.cgpa}</div>
              <div className="kpi-sub">Active Backlogs: {student.active_backlogs}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Eligible Open Drives</div>
              <div className="kpi-value">{drives.filter((d) => d.is_eligible).length}</div>
              <div className="kpi-sub">Out of {drives.length} verified drives</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Applications Submitted</div>
              <div className="kpi-value">{applications.length}</div>
              <div className="kpi-sub">
                Offers: {applications.filter((a) => a.offer_id).length}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Default Resume</div>
              <div className="kpi-value" style={{ fontSize: 15, marginTop: 10 }}>
                {student.resume_name || 'Not Set'}
              </div>
              <div className="kpi-sub">
                {student.default_resume_file_id ? (
                  <a href={getFileAccessUrl(student.default_resume_file_id, 'view')} target="_blank" rel="noreferrer">
                    Preview PDF
                  </a>
                ) : (
                  'Upload in File Storage'
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Briefcase size={17} /> Job Drives & Real-Time DBMS Eligibility Matrix
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {drives.map((d) => (
                <div
                  key={d.drive_id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 16,
                    background: 'var(--surface-alt)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 16 }}>{d.job_title}</strong>
                        <span className="badge badge-primary">{d.company_name}</span>
                        <span className="badge badge-neutral">{d.job_role_type}</span>
                        <span className={`badge ${d.is_eligible ? 'badge-success' : 'badge-danger'}`}>
                          {d.is_eligible ? 'Eligible' : 'Not Eligible'}
                        </span>
                      </div>
                      <p style={{ margin: '6px 0', fontSize: 13, color: 'var(--text-muted)' }}>
                        {d.description}
                      </p>
                      <div style={{ fontSize: 12, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                        <span>
                          <strong>CTC:</strong> {d.package_lpa} LPA
                        </span>
                        <span>
                          <strong>Min CGPA:</strong> {d.min_cgpa}
                        </span>
                        <span>
                          <strong>Max Backlogs:</strong> {d.max_backlogs}
                        </span>
                        <span>
                          <strong>Location:</strong> {d.location}
                        </span>
                        <span>
                          <strong>Match Score:</strong> {d.estimated_match_score}%
                        </span>
                        <span>
                          <strong>Depts:</strong>{' '}
                          {d.eligible_departments.map((dep) => dep.dept_code).join(', ') || 'All'}
                        </span>
                      </div>
                      {d.required_skills.length > 0 && (
                        <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {d.required_skills.map((sk) => (
                            <span key={sk.skill_id} className="badge badge-info">
                              {sk.skill_name}
                            </span>
                          ))}
                        </div>
                      )}
                      {!d.is_eligible && (
                        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--danger)' }}>
                          Reason: {d.ineligibility_reasons.join(' • ')}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
                      {d.jd_file_id && (
                        <a
                          href={getFileAccessUrl(d.jd_file_id, 'view')}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-secondary"
                        >
                          <FileText size={13} /> View JD PDF
                        </a>
                      )}

                      {d.my_application_status ? (
                        <span className={`badge ${STATUS_BADGE[d.my_application_status] || 'badge-info'}`}>
                          Applied ({d.my_application_status})
                        </span>
                      ) : (
                        d.is_eligible && (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <select
                              value={selectedResumeMap[d.drive_id] || student.default_resume_file_id || ''}
                              onChange={(e) =>
                                setSelectedResumeMap({ ...selectedResumeMap, [d.drive_id]: e.target.value })
                              }
                              style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}
                            >
                              {resumes.map((r) => (
                                <option key={r.file_id} value={r.file_id}>
                                  {r.original_name}
                                </option>
                              ))}
                              {resumes.length === 0 && <option value="">No resume uploaded</option>}
                            </select>
                            <button className="btn btn-sm btn-primary" onClick={() => handleApply(d.drive_id)}>
                              Apply Now
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {activeTab === 'applications' && (
        <div className="card">
          <div className="card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Award size={17} /> My Applications, Interview Rounds & Offers
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {applications.map((app) => (
              <div
                key={app.application_id}
                style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 16 }}>{app.job_title}</strong>
                      <span className="badge badge-primary">{app.company_name}</span>
                      <span className={`badge ${STATUS_BADGE[app.status] || 'badge-neutral'}`}>
                        {app.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      CTC: {app.package_lpa} LPA • Match Score: {app.match_score}% • Applied: {app.applied_at}
                    </div>
                  </div>
                  {app.resume_file_id && (
                    <a
                      href={getFileAccessUrl(app.resume_file_id, 'view')}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-secondary"
                    >
                      <FileText size={13} /> Resume: {app.resume_name}
                    </a>
                  )}
                </div>

                {app.rounds?.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Interview Rounds:</div>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Round</th>
                            <th>Type</th>
                            <th>Schedule</th>
                            <th>Venue / Link</th>
                            <th>Score</th>
                            <th>Result</th>
                          </tr>
                        </thead>
                        <tbody>
                          {app.rounds.map((r) => (
                            <tr key={r.round_id}>
                              <td>
                                #{r.round_number} {r.round_name}
                              </td>
                              <td>{r.round_type}</td>
                              <td>{r.scheduled_at}</td>
                              <td>{r.venue_or_link}</td>
                              <td>{r.score !== null && r.score !== undefined ? `${r.score}/100` : '—'}</td>
                              <td>
                                <span
                                  className={`badge ${
                                    r.result === 'passed'
                                      ? 'badge-success'
                                      : r.result === 'failed'
                                      ? 'badge-danger'
                                      : 'badge-neutral'
                                  }`}
                                >
                                  {r.result || 'pending'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {app.offer_id && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: 12,
                      borderRadius: 8,
                      background: 'var(--success-soft)',
                      border: '1px solid #a7f3d0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div>
                      <strong style={{ color: 'var(--success)' }}>
                        Offer Issued: {app.offered_ctc_lpa} LPA
                      </strong>{' '}
                      • Joining: {app.joining_date} • Status:{' '}
                      <strong>{app.acceptance_status.toUpperCase()}</strong>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {app.offer_letter_file_id && (
                        <a
                          href={getFileAccessUrl(app.offer_letter_file_id, 'download')}
                          className="btn btn-sm btn-secondary"
                        >
                          <Download size={13} /> Offer Letter PDF
                        </a>
                      )}
                      {app.acceptance_status === 'pending' && (
                        <>
                          <button
                            className="btn btn-sm btn-success"
                            onClick={() => handleRespondOffer(app.offer_id, 'accepted')}
                          >
                            <CheckCircle2 size={13} /> Accept Offer
                          </button>
                          <button
                            className="btn btn-sm btn-danger"
                            onClick={() => handleRespondOffer(app.offer_id, 'declined')}
                          >
                            <XCircle size={13} /> Decline
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {applications.length === 0 && (
              <p style={{ color: 'var(--text-muted)' }}>No applications yet. Browse Eligible Drives to apply.</p>
            )}
          </div>
        </div>
      )}

      {activeTab === 'profile' && (
        <div className="card">
          <div className="card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserCheck size={17} /> Academic Profile & Normalized Skills
            </span>
          </div>

          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-grid">
              <div className="field">
                <label>CGPA</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={editForm.cgpa}
                  onChange={(e) => setEditForm({ ...editForm, cgpa: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Active Backlogs</label>
                <input
                  type="number"
                  min="0"
                  value={editForm.active_backlogs}
                  onChange={(e) => setEditForm({ ...editForm, active_backlogs: e.target.value })}
                />
              </div>
              <div className="field">
                <label>10th Percentage</label>
                <input
                  type="number"
                  step="0.1"
                  value={editForm.tenth_percent}
                  onChange={(e) => setEditForm({ ...editForm, tenth_percent: e.target.value })}
                />
              </div>
              <div className="field">
                <label>12th Percentage</label>
                <input
                  type="number"
                  step="0.1"
                  value={editForm.twelfth_percent}
                  onChange={(e) => setEditForm({ ...editForm, twelfth_percent: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Phone</label>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Default Resume (from File Storage)</label>
                <select
                  value={editForm.default_resume_file_id}
                  onChange={(e) => setEditForm({ ...editForm, default_resume_file_id: e.target.value })}
                >
                  <option value="">-- Select Resume --</option>
                  {resumes.map((r) => (
                    <option key={r.file_id} value={r.file_id}>
                      {r.original_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label>Profile Headline / Summary</label>
              <input
                value={editForm.skills_summary}
                onChange={(e) => setEditForm({ ...editForm, skills_summary: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Verified Skills (`student_skills` M:N table)</label>
              <div className="chip-list">
                {allSkills.map((sk) => {
                  const selected = editForm.skill_ids.includes(sk.skill_id);
                  return (
                    <button
                      type="button"
                      key={sk.skill_id}
                      onClick={() => toggleSkill(sk.skill_id)}
                      className={`chip ${selected ? 'selected' : ''}`}
                    >
                      {sk.skill_name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary">
                Save Profile Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
