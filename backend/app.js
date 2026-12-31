const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const jdRoutes = require('./routes/jd');
const questionSetRoutes = require('./routes/questionsets');
const attemptRoutes = require('./routes/attempts');
const dashboardRoutes = require('./routes/dashboard');

const DEFAULT_ORIGINS = 'https://interview-prep-copilot.vercel.app,http://localhost:5173';

const app = express();

// Number of proxies in front of the app, so rate limits see the real client IP.
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS)
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '64kb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.use('/api/auth', authRoutes);
app.use('/api/jd', jdRoutes);
app.use('/api/questionsets', questionSetRoutes);
app.use('/api/attempts', attemptRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.get('/', (req, res) => {
  res.json({ status: 'Interview-Prep_copilot is running' });
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use((err, req, res, next) => {
  // Body parser errors (bad JSON, too large) carry a 4xx status.
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Invalid request body' });
  }
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
