'use strict';
// Entry point on Vercel. Files in public/ are served by Vercel itself; every /api
// request comes here and passes the same guard as on localhost. Each visitor
// has their own copy of the data (see src/visitor-copy.js).
const { createPortal } = require('../src/portal');

module.exports = createPortal({ visitorCopies: true });
