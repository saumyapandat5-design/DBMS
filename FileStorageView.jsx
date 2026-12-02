import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, HardDrive, Trash2, Upload } from 'lucide-react';
import { apiFetch, getFileAccessUrl, uploadFile } from '../api';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function FileStorageView({ user }) {
  const [files, setFiles] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [uploadCategory, setUploadCategory] = useState(
    user.role === 'recruiter' ? 'job_description' : user.role === 'student' ? 'resume' : 'other'
  );
  const [selectedFile, setSelectedFile] = useState(null);
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  async function loadFiles() {
    try {
      const q = categoryFilter ? `?category=${encodeURIComponent(categoryFilter)}` : '';
      const data = await apiFetch(`/api/files${q}`);
      setFiles(data.files || []);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadFiles();
  }, [categoryFilter]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile) {
      setMsg({ type: 'error', text: 'Please select a file first (PDF, DOC, DOCX, PNG, JPG, TXT).' });
      return;
    }
    setLoading(true);
    setMsg({ type: '', text: '' });
    try {
      await uploadFile(selectedFile, uploadCategory, { set_as_default: setAsDefault });
      setSelectedFile(null);
      const input = document.getElementById('vault-file-input');
      if (input) input.value = '';
      setMsg({ type: 'success', text: 'File uploaded to disk storage and registered in stored_files table!' });
      await loadFiles();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(fileId) {
    try {
      await apiFetch(`/api/files/${fileId}`, { method: 'DELETE' });
      setMsg({ type: 'success', text: 'File deleted from disk and DBMS registry.' });
      await loadFiles();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  const totalBytes = files.reduce((acc, f) => acc + (f.file_size_bytes || 0), 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>File Storage Vault</h2>
          <p>
            Disk-backed categorized document storage (`resumes`, `jd_docs`, `offer_letters`, `certificates`)
            indexed in `stored_files` with SHA-256 integrity checksums.
          </p>
        </div>
        <div className="badge badge-info" style={{ padding: '7px 12px', fontSize: 12 }}>
          <HardDrive size={14} /> {files.length} Files • {formatBytes(totalBytes)}
        </div>
      </div>

      {msg.text && (
        <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          <span>{msg.text}</span>
          <button className="btn btn-sm btn-secondary" onClick={() => setMsg({ type: '', text: '' })}>
            Dismiss
          </button>
        </div>
      )}

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Upload size={17} /> Upload Document to Storage
          </span>
        </div>

        <form onSubmit={handleUpload} className="form-grid" style={{ alignItems: 'end' }}>
          <div className="field">
            <label>Document Category</label>
            <select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
              <option value="resume">Student Resume</option>
              <option value="certificate">Academic / Skill Certificate</option>
              <option value="job_description">Job Description (JD)</option>
              <option value="offer_letter">Offer Letter</option>
              <option value="other">Other Placement Document</option>
            </select>
          </div>

          <div className="field">
            <label>Choose File (Max 10 MB • PDF, DOCX, PNG, JPG, TXT)</label>
            <input
              id="vault-file-input"
              type="file"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            />
          </div>

          {user.role === 'student' && uploadCategory === 'resume' && (
            <div className="field">
              <label>Resume Preference</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', color: 'var(--text)' }}>
                <input
                  type="checkbox"
                  checked={setAsDefault}
                  onChange={(e) => setSetAsDefault(e.target.checked)}
                />
                Set as Default Application Resume
              </label>
            </div>
          )}

          <div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Upload size={15} /> {loading ? 'Uploading...' : 'Upload & Hash'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={17} /> Stored Files Registry (`stored_files`)
          </span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 13 }}
          >
            <option value="">All Categories</option>
            <option value="resume">Resumes</option>
            <option value="job_description">Job Descriptions</option>
            <option value="offer_letter">Offer Letters</option>
            <option value="certificate">Certificates</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>File Name</th>
                <th>Category</th>
                <th>Owner</th>
                <th>Size</th>
                <th>Storage Path & SHA-256</th>
                <th>Uploaded</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.file_id}>
                  <td>#{f.file_id}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{f.original_name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{f.mime_type}</div>
                  </td>
                  <td>
                    <span className="badge badge-primary">{f.category.replace('_', ' ')}</span>
                  </td>
                  <td>
                    <div>{f.owner_name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{f.owner_role}</div>
                  </td>
                  <td>{formatBytes(f.file_size_bytes)}</td>
                  <td>
                    <div style={{ fontSize: 11, fontFamily: 'monospace' }}>{f.storage_path}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                      sha256: {f.sha256_checksum.slice(0, 16)}...
                    </div>
                  </td>
                  <td style={{ fontSize: 12 }}>{f.uploaded_at}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <a
                        href={getFileAccessUrl(f.file_id, 'view')}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm btn-secondary"
                        title="View Inline"
                      >
                        <Eye size={13} />
                      </a>
                      <a
                        href={getFileAccessUrl(f.file_id, 'download')}
                        className="btn btn-sm btn-secondary"
                        title="Download"
                      >
                        <Download size={13} />
                      </a>
                      {(user.role === 'tpo' || f.owner_user_id === user.user_id) && (
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(f.file_id)}
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {files.length === 0 && (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                    No stored files match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
