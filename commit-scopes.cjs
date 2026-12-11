const { readdirSync } = require('fs');
const path = require('path');

const packages = ['apps', 'packages'].flatMap(parent =>
  readdirSync(path.join(__dirname, parent), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name),
);

const domains = [
  'deploy',
  'design',
  'docs',
  'infra',
  'protocol',
  'tooling',
  'terraform',
  'api',
];

module.exports = [...new Set([...domains, ...packages])].sort();
