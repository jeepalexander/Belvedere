#!/usr/bin/env node
// Publier une nouvelle version :
//   node release.js 0.4.1 "Phrase simple qui dit ce qui change" ["Autre phrase" …]
// Met à jour le numéro dans index.html et sw.js, ajoute les phrases à nouveautes.json (fenêtre
// « Nouvelle version ») et à CHANGELOG.md. Il suffit ensuite de pousser le dossier sur GitHub.
const fs = require('fs'), path = require('path');
const [, , ver, ...notes] = process.argv;
if (!/^\d+\.\d+\.\d+$/.test(ver || '') || !notes.length) {
  console.error('Usage : node release.js X.Y.Z "note 1" ["note 2" …]');
  process.exit(1);
}
const p = f => path.join(__dirname, f), date = new Date().toISOString().slice(0, 10);
function edit(file, re, to) {
  const t = fs.readFileSync(p(file), 'utf8');
  if (!re.test(t)) { console.error('Motif introuvable dans ' + file); process.exit(1); }
  fs.writeFileSync(p(file), t.replace(re, to));
}
edit('index.html', /const APP_VERSION = '[^']*';/, `const APP_VERSION = '${ver}';`);
edit('sw.js', /const APP_VERSION = '[^']*';/, `const APP_VERSION = '${ver}';`);
const news = JSON.parse(fs.readFileSync(p('nouveautes.json'), 'utf8'));
news[ver] = notes;
const lines = Object.keys(news).map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(news[k])}`);
fs.writeFileSync(p('nouveautes.json'), '{\n' + lines.join(',\n') + '\n}\n');
const cl = fs.existsSync(p('CHANGELOG.md')) ? fs.readFileSync(p('CHANGELOG.md'), 'utf8') : '# Journal des versions\n';
const [head, ...rest] = cl.split('\n');
fs.writeFileSync(p('CHANGELOG.md'), [head, '', `## ${ver} — ${date}`, ...notes.map(n => '- ' + n), ...rest].join('\n'));
console.log(`Version ${ver} préparée. Pousse le dossier sur GitHub pour la publier.`);
