// src/main/menu.js — قائمة التطبيق مع أحداث البيانات (تصدير/استيراد/نسخ احتياطي/تصفير)
const { Menu, app, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const appConfig = require('../config/appConfig');

function sendToRenderer(channel, payload) {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) win.webContents.send(channel, payload);
}

function buildAppMenu() {
    const template = [
        {
            label: 'الملف',
            submenu: [
                {
                    label: '📤 تصدير البيانات',
                    click: () => sendToRenderer('export-data')
                },
                {
                    label: '📥 استيراد البيانات',
                    click: () => sendToRenderer('import-data')
                },
                { type: 'separator' },
                {
                    label: '💾 نسخة احتياطية الآن',
                    click: () => sendToRenderer('backup-now')
                },
                {
                    label: '⚠️ إعادة تعيين المصنع',
                    click: async () => {
                        const { response } = await dialog.showMessageBox({
                            type: 'warning',
                            buttons: ['إلغاء', 'تأكيد'],
                            defaultId: 0,
                            cancelId: 0,
                            title: 'إعادة تعيين المصنع',
                            message: 'سيتم حذف جميع البيانات المحلية. هل أنت متأكد؟'
                        });
                        if (response === 1) sendToRenderer('factory-reset');
                    }
                },
                { type: 'separator' },
                { role: 'quit', label: 'خروج' }
            ]
        },
        {
            label: 'تحرير',
            submenu: [
                { role: 'undo', label: 'تراجع' },
                { role: 'redo', label: 'إعادة' },
                { type: 'separator' },
                { role: 'cut', label: 'قص' },
                { role: 'copy', label: 'نسخ' },
                { role: 'paste', label: 'لصق' },
                { role: 'selectAll', label: 'تحديد الكل' }
            ]
        },
        {
            label: 'عرض',
            submenu: [
                { role: 'reload', label: 'إعادة تحميل' },
                { role: 'toggleDevTools', label: 'أدوات المطور' },
                { type: 'separator' },
                { role: 'resetZoom', label: 'حجم فعلي' },
                { role: 'zoomIn', label: 'تكبير' },
                { role: 'zoomOut', label: 'تصغير' },
                { type: 'separator' },
                { role: 'togglefullscreen', label: 'ملء الشاشة' }
            ]
        },
        {
            label: 'مساعدة',
            submenu: [
                {
                    label: 'عن التطبيق',
                    click: async () => {
                        await dialog.showMessageBox({
                            type: 'info',
                            title: 'عن التطبيق',
                            message: 'HRMS Enterprise',
                            detail: [
                                `الإصدار: ${appConfig.support.version}`,
                                `الشركة: ${appConfig.developer.name}`,
                                `الدعم: ${appConfig.support.phone}`,
                                `البريد: ${appConfig.support.email}`,
                                `الموقع: ${appConfig.developer.website}`
                            ].join('\n')
                        });
                    }
                }
            ]
        }
    ];

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
}

module.exports = { buildAppMenu };
