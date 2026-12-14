import mongoose from 'mongoose';

const passwordResetSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  usedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

export const PasswordReset = mongoose.model('PasswordReset', passwordResetSchema);
