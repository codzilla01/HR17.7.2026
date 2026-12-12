const { contextBridge, ipcRenderer } = require('electron');

const api = {
    // -------------------- المصادقة --------------------
    // مساحة auth المتداخلة (تستخدمها Portal.html) + المفاتيح المسطحة للتوافق
    auth: {
        login: (code, pass) => ipcRenderer.invoke('auth:login', code, pass),
        logout: (token) => ipcRenderer.send('auth:logout', token),
        getEmployeeData: (token) => ipcRenderer.invoke('auth:getEmployeeData', token),
        getProfile: (token) => ipcRenderer.invoke('user:get-profile', token),
        checkPermission: (action, token) => ipcRenderer.invoke('auth:check-permission', token || null, action),
        authenticateEmployee: (code, password) => ipcRenderer.invoke('authenticateEmployee', code, password),
        authenticateAdmin: (username, password) => ipcRenderer.invoke('authenticateAdmin', username, password),
        changeCredentials: (payload) => ipcRenderer.invoke('auth:changeCredentials', payload)
    },
    authenticateEmployee: (code, password) => ipcRenderer.invoke('authenticateEmployee', code, password),
    authenticateAdmin: (username, password) => ipcRenderer.invoke('authenticateAdmin', username, password),
    login: (code, pass) => ipcRenderer.invoke('auth:login', code, pass),
    getProfile: (token) => ipcRenderer.invoke('user:get-profile', token),
    getEmployeeData: (token) => ipcRenderer.invoke('auth:getEmployeeData', token),
    checkPermission: (action, token) => ipcRenderer.invoke('auth:check-permission', token || null, action),
    logout: (token) => ipcRenderer.send('auth:logout', token),
    changeCredentials: (payload) => ipcRenderer.invoke('auth:changeCredentials', payload),

    // -------------------- الموظفين --------------------
    getEmployees: () => ipcRenderer.invoke('getEmployees'),
    saveEmployee: (data) => ipcRenderer.invoke('saveEmployee', data),
    deleteEmployee: (id) => ipcRenderer.invoke('deleteEmployee', id),

    // -------------------- الحضور --------------------
    getAttendance: () => ipcRenderer.invoke('getAttendance'),
    addAttendance: (record) => ipcRenderer.invoke('addAttendance', record),
    updateAttendance: (id, updates) => ipcRenderer.invoke('updateAttendance', id, updates),
    deleteAttendance: (id) => ipcRenderer.invoke('deleteAttendance', id),

    // -------------------- الإجازات --------------------
    getLeaves: () => ipcRenderer.invoke('getLeaves'),
    addLeave: (leave) => ipcRenderer.invoke('addLeave', leave),
    approveLeave: (id, approver) => ipcRenderer.invoke('approveLeave', id, approver),
    rejectLeave: (id, approver) => ipcRenderer.invoke('rejectLeave', id, approver),
    deleteLeave: (id) => ipcRenderer.invoke('deleteLeave', id),

    // -------------------- التقييمات --------------------
    getPerformances: () => ipcRenderer.invoke('getPerformances'),
    addPerformance: (perf) => ipcRenderer.invoke('addPerformance', perf),
    deletePerformance: (id) => ipcRenderer.invoke('deletePerformance', id),

    // -------------------- الطلبات --------------------
    getRequests: () => ipcRenderer.invoke('getRequests'),
    addRequest: (request) => ipcRenderer.invoke('addRequest', request),
    updateRequestStatus: (id, status) => ipcRenderer.invoke('updateRequestStatus', id, status),
    deleteRequest: (id) => ipcRenderer.invoke('deleteRequest', id),

    // -------------------- التنبيهات --------------------
    getNotifications: () => ipcRenderer.invoke('getNotifications'),
    addNotification: (notification) => ipcRenderer.invoke('addNotification', notification),
    markNotificationRead: (id) => ipcRenderer.invoke('markNotificationRead', id),

    // -------------------- الإعدادات --------------------
    getSettings: () => ipcRenderer.invoke('getSettings'),
    saveSettings: (settings) => ipcRenderer.invoke('saveSettings', settings),
    getDevState: () => ipcRenderer.invoke('app:devState'),
    enableDevMode: (code) => ipcRenderer.invoke('app:enableDevMode', code),

    // -------------------- التدريب والأصول --------------------
    getTrainings: () => ipcRenderer.invoke('getTrainings'),
    saveTraining: (training) => ipcRenderer.invoke('saveTraining', training),
    deleteTraining: (id) => ipcRenderer.invoke('deleteTraining', id),
    getAssets: () => ipcRenderer.invoke('getAssets'),
    saveAsset: (asset) => ipcRenderer.invoke('saveAsset', asset),
    deleteAsset: (id) => ipcRenderer.invoke('deleteAsset', id),

    // -------------------- تصدير واستيراد --------------------
    saveData: (key, data) => ipcRenderer.invoke('save-data', key, data),
    loadData: (key) => ipcRenderer.invoke('load-data', key),
    onExportData: (callback) => ipcRenderer.on('export-data', (event, filePath) => callback(filePath)),
    onImportData: (callback) => ipcRenderer.on('import-data', (event, data) => callback(data)),
    onFactoryReset: (callback) => ipcRenderer.on('factory-reset', () => callback()),
    onBackupNow: (callback) => ipcRenderer.on('backup-now', () => callback()),
    exportComplete: (filePath, data) => ipcRenderer.send('export-complete', filePath, data),
    getVersion: () => '7.0.0'
};

