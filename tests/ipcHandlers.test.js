// اختبارات قنوات IPC: تسجيل جميع القنوات دون تعارض + تكامل preload
// (يحاكي وحدة electron لتعمل الاختبارات خارج بيئة Electron)

jest.mock('electron', () => {
    // خريطة القنوات المسجلة — داخل المصنع لتفادي تحذير jest.mock
    const channels = new Map();
    const register = (channel) => {
        channels.set(channel, (channels.get(channel) || 0) + 1);
    };
    return {
        __channels: channels,
        ipcMain: {
            handle: jest.fn(register),
            on: jest.fn(register)
        },
        contextBridge: {
            exposeInMainWorld: jest.fn()
        },
        ipcRenderer: {
            invoke: jest.fn(async () => ({})),
            send: jest.fn(),
            on: jest.fn()
        },
        app: {
            getPath: jest.fn(() => require('os').tmpdir()),
            getVersion: jest.fn(() => '7.0.0'),
            whenReady: jest.fn(() => ({ then: jest.fn() })),
            on: jest.fn()
        },
        BrowserWindow: jest.fn(),
        dialog: { showMessageBox: jest.fn() },
        Menu: { buildFromTemplate: jest.fn(), setApplicationMenu: jest.fn() }
    };
});

const registeredChannels = require('electron').__channels;

describe('تسجيل قنوات IPC', () => {
    test('جميع وحدات IPC تُسجَّل دون تعارض القنوات', () => {
        const { setupAuthHandlers } = require('../src/ipc/authIpcHandlers');
        const { setupEmployeeHandlers } = require('../src/ipc/employeeIpcHandlers');
        const { setupAttendanceHandlers } = require('../src/ipc/attendanceIpcHandlers');
        const { setupLeaveHandlers } = require('../src/ipc/leaveIpcHandlers');
        const { setupPerformanceHandlers } = require('../src/ipc/performanceIpcHandlers');
        const { setupRequestHandlers } = require('../src/ipc/requestIpcHandlers');
        const { setupNotificationHandlers } = require('../src/ipc/notificationIpcHandlers');
        const { setupSettingsHandlers } = require('../src/ipc/settingsIpcHandlers');
        const { setupTrainingHandlers } = require('../src/ipc/trainingIpcHandlers');
        const { setupAssetHandlers } = require('../src/ipc/assetIpcHandlers');
        const { setupDataHandlers } = require('../src/ipc/dataIpcHandlers');
        const { setupReportHandlers } = require('../src/ipc/reportIpcHandlers');
        const { setupAIHandlers } = require('../src/ipc/aiIpcHandlers');
        const { setupSubscriptionHandlers } = require('../src/ipc/subscriptionIpcHandlers');

        setupAuthHandlers();
        setupEmployeeHandlers();
        setupAttendanceHandlers();
        setupLeaveHandlers();
        setupPerformanceHandlers();
        setupRequestHandlers();
        setupNotificationHandlers();
        setupSettingsHandlers();
        setupTrainingHandlers();
        setupAssetHandlers();
        setupDataHandlers();
        setupReportHandlers();
        setupAIHandlers();
        setupSubscriptionHandlers();

        // لا قناة تُسجَّل مرتين (يسبب خطأ "already registered" في Electron)
        const duplicates = [...registeredChannels.entries()].filter(([, count]) => count > 1);
        expect(duplicates).toEqual([]);

        // القنوات الأساسية المطلوبة لـ preload.js موجودة
        const required = [
            'auth:login', 'auth:logout', 'authenticateEmployee', 'authenticateAdmin',
            'auth:getEmployeeData', 'user:get-profile', 'auth:check-permission',
            'auth:changeCredentials',
            'subscriptions:activateRemote', 'subscriptions:verifyRemote', 'subscriptions:remoteState',
            'getEmployees', 'saveEmployee', 'deleteEmployee',
            'getAttendance', 'addAttendance', 'updateAttendance', 'deleteAttendance',
            'getLeaves', 'addLeave', 'approveLeave', 'rejectLeave', 'deleteLeave',
            'getPerformances', 'addPerformance', 'deletePerformance',
            'getRequests', 'addRequest', 'updateRequestStatus', 'deleteRequest',
            'getNotifications', 'addNotification', 'markNotificationRead',
            'getSettings', 'saveSettings', 'app:devState', 'app:enableDevMode',
            'getTrainings', 'saveTraining', 'deleteTraining',
            'getAssets', 'saveAsset', 'deleteAsset',
            'save-data', 'load-data',
            'report:exportExcel', 'report:exportPayrollExcel', 'report:exportPDF',
            'ai:ask',
            'subscriptions:getState', 'subscriptions:savePlans', 'subscriptions:createLicense',
            'subscriptions:setStatus', 'subscriptions:activate', 'subscriptions:extend',
            'subscriptions:delete', 'subscriptions:log', 'subscriptions:generateKey'
        ];
        for (const channel of required) {
            expect(registeredChannels.has(channel)).toBe(true);
        }

        // القنوات الاسماوية (Namespaced) للتوافق مع النسخ السابقة
        const namespaced = [
            'attendance:getAttendance', 'leaves:getLeaves',
            'performances:getPerformances', 'requests:getRequests',
            'notifications:getNotifications', 'settings:getSettings',
            'trainings:getTrainings', 'assets:getAssets',
            'employee:getAll', 'employee:add'
        ];
        for (const channel of namespaced) {
            expect(registeredChannels.has(channel)).toBe(true);
        }

        expect(registeredChannels.size).toBeGreaterThanOrEqual(required.length + namespaced.length);
    });
});

