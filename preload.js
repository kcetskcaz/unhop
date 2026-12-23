const { contextBridge, ipcRenderer } = require('electron');
const call = n => v => ipcRenderer.invoke(n, v);
contextBridge.exposeInMainWorld('unhop', {
  get: call('get'), save: call('save'), sync: call('sync'), play: call('play'), login: call('login'), search: call('search'), connect: call('connect'), disconnect: call('disconnect'), hltb: call('hltb'), twitch: call('twitch'), details: call('details'),
  backupDir: call('backupDir'), backupNow: call('backupNow'), backupOff: call('backupOff'), restorePick: call('restorePick'), restoreYes: call('restoreYes'),
  feats: call('feats'), look: call('look'), panel: call('panel'), panelFit: call('panelFit'), panelDo: call('panelDo'),
  updateCheck: call('updateCheck'), updateNow: call('updateNow'), updateNotes: call('updateNotes'), releaseNotes: call('releaseNotes'),
  onUpdate: fn => { ipcRenderer.on('update', (_, v) => fn(v)); },
  onLive: fn => { ipcRenderer.on('live', (_, v) => fn(v)); },
  onKept: fn => { ipcRenderer.on('kept', (_, v) => fn(v)); },
  onState: fn => { ipcRenderer.on('state', (_, v) => fn(v)); }
});
