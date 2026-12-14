import mongoose from 'mongoose';

const workspaceSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'workspace' },
    workspaceName: { type: String, required: true, trim: true, maxlength: 80, default: 'Nexus AgencyOS' },
    currency: { type: String, enum: ['USD', 'PKR', 'GBP', 'EUR'], default: 'USD' },
    timezone: { type: String, required: true, default: 'UTC' },
  },
  { timestamps: true }
);

export const WorkspaceSettings = mongoose.model('WorkspaceSettings', workspaceSettingsSchema);
