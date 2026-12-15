import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Check, Circle, Clock3, Plus, RotateCcw } from 'lucide-react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

const COLUMNS = [
  { key: 'todo', label: 'To do', icon: Circle },
  { key: 'in_progress', label: 'In progress', icon: Clock3 },
  { key: 'done', label: 'Done', icon: Check },
];

const STATUS_ACTIONS = {
  todo: [
    { status: 'in_progress', label: 'Start', icon: ArrowRight, primary: true },
    { status: 'done', label: 'Complete', icon: Check },
  ],
  in_progress: [
    { status: 'done', label: 'Complete', icon: Check, primary: true },
    { status: 'todo', label: 'Move back', icon: RotateCcw },
  ],
  done: [
    { status: 'todo', label: 'Reopen', icon: RotateCcw, primary: true },
    { status: 'in_progress', label: 'Resume', icon: ArrowRight },
  ],
};

export default function Projects() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [updatingProjectId, setUpdatingProjectId] = useState('');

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
    setNotice('');
    setSaving(true);
    try {
      await http.post('/projects', form);
      setForm({ clientId: '', title: '', status: 'todo', memberIds: [] });
      setShowCreateForm(false);
      setNotice('Project created and added to the board.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to create project');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (projectId, status) => {
    setError('');
    setNotice('');
    setUpdatingProjectId(projectId);
    try {
      const res = await http.patch(`/projects/${projectId}/status`, { status });
      setProjects((prev) =>
        prev.map((p) => (p._id === projectId ? res.project : p))
      );
    } catch (err) {
      setError(err.message || 'Failed to update project status');
    } finally {
      setUpdatingProjectId('');
    }
  };

  return (
    <div className="projects-page">
      <header className="projects-heading">
        <div>
          <span className="panel-kicker">WORK MANAGEMENT</span>
          <h1>Projects</h1>
          <p>Move client work forward from kickoff to completion.</p>
        </div>
        <div className="projects-heading-actions">
          {!loading && <span className="projects-total">{projects.length} projects</span>}
          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary project-create-toggle"
              aria-expanded={showCreateForm}
              aria-controls="project-create-form"
              onClick={() => setShowCreateForm((open) => !open)}
            >
              <Plus size={17} />
              {showCreateForm ? 'Close form' : 'New project'}
            </button>
          )}
        </div>
      </header>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      {isAdmin && showCreateForm && (
        <section className="card project-create-panel" id="project-create-form" aria-labelledby="project-create-title">
          <div className="project-create-heading">
            <div>
              <span className="project-create-icon"><Plus size={18} /></span>
              <div>
                <h2 id="project-create-title">Create a project</h2>
                <p>Add it directly to the right stage on your board.</p>
              </div>
            </div>
          </div>
          {clients.length === 0 && (
            <p className="project-create-hint">
              Add a client before creating a project. <Link to="/clients">Go to clients <ArrowRight size={14} /></Link>
            </p>
          )}
          <form onSubmit={handleCreate} className="form-grid project-create-form">
            <div className="form-field">
              <label htmlFor="proj-client">Client</label>
              <select
                id="proj-client"
                className="select"
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                <option value="">Choose a client</option>
                {clients.map((client) => (
                  <option key={client._id} value={client._id}>
                    {client.company} ({client.name})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="proj-title">Project name</label>
              <input
                id="proj-title"
                className="input"
                required
                maxLength={160}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Website redesign"
              />
            </div>
            <div className="form-field">
              <label htmlFor="proj-status">Starting stage</label>
              <select
                id="proj-status"
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {COLUMNS.map((column) => (
                  <option key={column.key} value={column.key}>
                    {column.label}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="project-member-field">
              <legend>Assign team members <span>(optional)</span></legend>
              {teamMembers.length ? (
                <div className="project-member-options">
                  {teamMembers.map((member) => {
                    const checked = form.memberIds.includes(member._id);
                    return (
                      <label className={`project-member-option${checked ? ' selected' : ''}`} key={member._id}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setForm((current) => ({
                            ...current,
                            memberIds: checked
                              ? current.memberIds.filter((id) => id !== member._id)
                              : [...current.memberIds, member._id],
                          }))}
                        />
                        <span className="project-member-initial">
                          {member.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                        </span>
                        <span>{member.name}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="project-member-empty">No active team members available.</p>
              )}
            </fieldset>
            <div className="project-form-actions">
              <button type="submit" className="btn btn-primary" disabled={saving || clients.length === 0}>
                <Plus size={16} />
                {saving ? 'Creating...' : 'Create project'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreateForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <div className="loading-box">Loading projects...</div>
      ) : (
        <div className="kanban-grid" aria-label="Projects by status">
          {COLUMNS.map((column) => {
            const columnProjects = projects.filter((project) => project.status === column.key);
            const ColumnIcon = column.icon;
            return (
              <section key={column.key} className={`kanban-col kanban-col-${column.key}`} aria-labelledby={`project-column-${column.key}`}>
                <header className="kanban-col-header">
                  <div className="kanban-col-title">
                    <span className="kanban-col-icon"><ColumnIcon size={16} /></span>
                    <h2 id={`project-column-${column.key}`}>{column.label}</h2>
                    <span className={`badge badge-${column.key}`}>{columnProjects.length}</span>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      className="kanban-add-button"
                      aria-label={`Add project in ${column.label}`}
                      title={`Create project in ${column.label}`}
                      onClick={() => {
                        setForm((current) => ({ ...current, status: column.key }));
                        setShowCreateForm(true);
                      }}
                    >
                      <Plus size={16} />
                    </button>
                  )}
                </header>

                <div className="kanban-col-body">
                  {columnProjects.map((project) => {
                    const projectMembers = Array.isArray(project.members)
                      ? project.members.filter((member) => member && typeof member === 'object' && member.name)
                      : [];
                    const projectActions = STATUS_ACTIONS[project.status] || [];
                    const clientName = project.client?.company || project.client?.name;
                    const isUpdating = updatingProjectId === project._id;

                    return (
                      <article key={project._id} className={`project-card${isUpdating ? ' is-updating' : ''}`}>
                        <div className="project-card-heading">
                          <span className={`project-status-marker status-${column.key}`} aria-hidden="true" />
                          <h3 className="project-title">{project.title}</h3>
                        </div>
                        {clientName && (
                          <div className="project-client">
                            <Building2 size={14} />
                            <span>{clientName}</span>
                          </div>
                        )}
                        {projectMembers.length > 0 && (
                          <div className="project-team" aria-label={`Assigned to ${projectMembers.map((member) => member.name).join(', ')}`}>
                            <div className="project-team-avatars">
                              {projectMembers.slice(0, 3).map((member) => (
                                <span className="project-member-avatar" key={member._id} title={member.name}>
                                  {member.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                                </span>
                              ))}
                              {projectMembers.length > 3 && <span className="project-team-more">+{projectMembers.length - 3}</span>}
                            </div>
                            <span>{projectMembers.length} assigned</span>
                          </div>
                        )}
                        {isAdmin && (
                          <div className="status-actions">
                            {projectActions.map((action) => {
                              const ActionIcon = action.icon;
                              return (
                                <button
                                  key={action.status}
                                  type="button"
                                  className={`status-action-button${action.primary ? ' primary' : ''}`}
                                  aria-label={`${action.label} ${project.title}`}
                                  onClick={() => changeStatus(project._id, action.status)}
                                  disabled={isUpdating}
                                >
                                  <ActionIcon size={14} />
                                  {isUpdating ? 'Updating...' : action.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </article>
                    );
                  })}
                  {columnProjects.length === 0 && (
                    <div className="kanban-empty">
                      <span className="kanban-empty-icon"><ColumnIcon size={17} /></span>
                      <span>No projects here yet</span>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
