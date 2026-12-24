'use strict';
// Entry point on Vercel. Files in public/ are served by Vercel itself; every /api
// request comes here and passes the same guard as on localhost. The working copy
// is kept in memory, because Vercel has no lasting disk.
const { createPortal } = require('../src/portal');

module.exports = createPortal({ workingFile: null });
