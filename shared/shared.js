// shared/shared.js
(function() {
    'use strict';

    // ---------- Event Bus ----------
    class EventBus {
        constructor() {
            this._events = {};
        }
        on(event, callback) {
            if (!this._events[event]) this._events[event] = [];
            this._events[event].push(callback);
        }
        off(event, callback) {
            if (!this._events[event]) return;
            this._events[event] = this._events[event].filter(cb => cb !== callback);
        }
        emit(event, data) {
            if (!this._events[event]) return;
            this._events[event].forEach(cb => cb(data));
        }
    }

    // ---------- Data Store ----------
    class DataStore {
        constructor(eventBus) {
            this._eventBus = eventBus;
            this._data = this._load();
            if (!this._data.employees || this._data.employees.length === 0) {
                this._data = this._getDefaultData();
                this._save();
            }
        }

        _load() {
            try {
                const raw = localStorage.getItem('hrms_data');
                return raw ? JSON.parse(raw) : {};
            } catch { return {}; }
        }

        _save() {
            localStorage.setItem('hrms_data', JSON.stringify(this._data));
        }

        _emit(entity) {
            this._eventBus.emit(entity + 'Updated', this._data[entity]);
        }

        // ----- بيانات افتراضية (نفس البيانات الموجودة في index.html الأصلي) -----
        _getDefaultData() {
            return {
                employees: [
                    { id: 1, code: 'EMP-001', name: 'أحمد محمد', dept: 'تقنية المعلومات', position: 'مدير تقنية المعلومات',
                        joinDate: '2020-03-15', phone: '0501111111', email: 'ahmed@company.com', baseSalary: 22000,
                        allowances: 3500, leaveBalance: 30, usedLeaves: 5, status: 'نشط' },
                    { id: 2, code: 'EMP-002', name: 'سارة عبدالله', dept: 'الموارد البشرية', position: 'مديرة الموارد البشرية',
                        joinDate: '2019-07-01', phone: '0502222222', email: 'sara@company.com', baseSalary: 18000,
                        allowances: 2500, leaveBalance: 30, usedLeaves: 8, status: 'نشط' },
                    { id: 3, code: 'EMP-003', name: 'خالد العتيبي', dept: 'تقنية المعلومات', position: 'مطور أول',
                        joinDate: '2021-01-10', phone: '0503333333', email: 'khaled@company.com', baseSalary: 16000,
                        allowances: 2000, leaveBalance: 25, usedLeaves: 3, status: 'نشط' },
                    { id: 4, code: 'EMP-004', name: 'نورة القحطاني', dept: 'المالية', position: 'مديرة مالية',
                        joinDate: '2018-11-20', phone: '0504444444', email: 'noura@company.com', baseSalary: 20000,
                        allowances: 3000, leaveBalance: 28, usedLeaves: 10, status: 'نشط' },
                    { id: 5, code: 'EMP-005', name: 'فيصل الحربي', dept: 'التسويق', position: 'أخصائي تسويق',
                        joinDate: '2022-05-15', phone: '0505555555', email: 'faisal@company.com', baseSalary: 12000,
                        allowances: 1500, leaveBalance: 22, usedLeaves: 2, status: 'نشط' },
                    { id: 6, code: 'EMP-006', name: 'منى الشمري', dept: 'الموارد البشرية', position: 'أخصائية توظيف',
                        joinDate: '2023-02-01', phone: '0506666666', email: 'mona@company.com', baseSalary: 11000,
                        allowances: 1000, leaveBalance: 20, usedLeaves: 1, status: 'نشط' },
                    { id: 7, code: 'EMP-007', name: 'عمر السيد', dept: 'المبيعات', position: 'مندوب مبيعات',
                        joinDate: '2024-01-10', phone: '0507777777', email: 'omar@company.com', baseSalary: 9000,
                        allowances: 2000, leaveBalance: 18, usedLeaves: 0, status: 'نشط' },
                ],
                attendance: [],
                leaves: [
                    { id: 101, empId: 1, empName: 'أحمد محمد', type: 'سنوية', startDate: '2026-04-10',
                        endDate: '2026-04-20', days: 10, reason: 'إجازة عائلية', status: 'معلقة', approver: '-',
                        source: 'تطبيق الجوال', appliedDate: '2026-04-01' },
                    { id: 102, empId: 3, empName: 'خالد العتيبي', type: 'مرضية', startDate: '2026-04-05',
                        endDate: '2026-04-07', days: 3, reason: 'وعكة صحية', status: 'معتمدة', approver: 'سارة عبدالله',
                        source: 'مكتب HR', appliedDate: '2026-04-04' },
                    { id: 103, empId: 5, empName: 'فيصل الحربي', type: 'دراسية', startDate: '2026-05-01',
                        endDate: '2026-05-15', days: 15, reason: 'دورة تسويق رقمي', status: 'معلقة', approver: '-',
                        source: 'تطبيق الجوال', appliedDate: '2026-04-08' },
                ],
                performances: [
                    { id: 201, empId: 1, empName: 'أحمد محمد', dept: 'تقنية المعلومات', quarter: 'Q1-2026',
                        score: 95, rating: 'ممتاز', reviewer: 'سارة عبدالله', strengths: 'القيادة، حل المشكلات، سرعة الإنجاز',
                        improvements: 'التفويض', date: '2026-03-30' },
                    { id: 202, empId: 2, empName: 'سارة عبدالله', dept: 'الموارد البشرية', quarter: 'Q1-2026',
                        score: 92, rating: 'ممتاز', reviewer: 'أحمد محمد', strengths: 'التواصل، التوظيف، التدريب',
                        improvements: 'التقارير الدورية', date: '2026-03-28' },
                    { id: 203, empId: 3, empName: 'خالد العتيبي', dept: 'تقنية المعلومات', quarter: 'Q1-2026',
                        score: 88, rating: 'جيد جداً', reviewer: 'أحمد محمد', strengths: 'البرمجة، الابتكار',
                        improvements: 'إدارة الوقت', date: '2026-03-25' },
                    { id: 204, empId: 4, empName: 'نورة القحطاني', dept: 'المالية', quarter: 'Q1-2026',
                        score: 90, rating: 'ممتاز', reviewer: 'أحمد محمد', strengths: 'الدقة، التحليل المالي',
                        improvements: 'التواصل مع الأقسام', date: '2026-03-22' },
                    { id: 205, empId: 5, empName: 'فيصل الحربي', dept: 'التسويق', quarter: 'Q1-2026',
                        score: 75, rating: 'جيد', reviewer: 'سارة عبدالله', strengths: 'الإبداع، التسويق الرقمي',
                        improvements: 'الالتزام بالمواعيد', date: '2026-03-20' },
                    { id: 206, empId: 6, empName: 'منى الشمري', dept: 'الموارد البشرية', quarter: 'Q4-2025',
                        score: 82, rating: 'جيد جداً', reviewer: 'سارة عبدالله', strengths: 'المقابلات، الفرز',
                        improvements: 'التقارير', date: '2025-12-20' },
                    { id: 207, empId: 7, empName: 'عمر السيد', dept: 'المبيعات', quarter: 'Q1-2026',
                        score: 68, rating: 'مقبول', reviewer: 'نورة القحطاني', strengths: 'الإقناع، خدمة العملاء',
                        improvements: 'تحقيق الأهداف', date: '2026-03-18' },
                ],
                employeeRequests: [
                    { id: 301, empId: 1, empName: 'أحمد محمد', type: 'طلب ترقية', details: 'طلب ترقية إلى مدير تنفيذي',
                        date: '2026-04-02', status: 'معلقة', read: false, source: 'تطبيق الجوال' },
                    { id: 302, empId: 5, empName: 'فيصل الحربي', type: 'شكوى', details: 'تأخر صرف بدل النقل',
                        date: '2026-04-05', status: 'معلقة', read: false, source: 'البريد الإلكتروني' },
                ],
                notifications: [
                    { id: 401, message: '⚠️ تنبيه: طلب إجازة جديد من أحمد محمد', type: 'leave', read: false,
                        createdAt: new Date().toISOString() },
                    { id: 402, message: '📥 طلب ترقية من أحمد محمد بانتظار المراجعة', type: 'request', read: false,
                        createdAt: new Date(Date.now() - 86400000).toISOString() },
                ],
                trainings: [
                    { id: 501, title: 'أساسيات الأمن السيبراني', provider: 'أكاديمية التقنية', startDate: '2026-05-01',
                        endDate: '2026-05-10', enrolled: [1, 3, 6], maxCapacity: 20, cost: 5000, status: 'مفتوح' },
                ],
                assets: [
                    { id: 601, name: 'لابتوب Dell XPS', serialNumber: 'SN-DELL-001', assignedTo: 1,
                        assignedName: 'أحمد محمد', category: 'أجهزة حاسب', purchaseDate: '2025-06-01', value: 7500,
                        status: 'مُسند' },
                    { id: 602, name: 'طابعة HP LaserJet', serialNumber: 'SN-HP-002', assignedTo: null,
                        assignedName: '-', category: 'طابعات', purchaseDate: '2024-03-15', value: 3200,
                        status: 'متاح' },
                ],
                settings: {
                    companyName: 'شركة التقنية المتقدمة',
                    email: 'hr@company.com',
                    socialInsurance: 11,
                    taxRate: 5,
                    workHours: 8,
                    workDays: 5,
                    zkteco: 'مفعل'
                }
            };
        }

        // --- CRUD for employees ---
        getEmployees() { return this._data.employees || []; }
        setEmployees(employees) { this._data.employees = employees;
            this._save();
            this._emit('employees'); }
        addEmployee(emp) { this._data.employees.push(emp);
            this._save();
            this._emit('employees'); }
        updateEmployee(id, updates) {
            const idx = this._data.employees.findIndex(e => e.id === id);
            if (idx !== -1) { Object.assign(this._data.employees[idx], updates);
                this._save();
                this._emit('employees'); }
        }
        deleteEmployee(id) {
            this._data.employees = this._data.employees.filter(e => e.id !== id);
            this._save();
            this._emit('employees');
        }

        // --- Attendance ---
        getAttendance() { return this._data.attendance || []; }
        addAttendance(record) { this._data.attendance.push(record);
            this._save();
            this._emit('attendance'); }
        updateAttendance(id, updates) {
            const idx = this._data.attendance.findIndex(a => a.id === id);
            if (idx !== -1) { Object.assign(this._data.attendance[idx], updates);
                this._save();
                this._emit('attendance'); }
        }

        // --- Leaves ---
        getLeaves() { return this._data.leaves || []; }
        addLeave(leave) { this._data.leaves.push(leave);
            this._save();
            this._emit('leaves'); }
        updateLeave(id, updates) {
            const idx = this._data.leaves.findIndex(l => l.id === id);
            if (idx !== -1) { Object.assign(this._data.leaves[idx], updates);
                this._save();
                this._emit('leaves'); }
        }

        // --- Performances ---
        getPerformances() { return this._data.performances || []; }
        addPerformance(perf) { this._data.performances.push(perf);
            this._save();
            this._emit('performances'); }

        // --- Employee Requests ---
        getEmployeeRequests() { return this._data.employeeRequests || []; }
        addEmployeeRequest(req) { this._data.employeeRequests.push(req);
            this._save();
            this._emit('employeeRequests'); }
        updateEmployeeRequest(id, updates) {
            const idx = this._data.employeeRequests.findIndex(r => r.id === id);
            if (idx !== -1) { Object.assign(this._data.employeeRequests[idx], updates);
                this._save();
                this._emit('employeeRequests'); }
        }

        // --- Notifications ---
        getNotifications() { return this._data.notifications || []; }
        addNotification(notif) { this._data.notifications.push(notif);
            this._save();
            this._emit('notifications'); }
        markNotificationRead(id) {
            const idx = this._data.notifications.findIndex(n => n.id === id);
            if (idx !== -1) { this._data.notifications[idx].read = true;
                this._save();
                this._emit('notifications'); }
        }

        // --- Trainings ---
        getTrainings() { return this._data.trainings || []; }
        addTraining(training) { this._data.trainings.push(training);
            this._save();
            this._emit('trainings'); }

        // --- Assets ---
        getAssets() { return this._data.assets || []; }
        addAsset(asset) { this._data.assets.push(asset);
            this._save();
            this._emit('assets'); }

        // --- Settings ---
        getSettings() { return this._data.settings || {}; }
        updateSettings(settings) { Object.assign(this._data.settings, settings);
            this._save();
            this._emit('settings'); }

        // --- Utility ---
        getNextId() {
            const maxId = Math.max(
                ...this._data.employees.map(e => e.id),
                ...this._data.attendance.map(a => a.id),
                ...this._data.leaves.map(l => l.id),
                ...this._data.performances.map(p => p.id),
                ...this._data.employeeRequests.map(r => r.id),
                ...this._data.notifications.map(n => n.id),
                ...this._data.trainings.map(t => t.id),
                ...this._data.assets.map(a => a.id),
                0
            );
            return maxId + 1;
        }
    }

    // ---------- Auth Service ----------
    class AuthService {
        constructor(dataStore) {
            this._dataStore = dataStore;
            this._currentUser = null;
            this._loadSession();
        }

        _loadSession() {
            try {
                const raw = localStorage.getItem('hrms_session');
                if (raw) this._currentUser = JSON.parse(raw);
            } catch { this._currentUser = null; }
        }

        _saveSession() {
            if (this._currentUser) {
                localStorage.setItem('hrms_session', JSON.stringify(this._currentUser));
            } else {
                localStorage.removeItem('hrms_session');
            }
        }

        login(username, password) {
            // Admin login
            if (username === 'admin' && password === 'admin123') {
                this._currentUser = { name: 'المسؤول', role: 'مدير النظام', isAdmin: true };
                this._saveSession();
                window.SharedServices.EventBus.emit('authChanged', this._currentUser);
                return { success: true, user: this._currentUser };
            }
            // Employee login: code + '123456'
            const employees = this._dataStore.getEmployees();
            const emp = employees.find(e => e.code === username);
            if (emp && password === '123456') {
                this._currentUser = { ...emp, isAdmin: false };
                this._saveSession();
                window.SharedServices.EventBus.emit('authChanged', this._currentUser);
                return { success: true, user: this._currentUser };
            }
            return { success: false, message: 'بيانات الدخول غير صحيحة' };
        }

        logout() {
            this._currentUser = null;
            this._saveSession();
            window.SharedServices.EventBus.emit('authChanged', null);
        }

        getCurrentUser() {
            return this._currentUser;
        }

        isAdmin() {
            return this._currentUser && this._currentUser.isAdmin === true;
        }

        isEmployee() {
            return this._currentUser && this._currentUser.isAdmin === false;
        }
    }

    // ---------- Initialize singletons ----------
    const eventBus = new EventBus();
    const dataStore = new DataStore(eventBus);
    const authService = new AuthService(dataStore);

    // Expose to global
    window.SharedServices = {
        EventBus: eventBus,
        DataStore: dataStore,
        AuthService: authService
    };

})();