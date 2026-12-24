'use strict';
const fs = require('fs');
const path = require('path');
fs.rmSync(path.join(__dirname, '..', 'output', 'applications.working.json'), { force: true });
console.log('Working copy deleted. The next start uses the original data.');
