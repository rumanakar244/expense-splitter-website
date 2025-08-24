const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/splitx';
const PORT = Number(process.env.PORT || 4000);

// Models
const User = require('./models/User');
const Group = require('./models/Group');
const Expense = require('./models/Expense');
const Transaction = require('./models/Transaction');

app.get('/health', (_req, res) => res.json({ ok: true }));

// Users
app.post('/users', async (req, res) => {
  try {
    const { name, email } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
    const existing = await User.findOne({ email });
    if (existing) return res.status(200).json(existing);
    const user = await User.create({ name, email, trustScore: 100, badges: ['New Member'] });
    res.status(201).json(user);
  } catch (e) {
    res.status(500).json({ error: e.message || 'Failed to create user' });
  }
});

app.get('/users', async (_req, res) => {
  const users = await User.find();
  res.json(users);
});

// Groups
app.post('/groups', async (req, res) => {
  try {
    const { name, members } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });
    const group = await Group.create({ name, members: members || [], expenses: [], transactions: [] });
    res.status(201).json(group);
  } catch (e) {
    res.status(500).json({ error: e.message || 'Failed to create group' });
  }
});

app.get('/groups', async (_req, res) => {
  const groups = await Group.find().sort({ createdAt: -1 });
  res.json(groups);
});

app.get('/groups/:id', async (req, res) => {
  const group = await Group.findById(req.params.id);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  res.json(group);
});

app.post('/groups/:id/members', async (req, res) => {
  const { memberName } = req.body;
  const group = await Group.findById(req.params.id);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  if (memberName) group.members.push(memberName);
  await group.save();
  res.json(group);
});

app.delete('/groups/:id/members', async (req, res) => {
  const { memberName } = req.query;
  const group = await Group.findById(req.params.id);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  group.members = group.members.filter((m) => m !== memberName);
  await group.save();
  res.json(group);
});

// Expenses
app.post('/expenses', async (req, res) => {
  try {
    const { amount, description, paidBy, groupId } = req.body;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found' });
    const expense = await Expense.create({ amount, description, paidBy, groupId, date: new Date() });
    group.expenses.push(expense._id);
    await group.save();
    res.status(201).json(expense);
  } catch (e) {
    res.status(500).json({ error: e.message || 'Failed to add expense' });
  }
});

app.get('/groups/:id/expenses', async (req, res) => {
  const expenses = await Expense.find({ groupId: req.params.id }).sort({ date: -1 });
  res.json(expenses);
});

app.get('/expenses', async (_req, res) => {
  const all = await Expense.find().sort({ date: -1 });
  res.json(all);
});

app.delete('/expenses/:id', async (req, res) => {
  const expense = await Expense.findByIdAndDelete(req.params.id);
  if (!expense) return res.status(404).json({ error: 'Expense not found' });
  await Group.updateMany({ expenses: expense._id }, { $pull: { expenses: expense._id } });
  res.json({ ok: true });
});

// Transactions
app.post('/transactions', async (req, res) => {
  const { payer, receiver, amount } = req.body;
  const trx = await Transaction.create({ payer, receiver, amount, date: new Date() });
  await Group.updateMany({ members: { $all: [payer, receiver] } }, { $push: { transactions: trx._id } });
  res.status(201).json(trx);
});

app.get('/groups/:id/transactions', async (req, res) => {
  const group = await Group.findById(req.params.id);
  const ids = group ? group.transactions : [];
  const trxs = await Transaction.find({ _id: { $in: ids } }).sort({ date: -1 });
  res.json(trxs);
});

// Settlements
app.get('/groups/:id/settlements', async (req, res) => {
  const group = await Group.findById(req.params.id);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  const expenses = await Expense.find({ groupId: group.id });
  const totals = {};
  group.members.forEach((m) => (totals[m] = 0));
  expenses.forEach((e) => {
    totals[e.paidBy] = (totals[e.paidBy] || 0) + e.amount;
  });
  const memberCount = Math.max(group.members.length, 1);
  const totalAmount = Object.values(totals).reduce((a, b) => a + b, 0);
  const perPerson = totalAmount / memberCount;
  const creditors = [];
  const debtors = [];
  group.members.forEach((m) => {
    const diff = (totals[m] || 0) - perPerson;
    if (diff > 0.01) creditors.push({ name: m, amount: diff });
    else if (diff < -0.01) debtors.push({ name: m, amount: -diff });
  });
  const settlements = [];
  for (const c of creditors) {
    for (const d of debtors) {
      if (c.amount <= 0) break;
      if (d.amount <= 0) continue;
      const pay = Math.min(c.amount, d.amount);
      if (pay > 0.01) {
        settlements.push({ from: d.name, to: c.name, amount: Number(pay.toFixed(2)) });
        c.amount -= pay;
        d.amount -= pay;
      }
    }
  }
  res.json({ totalAmount, perPerson, memberCount, settlements, totals });
});

// Export expense data mock
app.post('/api/export-expense-data', async (req, res) => {
  res.json({ ok: true, received: req.body });
});

// Simple chatbot fallback
app.post('/chatbot', async (req, res) => {
  const { message } = req.body;
  res.json({ reply: `You said: ${message}. Our assistant integration is coming soon.` });
});

async function start() {
  await mongoose.connect(MONGODB_URI);
  console.log('MongoDB connected');
  app.listen(PORT, () => console.log(`API server listening on :${PORT}`));
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});