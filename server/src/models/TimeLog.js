import mongoose from 'mongoose';

const timeLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project is required'],
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: [true, 'Client is required'],
    },
    hours: {
      type: Number,
      required: [true, 'Hours are required'],
      min: [0.01, 'Hours must be greater than 0'],
      max: [24, 'Hours cannot exceed 24 per log'],
    },
    billable: {
      type: Boolean,
      default: true,
    },
    hourlyRateSnapshot: {
      type: Number,
      min: [0, 'Hourly rate cannot be negative'],
      default: null,
    },
    date: {
      type: Date,
      required: [true, 'Date is required'],
    },
    note: {
      type: String,
      default: '',
      trim: true,
    },
    invoiced: {
      type: Boolean,
      default: false,
    },
    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const TimeLog = mongoose.model('TimeLog', timeLogSchema);
