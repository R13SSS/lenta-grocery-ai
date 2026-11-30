import { DEFAULTS, validateSettings } from './settings-core.js';
const el = (id) => document.getElementById(id);
function setStatus(message, unsaved = false) { const status=el('save-state'); status.textContent=message; status.classList.toggle('unsaved',unsaved); }
function writeForm(settings){ el('variety').value=settings.variety;el('learning').value=settings.learningInfluence;el('ai-interaction-mode').value=settings.aiInteractionMode;for(const [key,value] of Object.entries(settings.feedbackWeights))el(`${key}-weight`).value=value;updateRangeLabels();updateAIModeDescription(); }
function readForm(){return validateSettings({variety:el('variety').value,learningInfluence:el('learning').value,aiInteractionMode:el('ai-interaction-mode').value,feedbackWeights:Object.fromEntries(Object.keys(DEFAULTS.feedbackWeights).map(key=>[key,el(`${key}-weight`).value]))});}
function updateRangeLabels(){el('variety-value').textContent=`${el('variety').value}/10`;el('learning-value').textContent=`${el('learning').value}/10`;}
function updateAIModeDescription(){el('ai-mode-description').textContent=el('ai-interaction-mode').value==='conversational'?'Пользователь сможет описывать желания и привычки, просить изменить меню и обсуждать варианты. Интерфейс чата доступен на сайте; ответы появятся после подключения AI-провайдера.':'Нейросеть будет помогать системе анализировать предпочтения и улучшать подборки, не показывая пользователю отдельный чат.';}
async function load(){const stored=await chrome.storage.local.get(['lgaDevSettings','lgaSettings']);const raw=stored.lgaDevSettings??stored.lgaSettings;writeForm(validateSettings(raw));if(!stored.lgaDevSettings&&raw)await chrome.storage.local.set({lgaDevSettings:validateSettings(raw)});}
async function save(){const settings=readForm();await chrome.storage.local.set({lgaDevSettings:settings});writeForm(settings);setStatus('Сохранено');}
el('save').addEventListener('click',()=>save().catch(()=>setStatus('Не удалось сохранить',true)));
el('reset').addEventListener('click',()=>{writeForm(DEFAULTS);setStatus('Изменения не сохранены',true);});
document.querySelectorAll('input, select').forEach(input=>input.addEventListener('input',()=>setStatus('Есть несохранённые изменения',true)));
el('variety').addEventListener('input',updateRangeLabels);el('learning').addEventListener('input',updateRangeLabels);el('ai-interaction-mode').addEventListener('change',updateAIModeDescription);
load().catch(()=>setStatus('Не удалось загрузить настройки',true));
el('export').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(readForm(),null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='lenta-grocery-ai-developer-settings.json';link.click();URL.revokeObjectURL(url);});
el('import').addEventListener('click',()=>el('import-file').click());
el('import-file').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{const parsed=JSON.parse(await file.text());writeForm(validateSettings(parsed));setStatus('Импортировано — нажмите «Сохранить»',true);}catch{setStatus('Не удалось прочитать JSON-файл',true);}finally{event.target.value='';}});

const logView=el('diagnostic-log');
function formatLogEntry(entry){const time=entry.timestamp||'время неизвестно';const code=entry.code||'UNKNOWN';const level=(entry.level||'info').toUpperCase();const message=entry.message||'';const details=entry.details?JSON.stringify(entry.details):'';return '['+time+'] '+level+' '+code+' — '+message+(details?'\n'+details:'');}
async function refreshDiagnostics(){try{const stored=await chrome.storage.local.get('lgaDiagnosticLog');const entries=Array.isArray(stored.lgaDiagnosticLog)?stored.lgaDiagnosticLog:[];el('log-summary').textContent=entries.length+' записей · последние 200';logView.textContent=entries.length?entries.slice().reverse().map(formatLogEntry).join('\n\n'):'Ошибок и событий пока нет.';}catch(error){el('log-summary').textContent='Не удалось прочитать журнал: '+(error?.message||String(error));logView.textContent='DIAGNOSTIC_LOG_READ_FAILED';}}
el('refresh-log').addEventListener('click',()=>refreshDiagnostics());
el('clear-log').addEventListener('click',async()=>{try{await chrome.storage.local.remove('lgaDiagnosticLog');await refreshDiagnostics();}catch(error){el('log-summary').textContent='Не удалось очистить журнал: '+(error?.message||String(error));}});
void refreshDiagnostics();
