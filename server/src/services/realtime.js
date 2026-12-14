import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';
import { ActivityLog } from '../models/ActivityLog.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';

const bus = new EventEmitter();
bus.setMaxListeners(100);

const MAX_RECENT_EVENTS = 25;
const recentEvents = [];
const recentAppMutations = new Map();
let changeStreamRef = null;

function pruneAppMutations(now) {
  for (const [key, expiresAt] of recentAppMutations.entries()) {
    if (expiresAt <= now) {
      recentAppMutations.delete(key);
    }
  }
}

/**
 * Broadcast an application event to connected SSE clients and store it in the recent feed.
 */
export function emitRealtimeEvent({
  type,
  entity,
  action,
  summary,
  clientId = null,
  docId = null,
  actorName = 'System',
  actorId = null,
  recipientUserId = null,
  recipientUserIds = [],
  payload = null,
  source = 'app',
}) {
  const now = Date.now();
  if (source === 'app' && entity && docId) {
    pruneAppMutations(now);
    recentAppMutations.set(`${entity}:${String(docId)}`, now + 3000);
  }

  const event = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    entity,
    action,
    summary,
    docId: docId ? String(docId) : null,
    clientId: clientId ? String(clientId) : null,
    actorName,
    payload,
    source,
    timestamp: new Date().toISOString(),
  };
  Object.defineProperties(event, {
    actorId: { value: actorId ? String(actorId) : null },
    recipientUserId: { value: recipientUserId ? String(recipientUserId) : null },
    recipientUserIds: { value: recipientUserIds.map(String) },
  });

  recentEvents.unshift(event);
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.length = MAX_RECENT_EVENTS;
  }

  bus.emit('event', event);
  if (source === 'app') {
    persistBusinessEvent({ event, actorId, recipientUserId, recipientUserIds }).catch((err) => {
      console.error('[Activity persistence]', err.message);
    });
  }
  return event;
}

async function persistBusinessEvent({ event, actorId, recipientUserId, recipientUserIds }) {
  await ActivityLog.create({
    actor: actorId || null,
    actorName: event.actorName,
    action: event.action,
    entity: event.entity,
    entityId: event.docId,
    clientId: event.clientId,
    summary: String(event.summary || `${event.entity} ${event.action}`).slice(0, 500),
  });

  const recipients = await User.find({
    active: true,
    $or: [
      { role: 'admin' },
      ...(event.clientId ? [{ role: 'client', clientId: event.clientId }] : []),
      ...(recipientUserId ? [{ _id: recipientUserId }] : []),
      ...(recipientUserIds.length ? [{ _id: { $in: recipientUserIds } }] : []),
    ],
  }).select('_id').lean();
  const uniqueRecipients = [...new Set(recipients.map((user) => String(user._id)))];
  if (uniqueRecipients.length) {
    await Notification.insertMany(uniqueRecipients.map((userId) => ({
      user: userId,
      type: event.type,
      entity: event.entity,
      entityId: event.docId,
      summary: String(event.summary || `${event.entity} ${event.action}`).slice(0, 500),
    })), { ordered: false });
  }
}

/**
 * Filter an event for the requesting user so client-role accounts only see their own client scope.
 */
export function isEventVisibleToUser(event, user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'member') return event.actorId === String(user._id) || event.recipientUserId === String(user._id) || event.recipientUserIds.includes(String(user._id));
  if (user.role === 'client') return Boolean(user.clientId) && event.clientId === String(user.clientId);
  return false;
}

/**
 * Return recent activity events visible to the given user.
 */
export function getRecentEventsForUser(user) {
  return recentEvents.filter((evt) => isEventVisibleToUser(evt, user));
}

/**
 * Subscribe a listener to real-time events. Returns an unsubscribe function.
 */
export function subscribeRealtime(listener) {
  bus.on('event', listener);
  return () => {
    bus.off('event', listener);
  };
}

const WATCHED_COLLECTIONS = new Set([
  'clients',
  'projects',
  'retainers',
  'timelogs',
  'invoices',
]);

const COLLECTION_ENTITY_MAP = {
  clients: 'client',
  projects: 'project',
  retainers: 'retainer',
  timelogs: 'timelog',
  invoices: 'invoice',
};

/**
 * Attach a MongoDB Change Stream listener when connected to a replica set (e.g. Atlas).
 * Falls back silently on standalone/in-memory MongoDB instances.
 */
export function startMongoChangeStream() {
  if (changeStreamRef || mongoose.connection.readyState !== 1) {
    return;
  }

  try {
    const db = mongoose.connection.db;
    if (!db || typeof db.watch !== 'function') return;

    const stream = db.watch([], { fullDocument: 'updateLookup' });

    stream.on('change', (change) => {
      const coll = change?.ns?.coll;
      if (!WATCHED_COLLECTIONS.has(coll)) return;

      const entity = COLLECTION_ENTITY_MAP[coll];
      const rawDocId = change.documentKey?._id ? String(change.documentKey._id) : null;
      if (rawDocId) {
        const key = `${entity}:${rawDocId}`;
        const expiresAt = recentAppMutations.get(key);
        if (expiresAt && expiresAt > Date.now()) {
          recentAppMutations.delete(key);
          return;
        }
      }

      const op = change.operationType;
      const action =
        op === 'insert'
          ? 'created'
          : op === 'delete'
            ? 'deleted'
            : 'updated';

      const doc = change.fullDocument;
      const clientId =
        entity === 'client'
          ? doc?._id || change.documentKey?._id
          : doc?.client || null;

      emitRealtimeEvent({
        type: `${entity}:sync`,
        entity,
        action,
        summary: `External MongoDB sync: ${entity} ${action}`,
        clientId,
        docId: rawDocId,
        actorName: 'MongoDB Atlas',
        source: 'changestream',
      });
    });

    stream.on('error', () => {
      // Standalone/in-memory MongoDB does not support change streams; app-level events continue working.
      changeStreamRef = null;
    });

    changeStreamRef = stream;
    console.log('MongoDB real-time change stream active');
  } catch {
    changeStreamRef = null;
  }
}
