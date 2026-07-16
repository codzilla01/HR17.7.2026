const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    auth: {
        login: (code, pass) => ipcRenderer.invoke('auth:login', code, pass),
        logout: (token) => ipcRenderer.invoke('auth:logout', token)
    },
    // واجهات سيتم تفعيلها في المراحل القادمة
    getAttendance: () => ipcRenderer.invoke('attendance:get'),
    getLeaves: () => ipcRenderer.invoke('leaves:get'),
    getPerformances: () => ipcRenderer.invoke('performances:get')
});