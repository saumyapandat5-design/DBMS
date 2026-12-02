import React, { useEffect, useState } from 'react';
import { Database, Play, Table2, Zap } from 'lucide-react';
import { apiFetch } from '../api';

export default function DbmsLab() {
  const [schema, setSchema] = useState(null);
  const [sql, setSql] = useState('SELECT * FROM v_department_placement_stats ORDER BY placement_percentage DESC;');
  const [queryResult, setQueryResult] = useState(null);
  const [error, setError] = useState('');
  const [subTab, setSubTab] = useState('sql');

  useEffect(() => {
    apiFetch('/api/dbms/schema')
      .then((data) => {
        setSchema(data);
        if (data.presets?.length > 0) {
          setSql(data.presets[0].sql);
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  async function runQuery(customSql) {
    const queryToRun = customSql ?? sql;
    setError('');
    try {
      const data = await apiFetch('/api/dbms/query', {
        method: 'POST',
        body: JSON.stringify({ sql: queryToRun }),
      });
      setQueryResult(data);
    } catch (err) {
      setError(err.message);
      setQueryResult(null);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>DBMS Architecture & Live SQL Inspector</h2>
          <p>
            Explore normalized 3NF tables, foreign keys, views, triggers, indexes, and run read-only SQL queries.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`btn ${subTab === 'sql' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubTab('sql')}
          >
            <Play size={14} /> SQL Query Console
          </button>
          <button
            className={`btn ${subTab === 'tables' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubTab('tables')}
          >
            <Table2 size={14} /> Schema & FKs ({schema?.tables?.length || 0})
          </button>
          <button
            className={`btn ${subTab === 'objects' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubTab('objects')}
          >
            <Zap size={14} /> Views, Triggers & Indexes
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {subTab === 'sql' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Database size={17} /> Preset Analytical Queries (Click to Load & Run)
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {(schema?.presets || []).map((p) => (
                <button
                  key={p.id}
                  className="btn btn-sm btn-secondary"
                  onClick={() => {
                    setSql(p.sql);
                    runQuery(p.sql);
                  }}
                  title={p.description}
                >
                  {p.title}
                </button>
              ))}
            </div>

            <textarea
              className="sql-editor"
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              spellCheck={false}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
              <small style={{ color: 'var(--text-muted)' }}>
                Supports read-only <code>SELECT</code>, <code>WITH</code>, <code>EXPLAIN QUERY PLAN</code>, and{' '}
                <code>PRAGMA</code>.
              </small>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => runQuery(`EXPLAIN QUERY PLAN ${sql.replace(/;\s*$/, '')}`)}
                >
                  Explain Query Plan
                </button>
                <button className="btn btn-primary" onClick={() => runQuery()}>
                  <Play size={14} /> Execute SQL
                </button>
              </div>
            </div>
          </div>

          {queryResult && (
            <div className="card">
              <div className="card-title">
                <span>Query Output</span>
                <span className="badge badge-success">
                  {queryResult.rowCount} rows • {queryResult.durationMs} ms
                </span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      {queryResult.columns.map((col) => (
                        <th key={col}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {queryResult.rows.map((row, idx) => (
                      <tr key={idx}>
                        {queryResult.columns.map((col) => (
                          <td key={col}>{row[col] === null ? <em style={{ color: '#94a3b8' }}>NULL</em> : String(row[col])}</td>
                        ))}
                      </tr>
                    ))}
                    {queryResult.rows.length === 0 && (
                      <tr>
                        <td colSpan={Math.max(1, queryResult.columns.length)} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                          Query returned 0 rows.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'tables' && schema && (
        <div className="grid-2">
          {schema.tables.map((t) => (
            <div className="card" key={t.name}>
              <div className="card-title">
                <code>{t.name}</code>
                <span className="badge badge-primary">{t.row_count} rows</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Column</th>
                      <th>Type</th>
                      <th>Constraints</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.columns.map((c) => (
                      <tr key={c.name}>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td>
                          <code>{c.type || 'ANY'}</code>
                        </td>
                        <td>
                          {c.pk > 0 && <span className="badge badge-success">PK</span>}{' '}
                          {c.notnull === 1 && <span className="badge badge-neutral">NOT NULL</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {t.foreign_keys.length > 0 && (
                <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                  <strong>Foreign Keys:</strong>{' '}
                  {t.foreign_keys.map((fk, i) => (
                    <span key={i} className="badge badge-info" style={{ marginRight: 6, marginTop: 4 }}>
                      {fk.from} → {fk.table}.{fk.to}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {subTab === 'objects' && schema && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-title">SQL Views ({schema.views.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {schema.views.map((v) => (
                <div key={v.name}>
                  <strong style={{ display: 'block', marginBottom: 4 }}>{v.name}</strong>
                  <pre className="sql-code">{v.sql}</pre>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-title">Automated Triggers ({schema.triggers.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {schema.triggers.map((tr) => (
                <div key={tr.name}>
                  <strong style={{ display: 'block', marginBottom: 4 }}>
                    {tr.name} <span className="badge badge-info">ON {tr.tbl_name}</span>
                  </strong>
                  <pre className="sql-code">{tr.sql}</pre>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-title">Indexes ({schema.indexes.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {schema.indexes.map((ix) => (
                <div key={ix.name}>
                  <strong>{ix.name}</strong> <span className="badge badge-neutral">{ix.tbl_name}</span>
                  <pre className="sql-code">{ix.sql}</pre>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