describe('preload.js', () => {
    const { contextBridge } = require('electron');
    const exposed = {};

    beforeAll(() => {
        // تسجيل كل ما يُعرَض في العالم
        contextBridge.exposeInMainWorld.mockImplementation((key, api) => {
            exposed[key] = api;
        });
        require('../preload');
    });

    test('يعرِض electronAPI بجميع النطاقات', () => {
        expect(exposed.electronAPI).toBeDefined();
        const api = exposed.electronAPI;
        // المصادقة
        expect(typeof api.login).toBe('function');
        expect(typeof api.logout).toBe('function');
        expect(typeof api.getEmployeeData).toBe('function');
        expect(typeof api.checkPermission).toBe('function');
        expect(typeof api.auth.changeCredentials).toBe('function');
        expect(typeof api.changeCredentials).toBe('function');
        expect(typeof api.getDevState).toBe('function');
        expect(typeof api.enableDevMode).toBe('function');
        // الموظفون / الحضور / الإجازات
        expect(typeof api.getEmployees).toBe('function');
        expect(typeof api.getAttendance).toBe('function');
        expect(typeof api.getLeaves).toBe('function');
        // التقارير / الذكاء
        expect(typeof api.exportExcel).toBe('function');
        expect(typeof api.exportPDF).toBe('function');
        // مساحة auth المتداخلة (Portal.html)
        expect(typeof api.auth.login).toBe('function');
        expect(typeof api.auth.logout).toBe('function');
        expect(typeof api.auth.getEmployeeData).toBe('function');
        // بوابة الموظف
        expect(typeof api.getMyAttendance).toBe('function');
        expect(typeof api.applyLeave).toBe('function');
        expect(typeof api.createRequest).toBe('function');
        expect(typeof api.punch).toBe('function');
        // الاشتراكات والتفعيل
        expect(typeof api.subscriptions.getState).toBe('function');
        expect(typeof api.subscriptions.createLicense).toBe('function');
        expect(typeof api.subscriptions.activate).toBe('function');
        expect(typeof api.subscriptions.setStatus).toBe('function');
        expect(typeof api.subscriptions.extend).toBe('function');
        expect(typeof api.subscriptions.savePlans).toBe('function');
        expect(typeof api.subscriptions.generateKey).toBe('function');
        expect(typeof api.subscriptions.activateRemote).toBe('function');
        expect(typeof api.subscriptions.verifyRemote).toBe('function');
        expect(typeof api.subscriptions.remoteState).toBe('function');
    });

    test('login يمرر الكود وكلمة المرور كمتغيرين منفصلين', () => {
        const { ipcRenderer } = require('electron');
        exposed.electronAPI.auth.login('EMP-001', '123456');
        expect(ipcRenderer.invoke).toHaveBeenCalledWith('auth:login', 'EMP-001', '123456');
    });

    test('getEmployeeData تمرر التوكن', () => {
        const { ipcRenderer } = require('electron');
        exposed.electronAPI.auth.getEmployeeData('token-abc');
        expect(ipcRenderer.invoke).toHaveBeenCalledWith('auth:getEmployeeData', 'token-abc');
    });

    test('واجهات مستقلة (portalAPI / aiAPI / reportsAPI) مُعرَضة', () => {
        expect(exposed.portalAPI).toBeDefined();
        expect(exposed.aiAPI).toBeDefined();
        expect(exposed.reportsAPI).toBeDefined();
        expect(typeof exposed.portalAPI.applyLeave).toBe('function');
        expect(typeof exposed.aiAPI.ask).toBe('function');
        expect(typeof exposed.subscriptionsAPI.getState).toBe('function');
        expect(typeof exposed.subscriptionsAPI.deleteLicense).toBe('function');
    });
});

