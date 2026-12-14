import { useEffect, useState } from 'react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

const COLUMNS = [
  { key: 'todo', label: 'To Do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

export default function Projects() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [teamMembers, setTeamMembers] = useState([]);
  const [form, setForm] = useState({ clientId: '', title: '', status: 'todo', memberIds: [] });

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const requests = [http.get('/projects'), http.get('/clients')];
      if (isAdmin) requests.push(http.get('/users'));
      const [projRes, clientRes, userRes] = await Promise.all(requests);
      setProjects(projRes.projects || []);
      setClients(clientRes.clients || []);
      if (userRes) setTeamMembers((userRes.users || []).filter((teamMember) => teamMember.role === 'member' && teamMember.active !== false));
    } catch (err) {
      setError(err.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useRealtimeRefresh(loadData);

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await http.post('/projects', form);
      setForm({ clientId: '', title: '', status: 'todo', memberIds: [] });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to create project');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (projectId, status) => {
    setError('');
    try {
      const res = await http.patch(`/projects/${projectId}/status`, { status });
      setProjects((prev) =>
        prev.map((p) => (p._id === projectId ? res.project : p))
      );
    } catch (err) {
      setError(err.message || 'Failed to update project status');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Projects</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {isAdmin && (
        <div className="card">
          <h2>Create Project</h2>
          <form onSubmit={handleCreate} className="form-grid">
            <div className="form-field">
              <label htmlFor="proj-client">Client</label>
              <select
                id="proj-client"
                className="select"
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                <option value="">Select client...</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company} ({c.name})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="proj-title">Title</label>
              <input
                id="proj-title"
                className="input"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Website Redesign"
              />
            </div>
            <div className="form-field">
              <label htmlFor="proj-status">Initial Status</label>
              <select
                id="proj-status"
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {COLUMNS.map((col) => (
                  <option key={col.key} value={col.key}>
                    {col.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="proj-members">Assigned team members</label>
              <select
                id="proj-members"
                className="select"
                multiple
                value={form.memberIds}
                onChange={(e) => setForm({
                  ...form,
                  memberIds: Array.from(e.target.selectedOptions, (option) => option.value),
                })}
              >
                {teamMembers.map((member) => (
                  <option key={member._id} value={member._id}>{member.name}</option>
                ))}
              </select>
              <small className="team-help">Hold Ctrl (Windows) or Command (Mac) to select several people.</small>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Adding...' : 'Add Project'}
            </button>
          </form>
        </div>
      )}

      {loading ? (
        <div className="loading-box">Loading projects...</div>
      ) : (
        <div className="kanban-grid">
          {COLUMNS.map((col) => {
            const colProjects = projects.filter((p) => p.status === col.key);
            return (
              <div key={col.key} className="kanban-col">
                <div className="kanban-col-header">
                  <span>{col.label}</span>
                  <span className={`badge badge-${col.key}`}>{colProjects.length}</span>
                </div>

                {colProjects.map((project) => (
                  <div key={project._id} className="project-card">
                    <div className="project-title">{project.title}</div>
                    <div className="project-client">
                      {project.client?.company || project.client?.name || 'Client'}
                    </div>
                    {isAdmin && (
                      <div className="status-actions">
                        {COLUMNS.filter((target) => target.key !== project.status).map((target) => (
                          <button
                            key={target.key}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => changeStatus(project._id, target.key)}
                          >
                            Move to {target.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {colProjects.length === 0 && (
                  <p style={{ color: '#64748b', fontSize: '0.88rem' }}>No projects in {col.label}.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
