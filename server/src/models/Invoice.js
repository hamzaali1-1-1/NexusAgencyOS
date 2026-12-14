import mongoose from 'mongoose';

const invoiceItemSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
    },
    hours: {
      type: Number,
      required: true,
      min: 0,
    },
    rate: {
      type: Number,
      required: true,
      min: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 0.01 },
  paidAt: { type: Date, required: true, default: Date.now },
  method: { type: String, enum: ['bank_transfer', 'cash', 'card', 'other'], default: 'other' },
  reference: { type: String, trim: true, maxlength: 120, default: '' },
  note: { type: String, trim: true, maxlength: 500, default: '' },
}, { _id: false });

const invoiceSchema = new mongoose.Schema(
  {
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: [true, 'Client is required'],
    },
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice number is required'],
      unique: true,
      trim: true,
    },
    generationKey: { type: String, unique: true, sparse: true, select: false },
    periodStart: {
      type: Date,
      required: [true, 'Period start is required'],
    },
    periodEnd: {
      type: Date,
      required: [true, 'Period end is required'],
    },
    items: {
      type: [invoiceItemSchema],
      default: [],
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: { type: Number, min: 0, default: 0 },
    payments: { type: [paymentSchema], default: [] },
    currency: {
      type: String,
      enum: ['USD', 'PKR', 'GBP', 'EUR'],
      default: 'USD',
      required: true,
    },
    workspaceName: {
      type: String,
      trim: true,
      default: 'Nexus AgencyOS',
    },
    status: {
      type: String,
      enum: ['draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled'],
      default: 'draft',
      required: true,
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

export const Invoice = mongoose.model('Invoice', invoiceSchema);
