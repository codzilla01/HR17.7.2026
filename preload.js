const { contextBridge, ipcRenderer } = require('electron');

const api = {
    // -------------------- المصادقة --------------------
    authenticateEmployee: (code, password) => ipcRenderer.invoke('authenticateEmployee', code, password),
    authenticateAdmin: (username, password) => ipcRenderer.invoke('authenticateAdmin', username, password),
    login: (credentials) => ipcRenderer.invoke('auth:login', credentials),
    getProfile: () => ipcRenderer.invoke('user:get-profile'),
    checkPermission: (action) => ipcRenderer.invoke('auth:check-permission', action),
    logout: () => ipcRenderer.send('auth:logout'),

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
    getVersion: () => '6.1.0'
};

const reportsApi = {
    exportExcel: () => ipcRenderer.invoke('report:exportExcel')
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
    ...assetsApi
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