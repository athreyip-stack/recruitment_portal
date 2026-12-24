'use strict';
// The portal server: web page + passes + access rules, in front of the
// Application API (application-api/, unchanged).

const fs = require('fs');
const path = require('path');
const express = require('express');
const { createApp } = require('../application-api/src/app');
const { PASSES, passKey, createPassDesk, decide } = require('./access');
const { createVisitorCopies } = require('./visitor-copy');

const root = path.join(__dirname, '..');
const SAVED_CHECKS = path.join(root, 'output', 'evidence', 'api-checks.json');

function createPortal({
  dataDir = path.join(root, 'data', 'original'),
  workingFile = path.join(root, 'output', 'applications.working.json'),
  visitorCopies = false, // true on the live demo: every visitor has their own data
  key = passKey(),
} = {}) {
  const app = express();
  const desk = createPassDesk(key);
  const visitors = visitorCopies ? createVisitorCopies(key) : null;
  const newApi = () => createApp({ dataDir, workingFile: visitors ? null : workingFile, publicDir: false });
  const shared = visitors ? null : { api: newApi(), log: [] };
  let checks = null;
  let running = null;

  app.disable('x-powered-by');
  if (process.env.VERCEL) app.set('trust proxy', 1); // https is handled in front of the server
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  // Passes. Choosing one stands in for a real sign-in.
  app.get('/api/pass', (req, res) => res.json({ role: desk.read(req).role }));
  app.post('/api/pass', express.json({ limit: '1kb' }), (req, res) => {
    const role = req.body && req.body.role;
    if (typeof role !== 'string' || !Object.hasOwn(PASSES, role)) {
      return res.status(400).json({ error: 'NO_SUCH_PASS', message: `Choose one of: ${Object.keys(PASSES).join(', ')}.` });
    }
    desk.give(req, res, role);
    return res.json({ role });
  });
  app.delete('/api/pass', (req, res) => { desk.drop(req, res); res.json({ role: null }); });

  // The last test results hold no application data, so they are open to read.
  app.get('/api/checks', (req, res) => {
    if (!checks && fs.existsSync(SAVED_CHECKS)) checks = JSON.parse(fs.readFileSync(SAVED_CHECKS, 'utf8'));
    res.json(checks || { ran_at: null, results: [] });
  });

  // Every other request passes this guard before it reaches the API.
  app.use('/api', (req, res, next) => {
    const { role } = desk.read(req);
    const address = req.baseUrl + req.path;
    const answer = decide(role, req.method, address);
    const target = /^\/api\/applications\/([A-Za-z0-9-]+)\/status$/.exec(address);
    const work = shared || { api: newApi() };
    const { store } = work.api.locals;
    if (visitors) work.log = visitors.load(req, store);
    res.locals.work = work;
    const before = target && store.get(target[1]);
    const from = before ? before.status : null;
    const changes = req.method !== 'GET';

    const send = res.json.bind(res);
    res.json = (body) => {
      const refused = res.statusCode >= 400;
      if (address !== '/api/checks' && (changes || refused)) {
        const to = target && req.body && typeof req.body.status === 'string' ? req.body.status.slice(0, 20) : null;
        work.log.unshift({
          at: new Date().toISOString(),
          pass: role,
          action: answer.rule ? answer.rule.says : 'Open an unknown address',
          application_id: before ? before.application_id : null,
          from: role ? from : null,
          to,
          allowed: !refused,
          status: res.statusCode,
          reason: refused && body ? body.message : null,
        });
        work.log.length = Math.min(work.log.length, 60);
        if (visitors) visitors.save(req, res, store, work.log);
      }
      return send(body);
    };

    // Read the body first, so that a refused attempt can be logged with its details.
    express.json({ limit: '20kb' })(req, res, (err) => {
      if (!answer.ok) return res.status(answer.status).json(answer.body);
      if (err) return res.status(err.status || 400).json({ error: 'INVALID_JSON', message: 'The request could not be read. Nothing was changed.' });
      return next();
    });
  });

  app.get('/api/log', (req, res) => res.json({ items: res.locals.work.log }));
  app.post('/api/checks', async (req, res, next) => {
    try {
      const { runChecks } = require('./checks');
      running = running || runChecks().finally(() => { running = null; });
      checks = await running;
      res.json(checks);
    } catch (err) { next(err); }
  });

  app.use((req, res, next) => (res.locals.work ? res.locals.work.api(req, res, next) : next()));
  app.use(express.static(path.join(root, 'public')));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const bad = err.status >= 400 && err.status < 500;
    if (!bad) console.error(err);
    return res.status(bad ? err.status : 500).json({ error: bad ? 'BAD_REQUEST' : 'SERVER_ERROR', message: bad ? 'The request could not be read.' : 'Something went wrong on the server.' });
  });
  return app;
}

module.exports = { createPortal };