describe('🔒 فصل قنوات الإدارة عن نظام العميل', () => {
    const loadWithMock = (channels) => {
        jest.resetModules();
        // محاكاة كاملة لـ electron (نفس المصنع الأعلى) حتى لا تتأثر اختبارات preload اللاحقة
        jest.doMock('electron', () => ({
            __channels: channels,
            ipcMain: { handle: jest.fn((ch) => channels.set(ch, (channels.get(ch) || 0) + 1)), on: jest.fn() },
            contextBridge: { exposeInMainWorld: jest.fn() },
            ipcRenderer: { invoke: jest.fn(async () => ({})), send: jest.fn(), on: jest.fn() },
            app: {
                getPath: jest.fn(() => require('os').tmpdir()),
                getVersion: jest.fn(() => '7.0.0'),
                whenReady: jest.fn(() => ({ then: jest.fn() })),
                on: jest.fn()
            },
            BrowserWindow: jest.fn(),
            dialog: { showMessageBox: jest.fn() },
            Menu: { buildFromTemplate: jest.fn(), setApplicationMenu: jest.fn() }
        }));
    };

    test('setupRemoteLicenseHandlers يسجّل قنوات التفعيل الثلاث فقط (بلا أي قناة إدارة)', () => {
        const channels = new Map();
        loadWithMock(channels);
        const { setupRemoteLicenseHandlers } = require('../src/ipc/subscriptionIpcHandlers');
        setupRemoteLicenseHandlers();
        expect([...channels.keys()].sort()).toEqual([
            'subscriptions:activateRemote', 'subscriptions:remoteState', 'subscriptions:verifyRemote'
        ]);
        // لا قناة إدارة واحدة
        for (const ch of ['subscriptions:getState', 'subscriptions:createLicense', 'subscriptions:savePlans', 'subscriptions:delete']) {
            expect(channels.has(ch)).toBe(false);
        }
    });

    test('setupSettingsHandlers({includeDevTools:false}) لا يسجّل قنوات كود المطور', () => {
        const channels = new Map();
        loadWithMock(channels);
        const { setupSettingsHandlers } = require('../src/ipc/settingsIpcHandlers');
        setupSettingsHandlers({ includeDevTools: false });
        expect(channels.has('app:devState')).toBe(false);
        expect(channels.has('app:enableDevMode')).toBe(false);
        // الإعدادات الأساسية تبقى
        expect(channels.has('getSettings')).toBe(true);
        expect(channels.has('saveSettings')).toBe(true);
    });

    test('الافتراضي يبقى شاملاً (أداة المطور + الاختبارات)', () => {
        const channels = new Map();
        loadWithMock(channels);
        const { setupSettingsHandlers } = require('../src/ipc/settingsIpcHandlers');
        const { setupSubscriptionHandlers } = require('../src/ipc/subscriptionIpcHandlers');
        setupSettingsHandlers();
        setupSubscriptionHandlers();
        expect(channels.has('app:enableDevMode')).toBe(true);
        expect(channels.has('subscriptions:createLicense')).toBe(true);
    });
});
