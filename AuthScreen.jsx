import React, { useEffect, useState } from 'react';
import { Database, GraduationCap, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';

const DEMO_ACCOUNTS = [
  { label: 'TPO Admin', email: 'tpo@college.edu', role: 'Admin' },
  { label: 'Aarav (Placed CSE)', email: 'aarav@college.edu', role: 'Student' },
  { label: 'Diya (Unplaced CSE)', email: 'diya@college.edu', role: 'Student' },
  { label: 'Rohan (Offer Pending)', email: 'rohan@college.edu', role: 'Student' },
  { label: 'CloudScale HR', email: 'hr@cloudscale.io', role: 'Recruiter' },
  { label: 'FinPulse HR', email: 'talent@finpulse.in', role: 'Recruiter' },
];

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    email: 'tpo@college.edu',
    password: 'password123',
    full_name: '',
    role: 'student',
    roll_number: '',
    dept_id: 1,
    cgpa: '8.4',
    active_backlogs: '0',
    company_name: '',
    industry: 'Software & Cloud',
    hq_location: 'Bengaluru',
  });

  useEffect(() => {
    apiFetch('/api/meta')
      .then((d) => setDepartments(d.departments || []))
      .catch(() => {});
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(email) {
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password: 'password123' }),
      });
      setToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-hero">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
              <div className="brand-icon">
                <GraduationCap size={22} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 20 }}>PlaceSmart DBMS</h2>
                <small style={{ color: '#94a3b8' }}>College Placement & Recruitment System</small>
              </div>
            </div>

            <h1 style={{ fontSize: 28, lineHeight: 1.25, margin: '0 0 12px' }}>
              Relational Placement Intelligence & Document Vault
            </h1>
            <p style={{ color: '#cbd5e1', fontSize: 14, margin: '0 0 22px' }}>
              Full-stack DBMS Capstone featuring 15 normalized 3NF tables, SQL Views, ACID transactions,
              automated audit triggers, and disk-backed File Storage with SHA-256 verification.
            </p>

            <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#a5b4fc' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Database size={14} /> 15 Tables • 3 Views • 4 Triggers
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <ShieldCheck size={14} /> Resumes, JDs & Offer Letters
              </span>
            </div>
          </div>

          <div style={{ marginTop: 28 }}>
            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8' }}>
              One-Click Demo Login (Password: password123)
            </div>
            <div className="demo-pills">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="demo-pill"
                  onClick={() => quickLogin(acc.email)}
                  disabled={loading}
                >
                  <div style={{ fontWeight: 600 }}>{acc.label}</div>
                  <div style={{ fontSize: 10, color: '#cbd5e1' }}>{acc.role}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="auth-form-panel">
          <div style={{ display: 'flex', gap: 8, marginBottom: 22 }}>
            <button
              type="button"
              className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Create Account
            </button>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label>Account Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="student">Student</option>
                    <option value="recruiter">Company Recruiter</option>
                  </select>
                </div>
                <div className="field">
                  <label>Full Name</label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="e.g. Priya Sharma"
                  />
                </div>
              </>
            )}

            <div className="field">
              <label>Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@college.edu"
              />
            </div>

            <div className="field">
              <label>Password</label>
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>

            {mode === 'register' && form.role === 'student' && (
              <div className="form-grid">
                <div className="field">
                  <label>Roll Number</label>
                  <input
                    required
                    value={form.roll_number}
                    onChange={(e) => setForm({ ...form, roll_number: e.target.value })}
                    placeholder="22CSE042"
                  />
                </div>
                <div className="field">
                  <label>Department</label>
                  <select
                    value={form.dept_id}
                    onChange={(e) => setForm({ ...form, dept_id: Number(e.target.value) })}
                  >
                    {departments.map((d) => (
                      <option key={d.dept_id} value={d.dept_id}>
                        {d.dept_code} - {d.dept_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>CGPA (0 - 10)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    value={form.cgpa}
                    onChange={(e) => setForm({ ...form, cgpa: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Active Backlogs</label>
                  <input
                    type="number"
                    min="0"
                    value={form.active_backlogs}
                    onChange={(e) => setForm({ ...form, active_backlogs: e.target.value })}
                  />
                </div>
              </div>
            )}

            {mode === 'register' && form.role === 'recruiter' && (
              <div className="form-grid">
                <div className="field">
                  <label>Company Name</label>
                  <input
                    required
                    value={form.company_name}
                    onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                    placeholder="Acme Tech Pvt Ltd"
                  />
                </div>
                <div className="field">
                  <label>Industry</label>
                  <input
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>HQ Location</label>
                  <input
                    value={form.hq_location}
                    onChange={(e) => setForm({ ...form, hq_location: e.target.value })}
                  />
                </div>
              </div>
            )}

            <button className="btn btn-primary" type="submit" disabled={loading} style={{ marginTop: 6 }}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In to Portal' : 'Register Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
