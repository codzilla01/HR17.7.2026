const { app, BrowserWindow } = require('electron');
const path = require('path');
const { setupAuthHandlers } = require('../ipc/authIpcHandlers'); // إضافة المُعالج

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.loadFile(path.join(__dirname, '../../index.html'));
  win.maximize();
}

app.whenReady().then(() => {
  setupAuthHandlers(); // تهيئة قنوات المصادقة عند بدء التطبيق
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});