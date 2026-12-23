// Writes the Changes list for a release: the "What's new" bullets from each pull request merged since the last version. Pull requests without any are left out.
//   node tools/notes.js <owner/repo> <tag> [last tag]
const { execFileSync } = require('node:child_process');
// Pull request text is only ever handled as text. Links, tags and other markup are taken out, because it ends up in a public release and in the app.
const plain = s => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]*>/g, '').replace(/[<>`*]/g, '').replace(/@(?=\w)/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
function whatsNew(body) {
  const part = /^##\s+What[’']s new[ \t]*\r?\n([\s\S]*?)(?=^#{1,2}\s|(?![\s\S]))/m.exec(String(body || '').replace(/<!--[\s\S]*?-->/g, ''))?.[1] || '';
  return part.split(/\r?\n/).filter(l => /^[-*]\s+\S/.test(l)).map(l => plain(l.slice(1))).filter(Boolean);
}
const pulls = log => [...new Set(log.split('\n').map(s => /^Merge pull request #(\d+) /.exec(s) || /\(#(\d+)\)$/.exec(s)).filter(Boolean).map(m => Number(m[1])))];
const list = L => (L.length ? L : ['Small fixes.']).map(s => '- ' + s).join('\n');
if (require.main === module) {
  const [repo, tag, last] = process.argv.slice(2), run = (cmd, ...a) => execFileSync(cmd, a, { encoding: 'utf8' });
  console.log(list(pulls(run('git', 'log', '--format=%s', last ? `${last}..${tag}` : tag)).flatMap(n => whatsNew(JSON.parse(run('gh', 'api', `repos/${repo}/pulls/${n}`)).body))));
}
module.exports = { whatsNew, pulls, list };
