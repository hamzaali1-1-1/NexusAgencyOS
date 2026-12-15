import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

const columns = [
  ['todo', 'To do'], ['in_progress', 'In progress'], ['in_review', 'In review'], ['blocked', 'Blocked'], ['completed', 'Completed'],
];

export default function Tasks() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [projectFilter, setProjectFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ title: '', projectId: '', assigneeId: '', priority: 'medium', dueDate: '', estimatedHours: '' });

  const load = useCallback(async () => {
    try {
      const query = projectFilter ? `?projectId=${encodeURIComponent(projectFilter)}` : '';
      const [taskData, projectData] = await Promise.all([http.get(`/tasks${query}`), http.get('/projects')]);
      setTasks(taskData.tasks || []);
      setProjects(projectData.projects || []);
      if (user?.role === 'admin') {
        const teamData = await http.get('/users');
        setMembers((teamData.users || []).filter((member) => member.role === 'member' && member.active));
      }
      setError('');
    } catch (err) { setError(err.message || 'Unable to load tasks'); }
    finally { setLoading(false); }
  }, [projectFilter, user?.role]);

  useEffect(() => { load(); }, [load]);
  useRealtimeRefresh(load);

  const projectMembers = useMemo(() => projects.find((project) => String(project._id) === form.projectId)?.members || [], [projects, form.projectId]);
  const assignable = members.filter((member) => projectMembers.some((projectMember) => String(projectMember._id || projectMember) === String(member._id)));

  const createTask = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const result = await http.post('/tasks', { ...form, dueDate: form.dueDate || null, estimatedHours: Number(form.estimatedHours || 0), assigneeId: form.assigneeId || null });
      setTasks((current) => [result.task, ...current]);
      setForm({ title: '', projectId: '', assigneeId: '', priority: 'medium', dueDate: '', estimatedHours: '' });
      setNotice('Task created.');
    } catch (err) { setError(err.message || 'Unable to create task'); }
    finally { setSaving(false); }
  };

  const changeStatus = async (task, status) => {
    setError(''); setNotice('');
    try {
      const result = await http.patch(`/tasks/${task._id}`, { status });
      setTasks((current) => current.map((item) => item._id === task._id ? result.task : item));
    } catch (err) { setError(err.message || 'Unable to update task'); }
  };

  return <div className="tasks-page">
    <div className="page-header"><div><span className="panel-kicker">WORK MANAGEMENT</span><h1>Tasks</h1><p>Track assigned work and keep project details moving.</p></div>
      <label className="task-filter">Project <select className="select" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}><option value="">All projects</option>{projects.map((project) => <option key={project._id} value={project._id}>{project.title}</option>)}</select></label>
    </div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}{notice && <div className="alert alert-success" role="status">{notice}</div>}
    {user?.role === 'admin' && <section className="card task-create"><div className="card-heading"><span className="card-heading-icon"><ClipboardList size={19} aria-hidden="true" /></span><div><h2>Create a task</h2><p>Assign work, set priority and add a due date for your team.</p></div></div><form className="task-form" onSubmit={createTask}>
      <div className="form-field task-title-field"><label htmlFor="task-title">Task title</label><input id="task-title" className="input" maxLength="160" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Prepare launch assets" /></div>
      <div className="form-field"><label htmlFor="task-project">Project</label><select id="task-project" className="select" required value={form.projectId} onChange={(event) => setForm({ ...form, projectId: event.target.value, assigneeId: '' })}><option value="">Choose project</option>{projects.map((project) => <option key={project._id} value={project._id}>{project.title}</option>)}</select></div>
      <div className="form-field"><label htmlFor="task-assignee">Assignee</label><select id="task-assignee" className="select" value={form.assigneeId} onChange={(event) => setForm({ ...form, assigneeId: event.target.value })}><option value="">Unassigned</option>{assignable.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}</select></div>
      <div className="form-field"><label htmlFor="task-priority">Priority</label><select id="task-priority" className="select" value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
      <div className="form-field"><label htmlFor="task-due">Due date</label><input id="task-due" className="input" type="date" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></div>
      <div className="form-field"><label htmlFor="task-estimate">Estimate (hours)</label><input id="task-estimate" className="input" type="number" min="0" step="0.25" value={form.estimatedHours} onChange={(event) => setForm({ ...form, estimatedHours: event.target.value })} /></div>
      <button className="btn btn-primary" disabled={saving || !projects.length}>{saving ? 'Creating…' : <><Plus size={16} aria-hidden="true" /> Add task</>}</button>
    </form></section>}
    {loading ? <div className="loading-box">Loading tasks…</div> : tasks.length === 0 ? <section className="card task-empty"><strong>No tasks to show</strong><p>Tasks assigned to your projects will appear here.</p></section> : <div className="task-board">{columns.map(([status, label]) => {
      const group = tasks.filter((task) => task.status === status);
      return <section className="task-column" key={status}><div className="task-column-heading"><h2>{label}</h2><span>{group.length}</span></div>{group.length ? group.map((task) => <article className="task-card" key={task._id}>
        <div className="task-card-top"><span className={`task-priority priority-${task.priority}`}>{task.priority}</span>{task.dueDate && <time dateTime={task.dueDate}>{new Date(task.dueDate).toLocaleDateString()}</time>}</div>
        <h3>{task.title}</h3><p>{task.project?.title || 'Project'}</p>{task.description && user?.role !== 'client' && <p className="task-description">{task.description}</p>}
        <div className="task-card-bottom"><span>{user?.role === 'client' ? '' : task.assignee?.name || 'Unassigned'}{task.estimatedHours ? ` · ${task.estimatedHours}h` : ''}</span>{user?.role !== 'client' && <select aria-label={`Status for ${task.title}`} className="select task-status" value={task.status} onChange={(event) => changeStatus(task, event.target.value)}>{columns.map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select>}</div>
      </article>) : <div className="task-column-empty">No tasks</div>}</section>;
    })}</div>}
  </div>;
}
