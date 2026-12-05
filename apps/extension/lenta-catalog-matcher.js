(() => {
  if (globalThis.LgaCatalogMatcher) return;
  const tokens=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g,'е').match(/[а-яa-z]{3,}/gu)||[];
  const stopWords=new Set(['для','при','или','без','шт','штук','грамм','грам','мл','литр','кг','упаковка','упаковке','свежий','свежая','свежее']);
  const stem=token=>token.length>4?token.replace(/(?:иями|ями|ами|ого|его|ому|ему|ыми|ими|ая|яя|ое|ее|ые|ие|ый|ий|ой|ую|юю|ых|их|ым|им|ом|ем|а|я|ы|и|у|ю|е|о|ь)$/u,''):token;
  const signals=[
    {name:'копчёный',pattern:/(?:копч[её]н|smoked)/iu},{name:'маринованный',pattern:/(?:маринован|marinated)/iu},
    {name:'замороженный',pattern:/(?:заморож|морожен|frozen)/iu},{name:'сушёный',pattern:/(?:суш[её]н|вялен|dried)/iu},
    {name:'консервированный',pattern:/(?:консерв|canned|tinned)/iu},{name:'сладкий/ароматизированный',pattern:/(?:шоколад|клубнич|ягод|ванил|карамел|подслащ|с сахар)/iu},
    {name:'растительный заменитель',pattern:/(?:растительн.{0,12}(?:напит|молок)|(?:овсян|соев|миндал).{0,8}молок|молок.{0,8}(?:овсян|соев|миндал))/iu},
    {name:'сухой/порошковый',pattern:/(?:(?:сух|порошков).{0,8}(?:молок|сливк)|(?:молок|сливк).{0,8}(?:сух|порошков))/iu},
    {name:'сгущённый',pattern:/сгущ[её]н/iu}
  ];
  const score=(productName,ingredientText)=>{
    const product=String(productName||'').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
    const ingredient=String(ingredientText||'').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
    const resolver=globalThis.LgaRecipeDomain?.resolveIngredientName;
    const resolution=typeof resolver==='function'?resolver(ingredientText):{status:'unresolved'};
    const semanticCheck=globalThis.LgaRecipeDomain?.isProductVariantCompatible;
    if(typeof semanticCheck==='function'&&!semanticCheck(productName,ingredientText)){
      const variants=globalThis.LgaRecipeDomain?.detectProductVariants?.(productName)||[];
      return{score:0,level:'review',compatible:false,ingredientResolution:resolution.status,reason:variants.length?'Форма продукта не соответствует запросу рецепта':'Обнаружен продукт-заменитель или другая технологическая форма'};
    }
    if(resolution.status==='ambiguous')return{score:0,level:'review',compatible:true,ingredientResolution:'ambiguous',candidates:resolution.candidates,reason:'Название ингредиента неоднозначно в справочнике'};
    const canonicalName=resolution.status==='resolved'?resolution.displayName:ingredientText;
    const required=[...new Set(tokens(canonicalName).filter(t=>!stopWords.has(t)).map(stem).filter(t=>t.length>=3))];
    if(!required.length)return{score:0,level:'review',compatible:true,ingredientResolution:resolution.status,reason:'Недостаточно данных для сравнения'};
    const productTokens=tokens(product).map(stem);
    const matched=required.filter(token=>productTokens.some(candidate=>candidate.startsWith(token)||token.startsWith(candidate)));
    let value=Math.floor(matched.length/required.length*100+0.5);
    const requested=signals.filter(signal=>signal.pattern.test(ingredient));
    const found=signals.filter(signal=>signal.pattern.test(product));
    const unexpected=found.filter(signal=>!requested.some(item=>item.name===signal.name));
    const missing=requested.filter(signal=>!found.some(item=>item.name===signal.name));
    if(unexpected.length)value=Math.min(value,35);
    if(missing.length)value=Math.min(value,55);
    const resolved=resolution.status==='resolved';
    const level=resolved?(value>=80?'high':value>=50?'medium':'review'):'review';
    const reason=unexpected.length?'Неподтверждённая особенность: '+unexpected.map(x=>x.name).join(', '):
      missing.length?'Не подтверждена особенность рецепта: '+missing.map(x=>x.name).join(', '):
      matched.length===required.length?'Все ключевые слова канонического ингредиента найдены':
      'Совпали ключевые слова: '+matched.length+' из '+required.length;
    return{score:value,level,compatible:true,ingredientResolution:resolution.status,...(resolved?{canonicalIngredientId:resolution.ingredientId,canonicalName:resolution.displayName}:{}),reason:resolved?reason:reason+'; ингредиент не подтверждён справочником'};
  };
  globalThis.LgaCatalogMatcher=Object.freeze({score});
})();