const reportsApi = {
    exportExcel: () => ipcRenderer.invoke('report:exportExcel'),
    exportPayrollExcel: (monthLabel) => ipcRenderer.invoke('report:exportPayrollExcel', monthLabel),
    exportPDF: () => ipcRenderer.invoke('report:exportPDF')
};

const attendanceApi = {
    getAttendance: () => ipcRenderer.invoke('attendance:getAttendance'),
    addAttendance: (record) => ipcRenderer.invoke('attendance:addAttendance', record),
    updateAttendance: (id, updates) => ipcRenderer.invoke('attendance:updateAttendance', id, updates),
    deleteAttendance: (id) => ipcRenderer.invoke('attendance:deleteAttendance', id),
};

const leavesApi = {
    getLeaves: () => ipcRenderer.invoke('leaves:getLeaves'),
    addLeave: (leave) => ipcRenderer.invoke('leaves:addLeave', leave),
    approveLeave: (id, approver) => ipcRenderer.invoke('leaves:approveLeave', id, approver),
    rejectLeave: (id, approver) => ipcRenderer.invoke('leaves:rejectLeave', id, approver),
    deleteLeave: (id) => ipcRenderer.invoke('leaves:deleteLeave', id),
};

const performancesApi = {
    getPerformances: () => ipcRenderer.invoke('performances:getPerformances'),
    addPerformance: (perf) => ipcRenderer.invoke('performances:addPerformance', perf),
    deletePerformance: (id) => ipcRenderer.invoke('performances:deletePerformance', id),
};

const requestsApi = {
    getRequests: () => ipcRenderer.invoke('requests:getRequests'),
    addRequest: (request) => ipcRenderer.invoke('requests:addRequest', request),
    updateRequestStatus: (id, status) => ipcRenderer.invoke('requests:updateRequestStatus', id, status),
    deleteRequest: (id) => ipcRenderer.invoke('requests:deleteRequest', id),
};

const notificationsApi = {
    getNotifications: () => ipcRenderer.invoke('notifications:getNotifications'),
    addNotification: (notification) => ipcRenderer.invoke('notifications:addNotification', notification),
    markNotificationRead: (id) => ipcRenderer.invoke('notifications:markNotificationRead', id),
};

const settingsApi = {
    getSettings: () => ipcRenderer.invoke('settings:getSettings'),
    saveSettings: (settings) => ipcRenderer.invoke('settings:saveSettings', settings),
};

const trainingsApi = {
    getTrainings: () => ipcRenderer.invoke('trainings:getTrainings'),
    saveTraining: (training) => ipcRenderer.invoke('trainings:saveTraining', training),
    deleteTraining: (id) => ipcRenderer.invoke('trainings:deleteTraining', id),
};

