const SettingsRepo = require('../../../database/repositories/SettingsRepository');

class SettingsService {
    async getSettings() {
        return await SettingsRepo.getAll();
    }

    async saveSettings(settings) {
        return await SettingsRepo.save(settings || {});
    }
}
module.exports = new SettingsService();
