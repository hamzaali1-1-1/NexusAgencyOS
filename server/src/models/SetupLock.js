import mongoose from 'mongoose';

const setupLockSchema = new mongoose.Schema(
  { _id: { type: String, required: true } },
  { timestamps: true }
);

export const SetupLock = mongoose.model('SetupLock', setupLockSchema);
