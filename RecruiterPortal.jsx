import React, { useEffect, useState } from 'react';
import { Building2, FileText, PlusCircle, Send, Users } from 'lucide-react';
import { apiFetch, getFileAccessUrl, uploadFile } from '../api';

export default function RecruiterPortal({ activeTab }) {
  const [companyData, setCompanyData] = useState(null);
  const [meta, setMeta] = useState({ departments: [], skills: [] });
  const [selectedDriveId, setSelectedDriveId] = useState(null);
  const [driveDetail, setDriveDetail] = useState(null);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [driveForm, setDriveForm] = useState({
    job_title: '',
    job_role_type: 'Full-Time',
    package_lpa: '12.5',
    stipend_monthly: '0',
    location: 'Bengaluru',
    min_cgpa: '7.0',
    max_backlogs: '0',
    application_deadline: '2026-12-30',
    drive_date: '2027-01-10',
    description: '',
    eligible_dept_ids: [1, 2],
    required_skill_ids: [1],
  });
  const [jdFile, setJdFile] = useState(null);

  const [offerForm, setOfferForm] = useState({
    application_id: null,
    offered_ctc_lpa: '15.0',
    joining_date: '2027-07-01',
  });
  const [offerFile, setOfferFile] = useState(null);

  async function loadCompany() {
    try {
      const [m, c] = await Promise.all([apiFetch('/api/meta'), apiFetch('/api/recruiters/company')]);
      setMeta(m);
      setCompanyData(c);
      if (c.drives?.length > 0 && !selectedDriveId) {
        setSelectedDriveId(c.drives[0].drive_id);
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function loadApplicants(driveId) {
    if (!driveId) return;
    try {
      const data = await apiFetch(`/api/recruiters/drives/${driveId}/applicants`);
      setDriveDetail(data);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadCompany();
  }, []);

  useEffect(() => {
    if (selectedDriveId) loadApplicants(selectedDriveId);
  }, [selectedDriveId]);

  async function handleCreateDrive(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      let jd_file_id = null;
      if (jdFile) {
        const uploaded = await uploadFile(jdFile, 'job_description');
        jd_file_id = uploaded.file.file_id;
      }

      const res = await apiFetch('/api/recruiters/drives', {
        method: 'POST',
        body: JSON.stringify({ ...driveForm, jd_file_id }),
      });

      setMsg({ type: 'success', text: `Job Drive "${res.drive.job_title}" published!` });
      setDriveForm({ ...driveForm, job_title: '', description: '' });
      setJdFile(null);
      await loadCompany();
      setSelectedDriveId(res.drive.drive_id);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleStatusChange(applicationId, status) {
    try {
      await apiFetch(`/api/recruiters/applications/${applicationId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadApplicants(selectedDriveId);
      await loadCompany();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleIssueOffer(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      let offer_letter_file_id = null;
      if (offerFile) {
        const uploaded = await uploadFile(offerFile, 'offer_letter');
        offer_letter_file_id = uploaded.file.file_id;
      }

      await apiFetch(`/api/recruiters/applications/${offerForm.application_id}/offer`, {
        method: 'POST',
        body: JSON.stringify({
          offered_ctc_lpa: Number(offerForm.offered_ctc_lpa),
          joining_date: offerForm.joining_date,
          offer_letter_file_id,
        }),
      });

      setMsg({ type: 'success', text: 'Offer issued and Offer Letter stored in File Vault!' });
      setOfferForm({ ...offerForm, application_id: null });
      setOfferFile(null);
      await loadApplicants(selectedDriveId);
      await loadCompany();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  function toggleArrayItem(key, id) {
    setDriveForm((prev) => {
      const list = prev[key];
      return {
        ...prev,
        [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      };
    });
  }

  if (!companyData) return <div className="card">Loading recruiter portal...</div>;

  const { company, drives } = companyData;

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

      <div className="page-header">
        <div>
          <h2>{company.company_name}</h2>
          <p>
            {company.industry} • {company.hq_location} • {company.hr_contact_email}
          </p>
        </div>
        <span className={`badge ${company.is_verified ? 'badge-success' : 'badge-warning'}`} style={{ padding: '7px 14px' }}>
          {company.is_verified ? 'Verified by TPO' : 'Pending TPO Verification'}
        </span>
      </div>

      {activeTab === 'dashboard' && (
        <>
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Building2 size={17} /> Active Drives (`v_drive_analytics`)
              </span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>CTC</th>
                    <th>Min CGPA</th>
                    <th>Applicants</th>
                    <th>Shortlisted</th>
                    <th>Offered</th>
                    <th>Accepted</th>
                    <th>Status</th>
                    <th>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {drives.map((d) => (
                    <tr key={d.drive_id}>
                      <td>
                        <strong>{d.job_title}</strong>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{d.job_role_type}</div>
                      </td>
                      <td>{d.package_lpa} LPA</td>
                      <td>{d.min_cgpa}</td>
                      <td>{d.total_applicants}</td>
                      <td>{d.shortlisted_count || 0}</td>
                      <td>{d.offered_count || 0}</td>
                      <td>{d.accepted_count || 0}</td>
                      <td>
                        <span className="badge badge-primary">{d.status}</span>
                      </td>
                      <td>
                        <button
                          className="btn btn-sm btn-secondary"
                          onClick={() => setSelectedDriveId(d.drive_id)}
                        >
                          <Users size={13} /> Pipeline
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {driveDetail && (
            <div className="card">
              <div className="card-title">
                <span>Applicant Pipeline — {driveDetail.drive.job_title}</span>
                <span className="badge badge-info">{driveDetail.applicants.length} Applicants</span>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Dept / CGPA</th>
                      <th>Match</th>
                      <th>Resume</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {driveDetail.applicants.map((a) => (
                      <tr key={a.application_id}>
                        <td>
                          <strong>{a.full_name}</strong>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {a.roll_number} • {a.email}
                          </div>
                        </td>
                        <td>
                          {a.dept_code} • CGPA {a.cgpa}
                        </td>
                        <td>
                          <span className="badge badge-info">{a.match_score}%</span>
                        </td>
                        <td>
                          {a.resume_file_id ? (
                            <a
                              href={getFileAccessUrl(a.resume_file_id, 'view')}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-secondary"
                            >
                              <FileText size={13} /> View PDF
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <span className="badge badge-primary">{a.status}</span>
                          {a.offer_id && (
                            <div style={{ fontSize: 11, color: 'var(--success)' }}>
                              Offer: {a.offered_ctc_lpa} LPA ({a.acceptance_status})
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {!a.offer_id && (
                              <>
                                <button
                                  className="btn btn-sm btn-secondary"
                                  onClick={() => handleStatusChange(a.application_id, 'shortlisted')}
                                >
                                  Shortlist
                                </button>
                                <button
                                  className="btn btn-sm btn-secondary"
                                  onClick={() => handleStatusChange(a.application_id, 'interviewing')}
                                >
                                  Interview
                                </button>
                                <button
                                  className="btn btn-sm btn-success"
                                  onClick={() =>
                                    setOfferForm({
                                      application_id: a.application_id,
                                      offered_ctc_lpa: String(driveDetail.drive.package_lpa),
                                      joining_date: '2027-07-01',
                                    })
                                  }
                                >
                                  <Send size={12} /> Issue Offer
                                </button>
                                <button
                                  className="btn btn-sm btn-danger"
                                  onClick={() => handleStatusChange(a.application_id, 'rejected')}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {driveDetail.applicants.length === 0 && (
                      <tr>
                        <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                          No applications submitted for this drive yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {offerForm.application_id && (
                <form
                  onSubmit={handleIssueOffer}
                  style={{
                    marginTop: 18,
                    padding: 16,
                    borderRadius: 10,
                    background: 'var(--primary-soft)',
                    border: '1px solid #c7d2fe',
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 10 }}>
                    Issue Offer for Application #{offerForm.application_id}
                  </div>
                  <div className="form-grid" style={{ alignItems: 'end' }}>
                    <div className="field">
                      <label>Offered CTC (LPA)</label>
                      <input
                        type="number"
                        step="0.1"
                        required
                        value={offerForm.offered_ctc_lpa}
                        onChange={(e) => setOfferForm({ ...offerForm, offered_ctc_lpa: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>Joining Date</label>
                      <input
                        type="date"
                        required
                        value={offerForm.joining_date}
                        onChange={(e) => setOfferForm({ ...offerForm, joining_date: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>Attach Offer Letter PDF (Optional)</label>
                      <input type="file" onChange={(e) => setOfferFile(e.target.files?.[0] || null)} />
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="submit" className="btn btn-success">
                        Confirm & Send Offer
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setOfferForm({ ...offerForm, application_id: null })}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}
        </>
      )}

      {activeTab === 'create-drive' && (
        <div className="card">
          <div className="card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <PlusCircle size={17} /> Post New Campus Recruitment Drive
            </span>
          </div>

          <form onSubmit={handleCreateDrive} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-grid">
              <div className="field">
                <label>Job Title</label>
                <input
                  required
                  value={driveForm.job_title}
                  onChange={(e) => setDriveForm({ ...driveForm, job_title: e.target.value })}
                  placeholder="e.g. Cloud Platform Engineer"
                />
              </div>
              <div className="field">
                <label>Role Type</label>
                <select
                  value={driveForm.job_role_type}
                  onChange={(e) => setDriveForm({ ...driveForm, job_role_type: e.target.value })}
                >
                  <option value="Full-Time">Full-Time</option>
                  <option value="Internship">Internship</option>
                  <option value="PPO">PPO</option>
                </select>
              </div>
              <div className="field">
                <label>Package (LPA)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={driveForm.package_lpa}
                  onChange={(e) => setDriveForm({ ...driveForm, package_lpa: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Location</label>
                <input
                  required
                  value={driveForm.location}
                  onChange={(e) => setDriveForm({ ...driveForm, location: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Minimum CGPA</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  value={driveForm.min_cgpa}
                  onChange={(e) => setDriveForm({ ...driveForm, min_cgpa: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Max Active Backlogs</label>
                <input
                  type="number"
                  min="0"
                  value={driveForm.max_backlogs}
                  onChange={(e) => setDriveForm({ ...driveForm, max_backlogs: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Application Deadline</label>
                <input
                  type="date"
                  required
                  value={driveForm.application_deadline}
                  onChange={(e) => setDriveForm({ ...driveForm, application_deadline: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Drive Date</label>
                <input
                  type="date"
                  required
                  value={driveForm.drive_date}
                  onChange={(e) => setDriveForm({ ...driveForm, drive_date: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label>Eligible Departments (`drive_eligible_departments`)</label>
              <div className="chip-list">
                {meta.departments.map((d) => (
                  <button
                    type="button"
                    key={d.dept_id}
                    className={`chip ${driveForm.eligible_dept_ids.includes(d.dept_id) ? 'selected' : ''}`}
                    onClick={() => toggleArrayItem('eligible_dept_ids', d.dept_id)}
                  >
                    {d.dept_code}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Required Skills (`drive_required_skills`)</label>
              <div className="chip-list">
                {meta.skills.map((sk) => (
                  <button
                    type="button"
                    key={sk.skill_id}
                    className={`chip ${driveForm.required_skill_ids.includes(sk.skill_id) ? 'selected' : ''}`}
                    onClick={() => toggleArrayItem('required_skill_ids', sk.skill_id)}
                  >
                    {sk.skill_name}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Job Description PDF (Optional — uploads directly to File Storage)</label>
              <input type="file" onChange={(e) => setJdFile(e.target.files?.[0] || null)} />
            </div>

            <div className="field">
              <label>Role Description & Responsibilities</label>
              <textarea
                rows="3"
                required
                value={driveForm.description}
                onChange={(e) => setDriveForm({ ...driveForm, description: e.target.value })}
                placeholder="Describe technical stack, interview process, and growth opportunities..."
              />
            </div>

            <div>
              <button type="submit" className="btn btn-primary">
                <PlusCircle size={15} /> Publish Drive
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
