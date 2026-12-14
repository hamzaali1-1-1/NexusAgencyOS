import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 4000, default: '' },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  status: { type: String, enum: ['todo', 'in_progress', 'in_review', 'completed', 'blocked'], default: 'todo', index: true },
  dueDate: { type: Date, default: null },
  estimatedHours: { type: Number, min: 0, default: 0 },
}, { timestamps: true, toJSON: { transform(_doc, ret) { delete ret.__v; return ret; } } });

taskSchema.index({ project: 1, status: 1, dueDate: 1 });
taskSchema.index({ title: 1 });
export const Task = mongoose.model('Task', taskSchema);
