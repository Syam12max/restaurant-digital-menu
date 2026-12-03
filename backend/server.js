require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const connectDatabase = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const databaseReady = require('./middleware/databaseReady');
const { protectCsrf } = require('./middleware/csrf');
const { issueToken } = require('./middleware/csrf');
const authRoutes = require('./routes/authRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const foodRoutes = require('./routes/foodRoutes');
const menuRoutes = require('./routes/menuRoutes');
const restaurantRoutes = require('./routes/restaurantRoutes');
const qrRoutes = require('./routes/qrRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const orderRoutes = require('./routes/orderRoutes');
const serviceablePinRoutes = require('./routes/serviceablePinRoutes');
const { uploadsDirectory } = require('./utils/imageStorage');
const { getAllowedOrigins } = require('./utils/origin');

const app = express();
// Normalize allowed CORS origins (scheme + host) so an env value carrying a
// path or trailing slash still matches the browser's Origin header.
const corsOrigins = [...getAllowedOrigins()];
const allowedOrigin = corsOrigins.length > 0 ? corsOrigins : ['http://localhost:5173'];

if (process.env.TRUST_PROXY) {
  app.set('trust proxy', Number.isNaN(Number(process.env.TRUST_PROXY))
    ? process.env.TRUST_PROXY
    : Number(process.env.TRUST_PROXY));
}

app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'production') {
  app.use('/uploads', express.static(uploadsDirectory, { fallthrough: false, dotfiles: 'deny' }));
}

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  return res.status(connected ? 200 : 503).json({
    success: connected,
    message: connected ? 'DineFlow API and database are ready' : 'DineFlow API is running but database is unavailable',
    data: { database: connected ? 'connected' : 'not connected' },
  });
});

app.get('/api/auth/csrf', issueToken);
app.use('/api', protectCsrf);
app.use('/api', databaseReady);
app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/foods', foodRoutes);
app.use('/api', menuRoutes);
app.use('/api/restaurant', restaurantRoutes);
app.use('/api/qr', qrRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/delivery/pins', serviceablePinRoutes);

app.use((req, res, next) => {
  if (req.path === '/track' || req.path.startsWith('/track/')) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://res.cloudinary.com; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  }
  next();
});

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found', errors: [] });
});

// Optional same-origin production frontend: serve the built SPA from Express
// when SERVE_FRONTEND is enabled, with an SPA routing fallback for React Router.
if (process.env.SERVE_FRONTEND === 'true') {
  const path = require('path');
  const frontendDist = process.env.FRONTEND_DIST || path.join(__dirname, '..', 'frontend', 'dist');
  const fs = require('fs');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  } else {
    console.warn(`SERVE_FRONTEND is enabled but ${frontendDist} does not exist`);
  }
}

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'API route not found', errors: [] });
});
app.use(errorHandler);

async function startServer() {
  const port = Number(process.env.PORT) || 5001;
  try {
    await connectDatabase();
  } catch (error) {
    console.error(`Database startup error: ${error.message}`);
  }

  app.listen(port, () => {
    console.log(`DineFlow API listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = app;
