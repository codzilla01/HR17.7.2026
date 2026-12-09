const { ipcMain } = require('electron');
const TrainingService = require('../modules/trainings/services/TrainingService');

function setupTrainingHandlers() {
    const get = async () => await TrainingService.getAll();
    const save = async (event, training) => await TrainingService.saveTraining(training);
    const remove = async (event, id) => await TrainingService.deleteTraining(id);

    // قنوات preload الجذري
    ipcMain.handle('getTrainings', get);
    ipcMain.handle('saveTraining', save);
    ipcMain.handle('deleteTraining', remove);

    // قنوات اسماوية
    ipcMain.handle('trainings:getTrainings', get);
    ipcMain.handle('trainings:saveTraining', save);
    ipcMain.handle('trainings:deleteTraining', remove);

    ipcMain.handle('trainings:enroll', async (event, trainingId, empId) =>
        await TrainingService.enroll(trainingId, empId));
}
module.exports = { setupTrainingHandlers };
