(() => {
  if (document.getElementById('lga-companion-root')) return;
  const root = document.createElement('div');
  root.id = 'lga-companion-root';
  const shadow = root.attachShadow({ mode: 'closed' });
  const defaults = { schemaVersion: 1, servings: 2, mealsPerDay: 3, maxPrepMinutes: 45, excludedIngredients: [], pantryEnabled: true, costEnabled: true };
  const recipes = [
    {title:'Глинтвейн без алкоголя', subtitle:'Пряный фруктовый напиток', image:'https://cdn.lentochka.lenta.com/resample/464x464/images/recipe/2026/06/08/19-18-34-ebf13363130fb9458ba1a45651f0d9df.jpg', url:'https://lenta.com/recipes/glintvejn-bez-alkogolya-dlya-detej-4807263/', tag:'Без алкоголя'},
    {title:'Запеканка с курицей', subtitle:'Слоёная запеканка с сырной корочкой', image:'https://cdn.lentochka.lenta.com/resample/464x464/images/recipe/2026/06/08/19-33-18-5674005f19b14e31e9d0e3601b5843ca.jpg', url:'https://lenta.com/recipes/zapekanka-s-kuritsej-4807267/', tag:'В духовке'},
    {title:'Молодая картошка с чесноком', subtitle:'Запечённая картошка с ароматными травами', image:'https://cdn.lentochka.lenta.com/resample/464x464/images/recipe/2026/06/09/16-15-27-739b1a5d83e5419655afc2ce9cd8eefb.jpg', url:'https://lenta.com/recipes/molodaya-kartoshka-v-dukhovke-s-cesnokom-4807269/', tag:'Гарнир'}
  ];
  const safe = (raw) => {
    const data = raw && typeof raw === 'object' ? raw : {};
    const bounded = (v, min, max, fallback) => Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.trunc(Number(v)))) : fallback;
    return { schemaVersion: 1, servings: bounded(data.servings,1,12,2), mealsPerDay: bounded(data.mealsPerDay,1,6,3), maxPrepMinutes: bounded(data.maxPrepMinutes,0,240,45), excludedIngredients: Array.isArray(data.excludedIngredients) ? [...new Set(data.excludedIngredients.filter(x=>typeof x==='string').map(x=>x.trim()).filter(x=>x.length>0&&x.length<=60))].slice(0,20) : [], pantryEnabled: typeof data.pantryEnabled==='boolean' ? data.pantryEnabled : true, costEnabled: typeof data.costEnabled==='boolean' ? data.costEnabled : true };
  };
  shadow.innerHTML = `
    <style>
      :host{font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#202124}
      *{box-sizing:border-box}
      button{font:inherit;cursor:pointer}
      .launcher{position:fixed;right:22px;bottom:22px;z-index:2147483647;border:0;border-radius:999px;background:#ffcf32;color:#171717;font-weight:750;padding:14px 18px;box-shadow:0 6px 24px #0002;cursor:pointer;transition:transform .18s,box-shadow .18s}
      .launcher:hover{transform:translateY(-2px);box-shadow:0 10px 28px #0003}
      .backdrop{position:fixed;inset:0;background:#1118;backdrop-filter:blur(2px);z-index:2147483646;display:none}
      .drawer{position:fixed;right:0;top:0;bottom:0;width:min(440px,100vw);background:#f6f7f8;z-index:2147483647;box-shadow:-10px 0 35px #0002;display:none;overflow:auto;padding:20px 20px 30px}
      .drawer.open,.backdrop.open{display:block}
      header{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px}
      .brand{display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:-.3px}
      .mark{display:grid;place-items:center;width:34px;height:34px;background:#ffcf32;border-radius:11px;font-size:18px;color:#191919;font-weight:900}
      .brand small{font-weight:500;display:block;color:#777;font-size:11px;letter-spacing:0;margin-top:1px}
      .close{border:0;background:#e8e8ea;border-radius:50%;width:36px;height:36px;font-size:20px}
      h1{font-size:24px;margin:0 0 7px;letter-spacing:-.7px}
      .intro{color:#767a7e;font-size:13px;line-height:1.5;margin:0 0 19px}
      .tabs{display:grid;grid-template-columns:1fr 1fr;background:#e9eaec;padding:4px;border-radius:12px;margin-bottom:18px}
      .tab{border:0;background:transparent;color:#777;padding:10px;border-radius:9px;font-size:13px;font-weight:700}
      .tab.active{background:#fff;color:#202124;box-shadow:0 1px 3px #0001}
      .pane{display:none}.pane.active{display:block}
      .feature{background:#fff;border:1px solid #e8e9eb;border-radius:18px;overflow:hidden;margin-bottom:14px}
      .feature-head{padding:18px 18px 10px;display:flex;align-items:center;justify-content:space-between}
      .eyebrow{font-size:11px;font-weight:750;color:#8a8d91;text-transform:uppercase;letter-spacing:.7px}
      .feature-title{font-size:18px;font-weight:800;letter-spacing:-.4px;margin-top:4px}
      .count{font-size:12px;color:#8a8d91}
      .recipe{padding:0 14px 16px}
      .image-wrap{position:relative;overflow:hidden;border-radius:14px;background:#eee;aspect-ratio:1.12}
      .image-wrap img{width:100%;height:100%;object-fit:cover;display:block}
      .tag{position:absolute;left:12px;top:12px;background:#ffffffed;border-radius:999px;padding:7px 10px;font-size:11px;font-weight:750}
      .recipe h3{font-size:17px;line-height:1.3;letter-spacing:-.3px;margin:13px 0 5px}
      .recipe p{font-size:12px;color:#85898d;margin:0 0 12px}
      .recipe-link{display:flex;justify-content:center;align-items:center;text-decoration:none;color:#202124;background:#ffcf32;border-radius:12px;padding:12px;font-weight:750;font-size:13px}
      .carousel-controls{display:flex;align-items:center;justify-content:space-between;padding:0 18px 16px}
      .arrows{display:flex;gap:8px}
      .arrow{border:0;background:#f0f1f2;border-radius:50%;width:34px;height:34px;font-size:17px}
      .dots{display:flex;gap:5px}.dot{width:6px;height:6px;border-radius:99px;background:#d8dadd}.dot.active{width:18px;background:#222}
      .disclaimer{background:#fff9e6;border:1px solid #f3e5b7;border-radius:13px;padding:12px 14px;color:#7e6a30;font-size:11px;line-height:1.5;margin-bottom:15px}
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
      .status{font-size:12px;color:#438a58;text-align:center;min-height:18px;margin-top:5px}
      @media(max-width:420px){.drawer{padding:16px 14px 24px}.launcher{right:14px;bottom:14px}}
    </style>
    <button class="launcher" type="button">✨ Подбор рецептов</button>
    <div class="backdrop"></div>
    <aside class="drawer" aria-label="Lenta Grocery AI">
      <header><div class="brand"><span class="mark">L</span><div>Grocery AI<small>Умный помощник по покупкам</small></div></div><button class="close" aria-label="Закрыть">×</button></header>
      <h1>Что приготовить сегодня?</h1>
      <p class="intro">Идеи блюд и планирование покупок в одном месте — постепенно подстроим подбор под вас.</p>
      <nav class="tabs" aria-label="Разделы"><button class="tab active" data-tab="ideas">Идеи</button><button class="tab" data-tab="preferences">Мои предпочтения</button></nav>
      <section class="pane active" id="ideas-pane">
        <div class="feature">
          <div class="feature-head"><div><div class="eyebrow">Вдохновение от Ленты</div><div class="feature-title">Попробуйте эти блюда</div></div><span class="count" id="counter">1 / 3</span></div>
          <div class="recipe" id="recipe-card"></div>
          <div class="carousel-controls"><div class="dots" id="dots"></div><div class="arrows"><button class="arrow" id="prev" aria-label="Предыдущий рецепт">‹</button><button class="arrow" id="next" aria-label="Следующий рецепт">›</button></div></div>
        </div>
        <div class="disclaimer">Демонстрационная подборка рецептов с сайта Ленты. Персональные рекомендации, учёт продуктов дома и расчёт корзины подключаются в следующих этапах разработки.</div>
      </section>
      <section class="pane" id="preferences-pane">
        <div class="section">
          <h2>План на день</h2>
          <div class="row"><div><label for="servings">Сколько человек</label><small>Порции для рецептов</small></div><input id="servings" type="number" min="1" max="12"></div>
          <div class="row"><div><label for="meals">Блюд в подборке</label><small>Количество предложений</small></div><input id="meals" type="number" min="1" max="6"></div>
          <div class="row"><div><label for="time">Время готовки</label><small>Не больше, минут</small></div><select id="time"><option value="0">Любое</option><option value="15">15 минут</option><option value="30">30 минут</option><option value="45">45 минут</option><option value="60">1 час</option><option value="90">1,5 часа</option></select></div>
        </div>
        <div class="section">
          <h2>Что учесть</h2>
          <label class="toggle"><input id="pantry" type="checkbox"><span><strong>Учитывать продукты дома</strong><small>Уменьшать список покупок на то, что уже есть.</small></span></label>
          <label class="toggle"><input id="cost" type="checkbox"><span><strong>Показывать стоимость</strong><small>Только если есть актуальные цены.</small></span></label>
          <label for="excluded"><strong>Не предлагать ингредиенты</strong></label>
          <textarea id="excluded" placeholder="Например: кинза, грибы, оливки"></textarea>
          <p class="hint">Перечислите через запятую. Эти продукты будут исключены из рекомендаций после подключения ядра.</p>
        </div>
        <button class="save">Сохранить предпочтения</button><button class="reset" type="button">Сбросить мои настройки</button><div class="status" role="status"></div>
      </section>
    </aside>`;
  const launcher = shadow.querySelector('.launcher'), drawer=shadow.querySelector('.drawer'), backdrop=shadow.querySelector('.backdrop');
  const close=()=>{drawer.classList.remove('open');backdrop.classList.remove('open');};
  const open=()=>{drawer.classList.add('open');backdrop.classList.add('open');};
  launcher.addEventListener('click',open); shadow.querySelector('.close').addEventListener('click',close);backdrop.addEventListener('click',close);
  const fields={servings:shadow.querySelector('#servings'),meals:shadow.querySelector('#meals'),time:shadow.querySelector('#time'),pantry:shadow.querySelector('#pantry'),cost:shadow.querySelector('#cost'),excluded:shadow.querySelector('#excluded')};
  const render=(s)=>{fields.servings.value=s.servings;fields.meals.value=s.mealsPerDay;fields.time.value=String(s.maxPrepMinutes);fields.pantry.checked=s.pantryEnabled;fields.cost.checked=s.costEnabled;fields.excluded.value=s.excludedIngredients.join(', ');};
  chrome.storage.local.get('lgaUserSettings').then(result=>render(safe(result.lgaUserSettings))).catch(()=>render(defaults));
  shadow.querySelectorAll('.tab').forEach(tab=>tab.addEventListener('click',()=>{shadow.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===tab));shadow.querySelectorAll('.pane').forEach(x=>x.classList.toggle('active',x.id===tab.dataset.tab+'-pane'));}));
  let current=0;
  const renderRecipe=()=>{
    const r=recipes[current];
    shadow.querySelector('#recipe-card').innerHTML=`<div class="image-wrap"><img src="${r.image}" alt="" loading="lazy"><span class="tag">${r.tag}</span></div><h3>${r.title}</h3><p>${r.subtitle}</p><a class="recipe-link" href="${r.url}" target="_blank" rel="noopener noreferrer">Открыть рецепт на Ленте ↗</a>`;
    shadow.querySelector('#counter').textContent=`${current+1} / ${recipes.length}`;
    shadow.querySelector('#dots').innerHTML=recipes.map((_,i)=>`<span class="dot ${i===current?'active':''}"></span>`).join('');
  };
  shadow.querySelector('#prev').addEventListener('click',()=>{current=(current+recipes.length-1)%recipes.length;renderRecipe();});
  shadow.querySelector('#next').addEventListener('click',()=>{current=(current+1)%recipes.length;renderRecipe();});
  renderRecipe();
  shadow.querySelector('.reset').addEventListener('click',async()=>{try{await chrome.storage.local.set({lgaUserSettings:defaults});render(defaults);shadow.querySelector('.status').textContent='Настройки сброшены';}catch{shadow.querySelector('.status').textContent='Не удалось сбросить';}});
  shadow.querySelector('.save').addEventListener('click',async()=>{
    const s=safe({servings:fields.servings.value,mealsPerDay:fields.meals.value,maxPrepMinutes:fields.time.value,pantryEnabled:fields.pantry.checked,costEnabled:fields.cost.checked,excludedIngredients:fields.excluded.value.split(',').map(x=>x.trim()).filter(Boolean)});
    try{await chrome.storage.local.set({lgaUserSettings:s});render(s);shadow.querySelector('.status').textContent='Настройки сохранены';}
    catch{shadow.querySelector('.status').textContent='Не удалось сохранить. Попробуйте ещё раз.';}
  });
  document.documentElement.append(root);
})();