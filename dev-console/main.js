// dev-console/main.js
// 👨‍💻 أداة المطور — لوحة الاشتراكات والتفعيل ومتابعة العملاء
// تطبيق منفصل تماماً عن نظام العميل — لا يُضمَّن في نسخ العملاء (electron-builder/build-editions).
// التشغيل: npm run dev-console  (أو 3-OPEN-DEV-CONSOLE.bat في نسخة المطور)
'use strict';

const { app, BrowserWindow } = require('electron');
const path = require('path');

// تحميل البيئة + قاعدة البيانات (نفس مشروع النظام)
const { loadEnv } = require('../src/config/env');
loadEnv();

const { setupSettingsHandlers } = require('../src/ipc/settingsIpcHandlers');
const { setupSubscriptionHandlers } = require('../src/ipc/subscriptionIpcHandlers');
const { setupDataHandlers } = require('../src/ipc/dataIpcHandlers');

let mainWindow = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 860,
        minWidth: 960,
        title: '👨‍💻 أداة المطور — الاشتراكات والتفعيل ومتابعة العملاء',
        webPreferences: {
            preload: path.join(__dirname, '..', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    mainWindow.loadFile(path.join(__dirname, 'DevConsole.html'));
    mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(async () => {
    // تهيئة قاعدة البيانات المشتركة (نفس بيانات النظام)
    const prisma = require('../src/database/client');
    await prisma.$initialize();

    // قنوات أداة المطور: الإدارة الكاملة + الإعدادات + البيانات
    // (نظام العميل لا يسجّل هذه القنوات إطلاقاً — الفصل حقيقي وليس إخفاءً بصرياً)
    setupSettingsHandlers({ includeDevTools: true });
    setupSubscriptionHandlers();
    setupDataHandlers();

    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
