// Draws the logo and writes ui/unhop.ico and docs/logo.svg. Only needed if the logo changes: node_modules\electron\dist\electron.exe tools\icons.js
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'unhop-icons-')));
const EARS = w => `<path d="M30 17V55M70 17V55" fill="none" stroke="#ff8266" stroke-width="${w}" stroke-linecap="round"/>`;
const HEAD = '<path d="M50 42C76 42 88 53 88 68C88 85 72 93 50 93S12 85 12 68C12 53 24 42 50 42Z" fill="#ff8266"/>';
const FACE = '<path d="M30 20V38M70 20V38" fill="none" stroke="#f3cd7c" stroke-width="7" stroke-linecap="round"/><path d="M27 64q6.5 7 13 0M60 64q6.5 7 13 0" fill="none" stroke="#22252b" stroke-width="5" stroke-linecap="round"/><ellipse cx="50" cy="75" rx="5" ry="3.8" fill="#f3cd7c"/>';
// Below 32 pixels the face turns to mush, so small sizes show a larger bunny with plain closed eyes
const SMALL = n => { const y = ((Math.floor(n * .62) + .5) / n * 100 - 10) / .8; return `<path d="M27 ${y}H42M58 ${y}H73" fill="none" stroke="#22252b" stroke-width="8"/>`; }; // on whole pixels, so they stay sharp
const svg = n => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#22252b"/>${n < 32 ? `<svg x="10" y="10" width="80" height="80" viewBox="0 0 100 100">${EARS(24)}${HEAD}${SMALL(n)}</svg>` : `<svg x="15" y="15" width="70" height="70" viewBox="0 0 100 100">${EARS(22)}${HEAD}${FACE}</svg>`}</svg>`;
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } }); await w.loadURL('data:text/html,<p>');
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256], png = [];
  for (const n of sizes) png.push(Buffer.from((await w.webContents.executeJavaScript(`new Promise((ok,no)=>{const i=new Image();i.onerror=no;i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=${n};c.getContext('2d').drawImage(i,0,0);ok(c.toDataURL('image/png'))};i.src='data:image/svg+xml,'+encodeURIComponent(${JSON.stringify(svg(n))})})`)).split(',')[1], 'base64'));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let at = head.length;
  sizes.forEach((n, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = n % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(png[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += png[i].length; });
  fs.writeFileSync(path.join(__dirname, '..', 'ui', 'unhop.ico'), Buffer.concat([head, ...png])); fs.writeFileSync(path.join(__dirname, '..', 'docs', 'logo.svg'), svg(256) + '\n'); if (process.env.SHOW) sizes.forEach((n, i) => fs.writeFileSync(path.join(process.env.SHOW, 'i' + n + '.png'), png[i])); app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });
