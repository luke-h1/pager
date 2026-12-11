const path = require('path');

const oxfmtBin = 'node_modules/.bin/oxfmt';
const oxlintBin = 'node_modules/.bin/oxlint';
const astGrepBin = 'node_modules/.bin/ast-grep';

function quote(file) {
  return `"${file.replace(/"/g, '\\"')}"`;
}

function oxfmtCommand(files) {
  return `${oxfmtBin} --no-error-on-unmatched-pattern ${files.map(quote).join(' ')}`;
}

function byPackage(files) {
  const groups = new Map();
  for (const file of files) {
    const relative = path.relative(process.cwd(), file);
    const [parentDir, packageDir] = relative.split(path.sep);
    const packagePath = path.join(parentDir, packageDir);
    const list = groups.get(packagePath) ?? [];
    list.push(path.relative(packagePath, relative));
    groups.set(packagePath, list);
  }

  return groups;
}

module.exports = {
  '{apps/*,packages/!(config)}/**/*.{ts,tsx}': files => {
    const commands = [];
    for (const [packagePath, packageFiles] of byPackage(files)) {
      const depth = packagePath.split(path.sep).length;
      const up = Array.from({ length: depth }, () => '..').join('/');
      commands.push(
        `cd ${packagePath} && ${up}/${oxlintBin} --fix ${packageFiles.map(quote).join(' ')}`,
      );
    }

    commands.push(
      `${astGrepBin} scan -c sgconfig.yml ${files.map(quote).join(' ')}`,
      oxfmtCommand(files),
    );
    return commands;
  },
  '*.{js,jsx,mjs,cjs,json,jsonc,md,yml,yaml,css}': files => oxfmtCommand(files),
};
