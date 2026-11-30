import { DEFAULTS, validateSettings } from './settings-core.js';


const el = (id) => document.getElementById(id);
function setStatus(message, unsaved = false) {
  const status = el('save-state');
  status.textContent = message;
  status.classList.toggle('unsaved', unsaved);
}
function writeForm(settings) {
  el('servings').value = settings.servings;
  el('meal-slots').value = settings.mealSlots;
  el('max-prep').value = settings.maxPrepMinutes;
  el('variety').value = settings.variety;
  el('learning').value = settings.learningInfluence;
  el('pantry-enabled').checked = settings.pantryEnabled;
  el('cost-enabled').checked = settings.costEnabled;
  el('stale-days').value = settings.stalePriceDays;
  for (const [key, value] of Object.entries(settings.feedbackWeights)) el(`${key}-weight`).value = value;
  updateRangeLabels();
}
function readForm() {
  return validateSettings({
    servings: el('servings').value,
    mealSlots: el('meal-slots').value,
    maxPrepMinutes: el('max-prep').value,
    variety: el('variety').value,
    learningInfluence: el('learning').value,
    feedbackWeights: Object.fromEntries(Object.keys(DEFAULTS.feedbackWeights).map((key) => [key, el(`${key}-weight`).value])),
    pantryEnabled: el('pantry-enabled').checked,
    costEnabled: el('cost-enabled').checked,
    stalePriceDays: el('stale-days').value
  });
}
function updateRangeLabels() {
  el('variety-value').textContent = `${el('variety').value}/10`;
  el('learning-value').textContent = `${el('learning').value}/10`;
}
async function load() {
  const stored = await chrome.storage.local.get('lgaSettings');
  writeForm(validateSettings(stored.lgaSettings));
}
async function save() {
  const settings = readForm();
  await chrome.storage.local.set({ lgaDevSettings: settings });
  writeForm(settings);
  setStatus('Сохранено');
}
el('save').addEventListener('click', () => { save().catch(() => setStatus('Не удалось сохранить', true)); });
el('reset').addEventListener('click', () => { writeForm(DEFAULTS); setStatus('Изменения не сохранены', true); });
document.querySelectorAll('input').forEach((input) => input.addEventListener('input', () => setStatus('Есть несохранённые изменения', true)));
el('variety').addEventListener('input', updateRangeLabels);
el('learning').addEventListener('input', updateRangeLabels);
load().catch(() => setStatus('Не удалось загрузить настройки', true));

el('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(readForm(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lenta-grocery-ai-developer-settings.json';
  link.click();
  URL.revokeObjectURL(url);
});
el('import').addEventListener('click', () => el('import-file').click());
el('import-file').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    writeForm(validateSettings(parsed));
    setStatus('Импортировано — нажмите «Сохранить»', true);
  } catch {
    setStatus('Не удалось прочитать JSON-файл', true);
  } finally {
    event.target.value = '';
  }
});
