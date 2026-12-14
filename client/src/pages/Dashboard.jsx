import { useCallback, useEffect, useState } from 'react';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  Clock3,
  FilePlus2,
  FolderKanban,
  Gauge,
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
  const cards = [
    { label: isClient ? 'Projects' : 'Active projects', value: summary?.totalProjects ?? 0, note: `${summary?.projectsByStatus?.in_progress ?? 0} in progress`, tone: 'blue', icon: FolderKanban },
    { label: 'Hours tracked', value: `${summary?.totalHours ?? 0}h`, note: `${summary?.uninvoicedHours ?? 0}h ready to invoice`, tone: 'violet', icon: Clock3 },
  ];
  if (!isClient && !isMember) cards.unshift({ label: 'Clients', value: summary?.totalClients ?? 0, note: 'Across your workspace', tone: 'cyan', icon: UsersRound });
  if (!isMember) cards.push({ label: isClient ? 'Open invoices' : 'Pending invoices', value: summary?.pendingInvoices ?? 0, note: `Payments received ${formatCurrency(summary?.totalBilled, currency)}`, tone: 'amber', icon: ReceiptText });

  const actions = isClient
    ? [{ to: '/projects', icon: FolderKanban, title: 'View projects', text: 'Check your project progress' }, { to: '/invoices', icon: ReceiptText, title: 'View invoices', text: 'Review invoices and download PDFs' }]
    : isMember
      ? [{ to: '/projects', icon: FolderKanban, title: 'Open project board', text: 'See what the team is working on' }, { to: '/time-logs', icon: Timer, title: 'Log your time', text: 'Keep client hours up to date' }]
      : [{ to: '/clients', icon: Building2, title: 'Add a client', text: 'Create a client workspace record' }, { to: '/retainers', icon: Gauge, title: 'Set a retainer', text: 'Allocate monthly hours and rates' }, { to: '/projects', icon: FolderKanban, title: 'Plan a project', text: 'Organize work on the project board' }, { to: '/time-logs', icon: Timer, title: 'Log team time', text: 'Track billable work as it happens' }, { to: '/invoices', icon: FilePlus2, title: 'Create an invoice', text: 'Bill tracked work and export a PDF' }];

  const chartData = {
    labels: hoursByClient.map((row) => row.company || row.clientName),
    datasets: [
      { label: 'Invoiced', data: hoursByClient.map((row) => row.invoicedHours), backgroundColor: '#8977f5', borderRadius: 5, barThickness: 16 },
      { label: 'Uninvoiced', data: hoursByClient.map((row) => row.uninvoicedHours), backgroundColor: '#d8d2ff', borderRadius: 5, barThickness: 16 },
    ],
  };
  const chartOptions = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', align: 'start', labels: { usePointStyle: true, boxWidth: 8, padding: 18, color: '#77768c', font: { family: 'inherit', size: 11 } } }, tooltip: { backgroundColor: '#211d36', padding: 10, callbacks: { label: (item) => ` ${item.dataset.label}: ${item.raw}h` } } },
    scales: { x: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { color: '#858397', font: { family: 'inherit', size: 11 } } }, y: { stacked: true, beginAtZero: true, grid: { color: '#f0eff5' }, border: { display: false }, ticks: { color: '#858397', font: { family: 'inherit', size: 11 }, precision: 0 } } },
  };

  return <div className="dashboard">
    <section className="dash-hero">
      <div><div className="eyebrow">AGENCY OVERVIEW <span className="live-dot" /> LIVE WORKSPACE</div><h1>Good to see you, {user?.name?.split(' ')[0]}.</h1><p>Here’s what’s happening across your client work today.</p></div>
      <div className="hero-date"><span className="hero-date-icon"><CalendarDays size={18} /></span><span><strong>{today.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: timezone })}</strong><small>{today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', timeZone: timezone })}</small></span></div>
    </section>

    <section className="dash-stat-grid" aria-label="Workspace summary">
      {cards.map((card) => <article className={`dash-stat ${card.tone}`} key={card.label}><div className="dash-stat-top"><span>{card.label}</span><span className="dash-stat-icon"><card.icon size={17} strokeWidth={1.9} /></span></div><strong className="dash-stat-value">{card.value}</strong><small>{card.note}</small></article>)}
    </section>

    <section className="dash-main-grid">
      <article className="dash-panel chart-panel"><div className="panel-heading"><div><span className="panel-kicker">UTILIZATION</span><h2>Hours by client</h2><p>Logged work, split by invoice status</p></div><span className="panel-period">{summary?.currentMonth || 'This month'}</span></div>{hoursByClient.length ? <div className="dash-chart"><Bar data={chartData} options={chartOptions} /></div> : <div className="dash-empty"><span><Clock3 size={19} /></span><strong>No time logged yet</strong><p>Client hours will appear here as your team tracks work.</p></div>}</article>

      <article className="dash-panel retainer-panel"><div className="panel-heading"><div><span className="panel-kicker">MONTHLY CAPACITY</span><h2>Retainer health</h2><p>{overLimit ? `${overLimit} client${overLimit > 1 ? 's' : ''} over allocation` : 'Hours used against monthly plans'}</p></div><Link to="/retainers" className="text-link">View all <ArrowUpRight size={14} /></Link></div>
        {retainers.length ? <div className="retainer-list">{retainers.slice(0, 4).map((row) => { const pct = row.allocated > 0 ? Math.min(100, Math.round(row.used / row.allocated * 100)) : 100; return <div className="retainer-row" key={row.clientId}><div className="retainer-row-top"><strong>{row.company || row.clientName}</strong><span className={row.overLimit ? 'usage-over' : ''}>{row.used} <i>/ {row.allocated}h</i></span></div><div className="mini-progress"><span className={row.overLimit ? 'over' : ''} style={{ width: `${pct}%` }} /></div><small>{row.overLimit ? 'Over plan' : `${row.remaining}h remaining`}</small></div>; })}</div> : <div className="dash-empty compact"><span><Gauge size={19} /></span><strong>No active retainers</strong><p>Set monthly hours to start tracking capacity.</p>{!isClient && <Link to="/retainers" className="text-link">Set up a retainer →</Link>}</div>}
      </article>
    </section>

    <section className="workflow-section"><div className="section-heading"><div><span className="panel-kicker">KEEP THINGS MOVING</span><h2>Quick actions</h2></div>{!isClient && <span className="workflow-hint">Your workflow <b>01</b> <i>—</i> <b>05</b></span>}</div><div className={`quick-action-grid ${isClient ? 'client-actions' : ''}`}>{actions.map((action, index) => <Link to={action.to} className="quick-action" key={action.title}><span className="quick-action-icon"><action.icon size={17} strokeWidth={1.9} /></span><span className="quick-action-copy"><strong>{action.title}</strong><small>{action.text}</small></span>{!isClient && <span className="quick-step">0{index + 1}</span>}</Link>)}</div></section>
  </div>;
}
