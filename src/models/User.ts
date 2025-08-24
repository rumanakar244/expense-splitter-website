import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    trustScore: { type: Number, default: 100 },
    badges: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);