'use strict';
// Runs during the Vercel build: makes a new random key for signing passes.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', '.pass-key');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'key'), crypto.randomBytes(32));
console.log('Pass key made.');
