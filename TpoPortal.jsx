import React, { useEffect, useState } from 'react';
import { BarChart3, Building2, CheckCircle, FileText, ShieldAlert, Users } from 'lucide-react';
import { apiFetch, getFileAccessUrl } from '../api';

export default function TpoPortal({ activeTab }) {
  const [dashboard, setDashboard] = useState(null);
  const [students, setStudents] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  async function loadAll() {
    try {
      const [dash, stu, comp] = await Promise.all([
        apiFetch('/api/tpo/dashboard'),
        apiFetch('/api/tpo/students'),
        apiFetch('/api/tpo/companies'),
      ]);
      setDashboard(dash);
      setStudents(stu.students || []);
      setCompanies(comp.companies || []);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function toggleVerify(companyId, nextVal) {
    try {
      await apiFetch(`/api/tpo/companies/${companyId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ is_verified: nextVal }),
      });
      setMsg({ type: 'success', text: `Company verification updated.` });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function updateDriveStatus(driveId, status) {
    try {
      await apiFetch(`/api/tpo/drives/${driveId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setMsg({ type: 'success', text: `Drive #${driveId} status changed to ${status}.` });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  if (!dashboard) return <div className="card">Loading TPO Analytics...</div>;

  const { kpis, departmentStats, driveAnalytics, recentLogs } = dashboard;
  const placementPct =
    kpis.total_students > 0 ? Math.round((kpis.placed_students / kpis.total_students) * 100) : 0;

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
          <h2>Training & Placement Cell (TPO) Control Center</h2>
          <p>Institution-wide placement analytics powered by SQL Views, Triggers, and File Storage metrics.</p>
        </div>
      </div>

      {activeTab === 'dashboard' && (
        <>
          <div className="grid-kpi">
            <div className="kpi-card">
              <div className="kpi-label">Placement Rate</div>
              <div className="kpi-value">{placementPct}%</div>
              <div className="kpi-sub">
                {kpis.placed_students} of {kpis.total_students} students placed
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">CTC Package</div>
              <div className="kpi-value">{kpis.highest_ctc_lpa || 0} LPA</div>
              <div className="kpi-sub">Avg Accepted CTC: {kpis.avg_ctc_lpa || 0} LPA</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Drives & Companies</div>
              <div className="kpi-value">{kpis.open_drives} Open</div>
              <div className="kpi-sub">
                {kpis.verified_companies}/{kpis.total_companies} companies verified
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">File Storage Volume</div>
              <div className="kpi-value">{kpis.total_files} Files</div>
              <div className="kpi-sub">{(kpis.total_storage_bytes / 1024).toFixed(1)} KB indexed</div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BarChart3 size={17} /> Department Placement (`v_department_placement_stats`)
                </span>
              </div>
              {departmentStats.map((d) => (
                <div className="bar-row" key={d.dept_id}>
                  <div className="bar-label">
                    <span>
                      <strong>{d.dept_code}</strong> — {d.dept_name}
                    </span>
                    <span>
                      {d.placed_students}/{d.total_students} ({d.placement_percentage}%) • Avg:{' '}
                      {d.avg_ctc_lpa || 0} LPA
                    </span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${d.placement_percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="card">
              <div className="card-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldAlert size={17} /> Recent Trigger & Transaction Audit Logs
                </span>
              </div>
              <div style={{ maxHeight: 270, overflowY: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Table</th>
                      <th>Action</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentLogs.map((log) => (
                      <tr key={log.log_id}>
                        <td>
                          <code>{log.table_name}</code>
                        </td>
                        <td>
                          <span className="badge badge-info">{log.action}</span>
                        </td>
                        <td style={{ fontSize: 12 }}>{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Recruitment Drives Overview (`v_drive_analytics`)</div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Role</th>
                    <th>CTC</th>
                    <th>Applicants</th>
                    <th>Offered / Accepted</th>
                    <th>Status</th>
                    <th>TPO Control</th>
                  </tr>
                </thead>
                <tbody>
                  {driveAnalytics.map((d) => (
                    <tr key={d.drive_id}>
                      <td>
                        <strong>{d.company_name}</strong>
                      </td>
                      <td>{d.job_title}</td>
                      <td>{d.package_lpa} LPA</td>
                      <td>{d.total_applicants}</td>
                      <td>
                        {d.offered_count || 0} / {d.accepted_count || 0}
                      </td>
                      <td>
                        <span className="badge badge-primary">{d.status}</span>
                      </td>
                      <td>
                        <select
                          value={d.status}
                          onChange={(e) => updateDriveStatus(d.drive_id, e.target.value)}
                          style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}
                        >
                          <option value="upcoming">upcoming</option>
                          <option value="open">open</option>
                          <option value="closed">closed</option>
                          <option value="completed">completed</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {activeTab === 'companies' && (
        <div className="card">
          <div className="card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={17} /> Recruiter & Company Verification Queue
            </span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Industry & HQ</th>
                  <th>HR Contact</th>
                  <th>Drives</th>
                  <th>Verification</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c.company_id}>
                    <td>
                      <strong>{c.company_name}</strong>
                    </td>
                    <td>
                      {c.industry} • {c.hq_location}
                    </td>
                    <td>
                      {c.recruiter_name} ({c.hr_contact_email})
                    </td>
                    <td>{c.drive_count}</td>
                    <td>
                      <span className={`badge ${c.is_verified ? 'badge-success' : 'badge-warning'}`}>
                        {c.is_verified ? 'Verified' : 'Pending'}
                      </span>
                    </td>
                    <td>
                      <button
                        className={`btn btn-sm ${c.is_verified ? 'btn-danger' : 'btn-success'}`}
                        onClick={() => toggleVerify(c.company_id, !c.is_verified)}
                      >
                        <CheckCircle size={13} /> {c.is_verified ? 'Revoke' : 'Verify Company'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'students' && (
        <div className="card">
          <div className="card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={17} /> Student Placement Directory (`v_student_placement_summary`)
            </span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Roll No</th>
                  <th>Student</th>
                  <th>Dept</th>
                  <th>CGPA</th>
                  <th>Apps</th>
                  <th>Status</th>
                  <th>Placed Offer</th>
                  <th>Resume</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.student_id}>
                    <td>
                      <strong>{s.roll_number}</strong>
                    </td>
                    <td>
                      <div>{s.full_name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.email}</div>
                    </td>
                    <td>{s.dept_code}</td>
                    <td>{s.cgpa}</td>
                    <td>{s.total_applications}</td>
                    <td>
                      <span
                        className={`badge ${
                          s.placement_status === 'placed' ? 'badge-success' : 'badge-warning'
                        }`}
                      >
                        {s.placement_status}
                      </span>
                    </td>
                    <td>
                      {s.placed_company ? `${s.placed_company} (${s.accepted_ctc_lpa} LPA)` : '—'}
                    </td>
                    <td>
                      {s.default_resume_file_id ? (
                        <a
                          href={getFileAccessUrl(s.default_resume_file_id, 'view')}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-secondary"
                        >
                          <FileText size={13} /> PDF
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
