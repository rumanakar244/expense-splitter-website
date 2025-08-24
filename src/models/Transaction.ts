import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema(
  {
    payer: { type: String, required: true },
    receiver: { type: String, required: true },
    amount: { type: Number, required: true },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const Transaction = mongoose.model('Transaction', transactionSchema);