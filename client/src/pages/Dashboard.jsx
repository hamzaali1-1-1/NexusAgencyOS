import { useCallback, useEffect, useState } from 'react';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ArrowRight,
  Building2,
  CalendarDays,
  ClipboardList,
  Clock3,
  FilePlus2,
  FolderKanban,
  Gauge,
  Plus,
  ReceiptText,
  Timer,
  UsersRound,
} from 'lucide-react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';
import { formatCurrency } from '../utils/format';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function Dashboard() {
  const { user, workspaceSettings } = useAuth();
  const [summary, setSummary] = useState(null);
  const [hoursByClient, setHoursByClient] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReports = useCallback(async () => {
    try {
      const [summaryRes, hoursRes] = await Promise.all([http.get('/reports/summary'), http.get('/reports/hours-by-client')]);
      setSummary(summaryRes.summary);
      setHoursByClient(hoursRes.hoursByClient || []);
      setError('');
    } catch (err) { setError(err.message || 'Failed to load dashboard reports'); }
    finally { setLoading(false); }
  }, []);
  useRealtimeRefresh(fetchReports);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  if (loading) return <div className="loading-box">Loading your agency overview...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;

  const isClient = user?.role === 'client';
  const isMember = user?.role === 'member';
  const currency = workspaceSettings?.currency || 'USD';
  const timezone = workspaceSettings?.timezone || 'UTC';
  const today = new Date();
  const retainers = summary?.retainerHealth || [];
  const overLimit = retainers.filter((row) => row.overLimit).length;
  const totalProjects = summary?.totalProjects ?? 0;
  const completedProjects = summary?.projectsByStatus?.done ?? 0;
  const activeProjects = Math.max(0, totalProjects - completedProjects);
  const completionRate = totalProjects ? Math.round((completedProjects / totalProjects) * 100) : 0;
  const monthLabel = summary?.currentMonth
    ? new Date(`${summary.currentMonth}-01T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: timezone })
    : 'This month';
  const cards = [
    { label: 'Active projects', value: activeProjects, note: `${summary?.projectsByStatus?.in_progress ?? 0} in progress`, tone: 'blue', icon: FolderKanban },
    { label: 'Hours tracked', value: `${summary?.totalHours ?? 0}h`, note: `${summary?.uninvoicedHours ?? 0}h ready to invoice`, tone: 'violet', icon: Clock3 },
  ];
  if (!isClient && !isMember) cards.unshift({ label: 'Clients', value: summary?.totalClients ?? 0, note: 'Across your workspace', tone: 'cyan', icon: UsersRound });
  if (!isMember) cards.push({ label: isClient ? 'Open invoices' : 'Pending invoices', value: summary?.pendingInvoices ?? 0, note: `Payments received ${formatCurrency(summary?.totalBilled, currency)}`, tone: 'amber', icon: ReceiptText });

  const actions = isClient
    ? [
      { to: '/projects', icon: FolderKanban, title: 'Check project progress', text: 'Review project status and updates', action: 'View projects' },
      { to: '/invoices', icon: ReceiptText, title: 'Review invoices', text: 'See invoice details and payment history', action: 'Open invoices' },
      { to: '/retainers', icon: Gauge, title: 'View retainer usage', text: 'Check your monthly hours and plan', action: 'View retainers' },
    ]
    : isMember
      ? [
        { to: '/tasks', icon: ClipboardList, title: 'Review your tasks', text: 'See priorities and assigned work', action: 'Open tasks' },
        { to: '/time-logs', icon: Timer, title: 'Log your time', text: 'Record hours against client work', action: 'Log time' },
        { to: '/projects', icon: FolderKanban, title: 'Open project board', text: 'Check progress across your projects', action: 'View projects' },
      ]
      : [
        { to: '/time-logs', icon: Timer, title: 'Log team time', text: 'Record billable work for your clients', action: 'Log time' },
        { to: '/tasks', icon: ClipboardList, title: 'Review the task board', text: 'Check assignments and what needs attention', action: 'Open tasks' },
        { to: '/projects', icon: FolderKanban, title: 'Create a project', text: 'Plan and organize client work', action: 'View projects' },
        { to: '/invoices', icon: FilePlus2, title: 'Generate an invoice', text: 'Bill tracked work and review payments', action: 'Open invoices' },
        { to: '/clients', icon: Building2, title: 'Add a client', text: 'Create a client record in your workspace', action: 'View clients' },
      ];
  const heroActions = isClient
    ? [
      { to: '/projects', label: 'View projects', icon: FolderKanban },
      { to: '/invoices', label: 'Review invoices', icon: ReceiptText, secondary: true },
    ]
    : isMember
      ? [
        { to: '/time-logs', label: 'Log time', icon: Timer },
        { to: '/tasks', label: 'Open tasks', icon: ClipboardList, secondary: true },
      ]
      : [
        { to: '/projects', label: 'Create project', icon: Plus },
        { to: '/time-logs', label: 'Log time', icon: Timer, secondary: true },
      ];

  const chartData = {
    labels: hoursByClient.map((row) => row.company || row.clientName),
    datasets: [
      { label: 'Invoiced', data: hoursByClient.map((row) => row.invoicedHours), backgroundColor: '#f06435', borderRadius: 5, barThickness: 16 },
      { label: 'Uninvoiced', data: hoursByClient.map((row) => row.uninvoicedHours), backgroundColor: '#f4c3ae', borderRadius: 5, barThickness: 16 },
    ],
  };
  const chartOptions = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', align: 'start', labels: { usePointStyle: true, boxWidth: 8, padding: 18, color: '#716e68', font: { family: 'inherit', size: 11 } } }, tooltip: { backgroundColor: '#1b1a18', padding: 10, callbacks: { label: (item) => ` ${item.dataset.label}: ${item.raw}h` } } },
    scales: { x: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { color: '#716e68', font: { family: 'inherit', size: 11 } } }, y: { stacked: true, beginAtZero: true, grid: { color: '#ede9e2' }, border: { display: false }, ticks: { color: '#716e68', font: { family: 'inherit', size: 11 }, precision: 0 } } },
  };

  return <div className="dashboard">
    <section className="dash-hero">
      <div className="dash-hero-main">
        <div className="dash-hero-meta">
          <span className="eyebrow">WORKSPACE OVERVIEW <span className="live-dot" /> LIVE</span>
          <span className="dash-today"><CalendarDays size={15} />{today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: timezone })}</span>
        </div>
        <h1>Good to see you, {user?.name?.split(' ')[0]}.</h1>
        <p>Here’s what’s happening across your client work today.</p>
        <div className="dash-hero-actions">
          {heroActions.map((action) => (
            <Link
              key={action.label}
              to={action.to}
              className={`dash-hero-button${action.secondary ? ' secondary' : ''}`}
            >
              <action.icon size={16} strokeWidth={2} />
              {action.label}
              {action.secondary && <ArrowUpRight size={14} />}
            </Link>
          ))}
        </div>
      </div>
      <aside className="dash-hero-progress" aria-label="Project completion summary">
        <span className="hero-progress-label">PROJECTS COMPLETED</span>
        <strong>{totalProjects ? `${completionRate}%` : '—'}</strong>
        <small>{totalProjects ? `${completedProjects} of ${totalProjects} projects complete` : 'No project data yet'}</small>
        <div className="hero-progress-track" role="progressbar" aria-label="Project completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow={completionRate}>
          <span style={{ width: `${completionRate}%` }} />
        </div>
      </aside>
    </section>

    <section className="dash-stat-grid" aria-label="Workspace summary">
      {cards.map((card) => <article className={`dash-stat ${card.tone}`} key={card.label}><div className="dash-stat-top"><span>{card.label}</span><span className="dash-stat-icon"><card.icon size={17} strokeWidth={1.9} /></span></div><strong className="dash-stat-value">{card.value}</strong><small>{card.note}</small></article>)}
    </section>

    <section className="dash-main-grid">
      <article className="dash-panel chart-panel"><div className="panel-heading"><div><span className="panel-kicker">UTILIZATION</span><h2>Hours by client</h2><p>Logged work, split by invoice status</p></div><span className="panel-period">{monthLabel}</span></div>{hoursByClient.length ? <div className="dash-chart"><Bar data={chartData} options={chartOptions} /></div> : <div className="dash-empty"><span><Clock3 size={19} /></span><strong>No time logged yet</strong><p>Client hours will appear here as your team tracks work.</p></div>}</article>

      <article className="dash-panel retainer-panel"><div className="panel-heading"><div><span className="panel-kicker">MONTHLY CAPACITY</span><h2>Retainer health</h2><p>{overLimit ? `${overLimit} client${overLimit > 1 ? 's' : ''} over allocation` : 'Hours used against monthly plans'}</p></div><Link to="/retainers" className="text-link">View all <ArrowUpRight size={14} /></Link></div>
        {retainers.length ? <div className="retainer-list">{retainers.slice(0, 4).map((row) => { const pct = row.allocated > 0 ? Math.min(100, Math.round(row.used / row.allocated * 100)) : 100; return <div className="retainer-row" key={row.clientId}><div className="retainer-row-top"><strong>{row.company || row.clientName}</strong><span className={row.overLimit ? 'usage-over' : ''}>{row.used} <i>/ {row.allocated}h</i></span></div><div className="mini-progress"><span className={row.overLimit ? 'over' : ''} style={{ width: `${pct}%` }} /></div><small>{row.overLimit ? 'Over plan' : `${row.remaining}h remaining`}</small></div>; })}</div> : <div className="dash-empty compact"><span><Gauge size={19} /></span><strong>{isClient ? 'No retainer plan yet' : 'No active retainers'}</strong><p>{isClient ? 'There is no active retainer linked to your account.' : 'Create a monthly plan to track client capacity.'}</p>{!isClient && <Link to="/retainers" className="text-link">Set up a retainer <ArrowUpRight size={14} /></Link>}</div>}
      </article>
    </section>

    <section className="workflow-section" aria-labelledby="workflow-title">
      <div className="section-heading">
        <div>
          <span className="panel-kicker">WORKFLOW SHORTCUTS</span>
          <h2 id="workflow-title">{isClient ? 'Your workspace' : 'Move work forward'}</h2>
          <p>Jump directly to the work that needs your attention.</p>
        </div>
      </div>
      <div className={`quick-action-grid ${isClient ? 'client-actions' : ''}`}>
        {actions.map((action) => (
          <Link to={action.to} className="quick-action" key={action.title}>
            <span className="quick-action-icon"><action.icon size={18} strokeWidth={1.9} /></span>
            <span className="quick-action-copy">
              <strong>{action.title}</strong>
              <small>{action.text}</small>
              <span className="quick-action-cta">{action.action}<ArrowRight size={14} /></span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  </div>;
}
