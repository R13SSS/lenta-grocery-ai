(() => {
  if (document.getElementById('lga-companion-root')) return;
  const root = document.createElement('div');
  root.id = 'lga-companion-root';
  const shadow = root.attachShadow({ mode: 'closed' });
  const defaults = { schemaVersion: 1, servings: 2, mealsPerDay: 3, maxPrepMinutes: 45, excludedIngredients: [], pantryEnabled: true, costEnabled: true };
  const safe = (raw) => {
    const data = raw && typeof raw === 'object' ? raw : {};
    const bounded = (v, min, max, fallback) => Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.trunc(Number(v)))) : fallback;
    return { schemaVersion: 1, servings: bounded(data.servings,1,12,2), mealsPerDay: bounded(data.mealsPerDay,1,6,3), maxPrepMinutes: bounded(data.maxPrepMinutes,0,240,45), excludedIngredients: Array.isArray(data.excludedIngredients) ? [...new Set(data.excludedIngredients.filter(x=>typeof x==='string').map(x=>x.trim()).filter(x=>x.length>0&&x.length<=60))].slice(0,20) : [], pantryEnabled: typeof data.pantryEnabled==='boolean' ? data.pantryEnabled : true, costEnabled: typeof data.costEnabled==='boolean' ? data.costEnabled : true };
  };
  shadow.innerHTML = `
    <style>
      :host{font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#222}
      *{box-sizing:border-box}
      .launcher{position:fixed;right:24px;bottom:24px;z-index:2147483647;border:0;border-radius:999px;background:#ffcf32;color:#171717;font-weight:750;padding:14px 18px;box-shadow:0 6px 24px #0002;cursor:pointer}
      .backdrop{position:fixed;inset:0;background:#1117;z-index:2147483646;display:none}
      .drawer{position:fixed;right:0;top:0;bottom:0;width:min(410px,100vw);background:#f7f7f8;z-index:2147483647;box-shadow:-10px 0 35px #0002;display:none;overflow:auto;padding:20px}
      .drawer.open,.backdrop.open{display:block}
      header{display:flex;justify-content:space-between;align-items:center;margin-bottom:22px}
      .brand{display:flex;align-items:center;gap:10px;font-weight:800}
      .mark{display:grid;place-items:center;width:34px;height:34px;background:#ffcf32;border-radius:10px;font-size:18px}
      button{font:inherit;cursor:pointer}
      .close{border:0;background:#e8e8ea;border-radius:50%;width:36px;height:36px;font-size:20px}
      h1{font-size:23px;margin:0 0 6px;letter-spacing:-.4px}
      .intro{color:#777;font-size:13px;line-height:1.45;margin:0 0 20px}
      .section{background:white;border:1px solid #e8e9eb;border-radius:16px;padding:17px;margin:0 0 12px}
      h2{font-size:15px;margin:0 0 16px}
      .row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:11px 0;border-bottom:1px solid #f0f0f1}
      .row:last-child{border-bottom:0}
      .row label{font-size:14px;font-weight:600}
      .row small{display:block;color:#777;font-size:12px;font-weight:400;margin-top:3px}
      input[type=number]{width:75px;border:1px solid #ddd;border-radius:9px;padding:9px;font:inherit}
      select{width:110px;border:1px solid #ddd;border-radius:9px;padding:8px;font:inherit;background:#fff}
      .toggle{display:flex;align-items:flex-start;gap:10px;margin:12px 0;font-size:14px}
      .toggle input{margin-top:3px;accent-color:#222}
      textarea{width:100%;min-height:80px;border:1px solid #ddd;border-radius:10px;padding:10px;font:inherit;resize:vertical}
      .hint{color:#777;font-size:12px;line-height:1.45;margin:6px 0 0}
      .save{background:#222;color:white;border:0;border-radius:12px;width:100%;padding:14px;font-weight:700;margin:4px 0}.reset{background:#e8e8ea;color:#333;border:0;border-radius:12px;width:100%;padding:12px;font-weight:650;margin:4px 0}
      .status{font-size:12px;color:#438a58;text-align:center;min-height:18px}
    </style>
    <button class="launcher" type="button">✨ Подбор рецептов</button>
    <div class="backdrop"></div>
    <aside class="drawer" aria-label="Настройки пользователя">
      <header><div class="brand"><span class="mark">L</span><span>Grocery AI</span></div><button class="close" aria-label="Закрыть">×</button></header>
      <h1>Ваши предпочтения</h1>
      <p class="intro">Подстроим подбор рецептов под вашу семью, время и то, что уже есть дома.</p>
      <section class="section">
        <h2>План на день</h2>
        <div class="row"><div><label for="servings">Сколько человек</label><small>Порции для рецептов</small></div><input id="servings" type="number" min="1" max="12"></div>
        <div class="row"><div><label for="meals">Блюд в подборке</label><small>Количество предложений</small></div><input id="meals" type="number" min="1" max="6"></div>
        <div class="row"><div><label for="time">Время готовки</label><small>Не больше, минут</small></div><select id="time"><option value="0">Любое</option><option value="15">15 минут</option><option value="30">30 минут</option><option value="45">45 минут</option><option value="60">1 час</option><option value="90">1,5 часа</option></select></div>
      </section>
      <section class="section">
        <h2>Что учесть</h2>
        <label class="toggle"><input id="pantry" type="checkbox"><span><strong>Учитывать продукты дома</strong><small>Уменьшать список покупок на то, что уже есть.</small></span></label>
        <label class="toggle"><input id="cost" type="checkbox"><span><strong>Показывать стоимость</strong><small>Только если есть актуальные цены.</small></span></label>
        <label for="excluded"><strong>Не предлагать ингредиенты</strong></label>
        <textarea id="excluded" placeholder="Например: кинза, грибы, оливки"></textarea>
        <p class="hint">Перечислите через запятую. Эти продукты будут исключены из рекомендаций.</p>
      </section>
      <button class="save">Сохранить предпочтения</button><button class="reset" type="button">Сбросить мои настройки</button><div class="status" role="status"></div>
    </aside>`;
  const launcher = shadow.querySelector('.launcher'), drawer=shadow.querySelector('.drawer'), backdrop=shadow.querySelector('.backdrop');
  const close=()=>{drawer.classList.remove('open');backdrop.classList.remove('open');};
  const open=()=>{drawer.classList.add('open');backdrop.classList.add('open');};
  launcher.addEventListener('click',open); shadow.querySelector('.close').addEventListener('click',close);backdrop.addEventListener('click',close);
  const fields={servings:shadow.querySelector('#servings'),meals:shadow.querySelector('#meals'),time:shadow.querySelector('#time'),pantry:shadow.querySelector('#pantry'),cost:shadow.querySelector('#cost'),excluded:shadow.querySelector('#excluded')};
  const render=(s)=>{fields.servings.value=s.servings;fields.meals.value=s.mealsPerDay;fields.time.value=String(s.maxPrepMinutes);fields.pantry.checked=s.pantryEnabled;fields.cost.checked=s.costEnabled;fields.excluded.value=s.excludedIngredients.join(', ');};
  chrome.storage.local.get('lgaUserSettings').then(result=>render(safe(result.lgaUserSettings))).catch(()=>render(defaults));
  shadow.querySelector('.reset').addEventListener('click',async()=>{try{await chrome.storage.local.set({lgaUserSettings:defaults});render(defaults);shadow.querySelector('.status').textContent='Настройки сброшены';}catch{shadow.querySelector('.status').textContent='Не удалось сбросить';}});\n  shadow.querySelector('.save').addEventListener('click',async()=>{
    const s=safe({servings:fields.servings.value,mealsPerDay:fields.meals.value,maxPrepMinutes:fields.time.value,pantryEnabled:fields.pantry.checked,costEnabled:fields.cost.checked,excludedIngredients:fields.excluded.value.split(',').map(x=>x.trim()).filter(Boolean)});
    try{await chrome.storage.local.set({lgaUserSettings:s});render(s);shadow.querySelector('.status').textContent='Настройки сохранены';}
    catch{shadow.querySelector('.status').textContent='Не удалось сохранить. Попробуйте ещё раз.';}
  });
  document.documentElement.append(root);
})();