import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    members: { type: [String], default: [] },
    expenses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Expense' }],
    transactions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' }],
  },
  { timestamps: true }
);

export const Group = mongoose.model('Group', groupSchema);