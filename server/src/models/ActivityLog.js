import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  actorName: { type: String, trim: true, maxlength: 120, default: 'System' },
  action: { type: String, required: true, maxlength: 80 },
  entity: { type: String, required: true, maxlength: 80, index: true },
  entityId: { type: String, default: null, index: true },
  clientId: { type: String, default: null, index: true },
  summary: { type: String, required: true, maxlength: 500 },
  createdAt: { type: Date, default: Date.now, index: true },
}, { versionKey: false });

activityLogSchema.index({ createdAt: -1, entity: 1 });
export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
