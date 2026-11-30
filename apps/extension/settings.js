const DEFAULTS = {
  schemaVersion: 1,
  servings: 2,
  mealSlots: 3,
  maxPrepMinutes: 45,
  variety: 5,
  learningInfluence: 6,
  feedbackWeights: { like: 2, dislike: 3, save: 2, cooked: 3, skip: 1 },
  pantryEnabled: true,
  costEnabled: false,
  stalePriceDays: 14
};
const LIMITS = {
  servings: [1, 12], mealSlots: [1, 6], maxPrepMinutes: [0, 240],
  variety: [0, 10], learningInfluence: [0, 10], stalePriceDays: [1, 90],
  feedbackWeights: { like: [0, 10], dislike: [0, 15], save: [0, 10], cooked: [0, 10], skip: [0, 5] }
};
const el = (id) => document.getElementById(id);
function clampInteger(value, bounds, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(bounds[0], Math.min(bounds[1], Math.trunc(number)));
}
function validate(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const weights = data.feedbackWeights && typeof data.feedbackWeights === 'object' ? data.feedbackWeights : {};
  return {
    schemaVersion: 1,
    servings: clampInteger(data.servings, LIMITS.servings, DEFAULTS.servings),
    mealSlots: clampInteger(data.mealSlots, LIMITS.mealSlots, DEFAULTS.mealSlots),
    maxPrepMinutes: clampInteger(data.maxPrepMinutes, LIMITS.maxPrepMinutes, DEFAULTS.maxPrepMinutes),
    variety: clampInteger(data.variety, LIMITS.variety, DEFAULTS.variety),
    learningInfluence: clampInteger(data.learningInfluence, LIMITS.learningInfluence, DEFAULTS.learningInfluence),
    feedbackWeights: Object.fromEntries(Object.keys(DEFAULTS.feedbackWeights).map((key) => [
      key, clampInteger(weights[key], LIMITS.feedbackWeights[key], DEFAULTS.feedbackWeights[key])
    ])),
    pantryEnabled: typeof data.pantryEnabled === 'boolean' ? data.pantryEnabled : DEFAULTS.pantryEnabled,
    costEnabled: typeof data.costEnabled === 'boolean' ? data.costEnabled : DEFAULTS.costEnabled,
    stalePriceDays: clampInteger(data.stalePriceDays, LIMITS.stalePriceDays, DEFAULTS.stalePriceDays)
  };
}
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
  return validate({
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
  writeForm(validate(stored.lgaSettings));
}
async function save() {
  const settings = readForm();
  await chrome.storage.local.set({ lgaSettings: settings });
  writeForm(settings);
  setStatus('Сохранено');
}
el('save').addEventListener('click', () => { save().catch(() => setStatus('Не удалось сохранить', true)); });
el('reset').addEventListener('click', () => { writeForm(DEFAULTS); setStatus('Изменения не сохранены', true); });
document.querySelectorAll('input').forEach((input) => input.addEventListener('input', () => setStatus('Есть несохранённые изменения', true)));
el('variety').addEventListener('input', updateRangeLabels);
el('learning').addEventListener('input', updateRangeLabels);
load().catch(() => setStatus('Не удалось загрузить настройки', true));
