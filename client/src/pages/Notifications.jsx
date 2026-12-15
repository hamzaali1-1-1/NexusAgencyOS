import { useCallback, useEffect, useState } from 'react';
import { Activity, Bell, Check, CheckCheck } from 'lucide-react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';

export default function Notifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [activities, setActivities] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const requests = [http.get('/notifications'), http.get('/activity')];
      const [notificationData, activityData] = await Promise.all(requests);
      setNotifications(notificationData.notifications || []);
      setUnreadCount(notificationData.unreadCount || 0);
      setActivities(activityData?.activities || []);
      setError('');
    } catch (err) { setError(err.message || 'Unable to load your updates'); }
    finally { setLoading(false); }
  }, [user?.role]);

  useEffect(() => { load(); }, [load]);

  const markRead = async (id) => {
    try {
      await http.patch(`/notifications/${id}/read`, {});
      setNotifications((items) => items.map((item) => item._id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (err) { setError(err.message || 'Unable to update notification'); }
  };

  const markAllRead = async () => {
    try {
      await http.patch('/notifications/all/read', {});
      setNotifications((items) => items.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      setUnreadCount(0);
    } catch (err) { setError(err.message || 'Unable to update notifications'); }
  };

  return <div className="notifications-page">
    <div className="page-header"><div><span className="panel-kicker">UPDATES & ACTIVITY</span><h1>Notifications</h1><p>{unreadCount} unread update{unreadCount === 1 ? '' : 's'} for your account.</p></div>{unreadCount > 0 && <button className="btn btn-secondary" onClick={markAllRead}><CheckCheck size={15} aria-hidden="true" /> Mark all as read</button>}</div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {loading ? <div className="loading-box">Loading updates…</div> : <div className="notifications-layout">
      <section className="card"><div className="card-heading"><span className="card-heading-icon"><Bell size={19} aria-hidden="true" /></span><div><h2>Your notifications</h2><p>Important updates about your workspace and client work.</p></div></div>{notifications.length ? <ul className="notification-list">{notifications.map((item) => <li className={item.readAt ? 'notification-read' : 'notification-unread'} key={item._id}><span className="notification-mark" /><div className="notification-copy"><strong>{item.summary}</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div>{!item.readAt && <button className="btn btn-secondary btn-sm" onClick={() => markRead(item._id)}><Check size={13} aria-hidden="true" /> Mark read</button>}</li>)}</ul> : <div className="notification-empty">No notifications yet.</div>}</section>
      <section className="card"><div className="card-heading"><span className="card-heading-icon"><Activity size={19} aria-hidden="true" /></span><div><h2>{user?.role === 'admin' ? 'Workspace activity' : user?.role === 'client' ? 'Project activity' : 'Your activity'}</h2><p>A recent timeline of work and changes.</p></div></div>{activities.length ? <ul className="notification-list activity-list">{activities.map((item) => <li key={item._id}><span className="activity-initial">{(item.actorName || 'S').slice(0, 1).toUpperCase()}</span><div className="notification-copy"><strong>{item.summary}</strong><small>{item.actorName} · {new Date(item.createdAt).toLocaleString()}</small></div></li>)}</ul> : <div className="notification-empty">Recent activity will appear here.</div>}</section>
    </div>}
  </div>;
}