const assetsApi = {
    getAssets: () => ipcRenderer.invoke('assets:getAssets'),
    saveAsset: (asset) => ipcRenderer.invoke('assets:saveAsset', asset),
    deleteAsset: (id) => ipcRenderer.invoke('assets:deleteAsset', id),
};

// -------------------- الاشتراكات والتفعيل (للمسؤول) --------------------
const subscriptionsApi = {
    getState: () => ipcRenderer.invoke('subscriptions:getState'),
    savePlans: (plans) => ipcRenderer.invoke('subscriptions:savePlans', plans),
    createLicense: (data) => ipcRenderer.invoke('subscriptions:createLicense', data),
    setStatus: (id, status) => ipcRenderer.invoke('subscriptions:setStatus', id, status),
    activate: (key, device, ip) => ipcRenderer.invoke('subscriptions:activate', key, device, ip),
    extend: (id, days) => ipcRenderer.invoke('subscriptions:extend', id, days),
    deleteLicense: (id) => ipcRenderer.invoke('subscriptions:delete', id),
    log: (logEvent) => ipcRenderer.invoke('subscriptions:log', logEvent),
    generateKey: () => ipcRenderer.invoke('subscriptions:generateKey'),
    activateRemote: (licenseKey, serverUrl) => ipcRenderer.invoke('subscriptions:activateRemote', licenseKey, serverUrl),
    verifyRemote: () => ipcRenderer.invoke('subscriptions:verifyRemote'),
    remoteState: () => ipcRenderer.invoke('subscriptions:remoteState'),
};

// حالة وضع المطور (لوحات المطور فقط)
const getDevState = () => ipcRenderer.invoke('app:devState');

// -------------------- بوابة الموظف (Self-Service) --------------------
const portalApi = {
    getMyAttendance: (empId) => ipcRenderer.invoke('attendance:getEmployeeAttendance', empId),
    getMyLeaves: (empId) => ipcRenderer.invoke('leaves:getEmployeeLeaves', empId),
    getMyRequests: (empId) => ipcRenderer.invoke('requests:getEmployeeRequests', empId),
    getMyPerformances: (empId) => ipcRenderer.invoke('performances:getEmployeePerformances', empId),
    applyLeave: (data) => ipcRenderer.invoke('leaves:addLeave', data),
    createRequest: (data) => ipcRenderer.invoke('requests:addRequest', data),
    punch: (empId, method, location) => ipcRenderer.invoke('attendance:punch', empId, method, location),
};

contextBridge.exposeInMainWorld('electronAPI', {
    ...api,
    ...reportsApi,
    ...attendanceApi,
    ...leavesApi,
    ...performancesApi,
    ...requestsApi,
    ...notificationsApi,
    ...settingsApi,
    ...trainingsApi,
    ...assetsApi,
    // مساحة الاشتراكات المتداخلة (تستخدمها لوحة تحكم المسؤول في index.html)
    subscriptions: subscriptionsApi,
    ...portalApi
});

contextBridge.exposeInMainWorld('reportsAPI', reportsApi);
contextBridge.exposeInMainWorld('attendanceAPI', attendanceApi);
contextBridge.exposeInMainWorld('leavesAPI', leavesApi);
contextBridge.exposeInMainWorld('performancesAPI', performancesApi);
contextBridge.exposeInMainWorld('requestsAPI', requestsApi);
contextBridge.exposeInMainWorld('notificationsAPI', notificationsApi);
contextBridge.exposeInMainWorld('settingsAPI', settingsApi);
contextBridge.exposeInMainWorld('trainingsAPI', trainingsApi);
contextBridge.exposeInMainWorld('assetsAPI', assetsApi);

const aiApi = {
    ask: (query) => ipcRenderer.invoke('ai:ask', query),
};

contextBridge.exposeInMainWorld('aiAPI', aiApi);
contextBridge.exposeInMainWorld('portalAPI', portalApi);
contextBridge.exposeInMainWorld('subscriptionsAPI', subscriptionsApi);