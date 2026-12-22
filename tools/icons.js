// Draws the logo and writes ui/unhop.ico. Only needed if the logo changes: node_modules\electron\dist\electron.exe tools\icons.js
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'unhop-icons-')));
const U = '<path d="M27 41V59A23 23 0 0 0 73 59V41" fill="none" stroke="#ff8266" stroke-width="14.5" stroke-linecap="round"/><circle cx="50" cy="58" r="11" fill="#f3cd7c"/>';
const TAIL = '<path d="M7 30C14 5 54 1 58 52L42.5 52C42 24 22 13 7 30Z" fill="#f3cd7c" opacity=".5"/>';
// Below 32 pixels the tail turns to mush, so small sizes show a larger u and ball without it
const svg = n => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#22252b"/>${n < 32 ? `<svg x="8" y="8" width="84" height="84" viewBox="14 25.5 72 72">${U}</svg>` : `<svg x="8" y="8" width="84" height="84" viewBox="3 9.5 81 81">${TAIL}${U}</svg>`}</svg>`;
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } }); await w.loadURL('data:text/html,<p>');
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256], png = [];
  for (const n of sizes) png.push(Buffer.from((await w.webContents.executeJavaScript(`new Promise((ok,no)=>{const i=new Image();i.onerror=no;i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=${n};c.getContext('2d').drawImage(i,0,0);ok(c.toDataURL('image/png'))};i.src='data:image/svg+xml,'+encodeURIComponent(${JSON.stringify(svg(n))})})`)).split(',')[1], 'base64'));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let at = head.length;
  sizes.forEach((n, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = n % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(png[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += png[i].length; });
  fs.writeFileSync(path.join(__dirname, '..', 'ui', 'unhop.ico'), Buffer.concat([head, ...png])); if (process.env.SHOW) sizes.forEach((n, i) => fs.writeFileSync(path.join(process.env.SHOW, 'i' + n + '.png'), png[i])); app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });
