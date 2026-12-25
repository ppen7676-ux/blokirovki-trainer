function showStorageStatus(message) {
  const status = document.getElementById('storageStatus');
  status.hidden = false;
  status.textContent = message;
}

function readLocal(key, fallback) {
  try {
    const cloud = globalThis.trainerCloud?.read(key, fallback);
    if (cloud !== undefined) return cloud;
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : JSON.parse(saved);
  } catch {
    showStorageStatus('Не удалось прочитать сохранённые данные. Проверьте настройки хранения в браузере.');
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    if (globalThis.trainerCloud?.write(key, value)) return true;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    showStorageStatus('Изменения не сохранены в браузере. Оставьте страницу открытой и проверьте свободное место и настройки хранения.');
    return false;
  }
}
