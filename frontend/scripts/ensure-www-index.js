#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const wwwDir = path.join(__dirname, '..', 'www');
const indexHtml = path.join(wwwDir, 'index.html');
const csrHtml = path.join(wwwDir, 'index.csr.html');

function isRedirectStub(filePath) {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  const contents = fs.readFileSync(filePath, 'utf8');
  return (
    contents.includes('meta http-equiv="refresh"') ||
    contents.includes('Redirecting to')
  );
}

if (fs.existsSync(csrHtml) && (!fs.existsSync(indexHtml) || isRedirectStub(indexHtml))) {
  fs.copyFileSync(csrHtml, indexHtml);
  console.log('Wrote www/index.html from index.csr.html');
  process.exit(0);
}

if (fs.existsSync(indexHtml)) {
  process.exit(0);
}

console.error(
  'Error: www/index.html not found after build (expected index.csr.html from Angular hybrid output).'
);
process.exit(1);
