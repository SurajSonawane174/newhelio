const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const passport = require('passport');
const cors = require('cors');
require('dotenv').config();

const Admin = require('./models/Admin');
const portfolioRoutes = require('./routes/portfolioRoutes');
const encryptionVaultRoutes = require('./routes/encryptionVaultRoutes');

const app = express();

app.use(cors({
  origin: ['http://localhost:5173', 'https://heliocoder.vercel.app'],
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error(err));

app.set('trust proxy', 1);

const useCrossSiteSecureCookie =
  process.env.NODE_ENV === 'production' || process.env.FORCE_SECURE_COOKIE === 'true';

app.use(session({
  secret: process.env.SESSION_SECRET || 'a_very_secure_random_string',
  resave: false,
  saveUninitialized: false,
  store: (MongoStore.default || MongoStore).create({ mongoUrl: process.env.MONGODB_URI }),
  cookie: {
    maxAge: 1000 * 60 * 60 * 24,
    httpOnly: true,
    secure: useCrossSiteSecureCookie,
    sameSite: useCrossSiteSecureCookie ? 'none' : 'lax'
  }
}));

app.use(passport.initialize());
app.use(passport.session());

passport.use(Admin.createStrategy());
passport.serializeUser(Admin.serializeUser());
passport.deserializeUser(Admin.deserializeUser());

// Routes
app.use('/api/v1', portfolioRoutes);
app.use('/api/v1/encryption', encryptionVaultRoutes);

if (process.env.NODE_ENV !== 'production') {
  app.listen(8080, () => console.log('Server running locally on port 8080'));
}

module.exports = app;