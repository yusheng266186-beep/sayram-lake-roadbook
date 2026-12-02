  const placeSearch = byId('place-search');
  const placeClear = byId('place-clear-query');
  const placeDay = byId('place-day');
  const placeKind = byId('place-kind');
  const placeReset = byId('place-reset');
  const regionButtons = all('[data-region]');
  const placeStacks = all('[data-place-stack]').map(node => ({
    node,
    grid:one('.directory-grid',node),
    cards:all('[data-place-card]',node),
    companion:one('.place-companion',node),
    count:one('[data-stack-count]',node),
    pager:one('.stack-pager',node),
    page:0,
    matches:[],
  }));
  const placesPerPage = 4;
  let activeRegion='all';
  let directoryMapScope=null;

  function showStackPage(stack) {
    const offset=stack.page*placesPerPage;
    const visible=stack.matches.slice(offset,offset+placesPerPage);
    const visibleSet=new Set(visible);
    for (const card of stack.cards) card.hidden=!visibleSet.has(card);
    stack.companion.hidden=visible.length%2===0;
    if (stack.node.open) {
      for (const card of visible) revealArt(one('img',card));
      if (!stack.companion.hidden) revealArt(one('img',stack.companion));
    }
    stack.count.textContent=stack.matches.length+' 处';
    stack.pager.hidden=stack.matches.length<=placesPerPage;
    one('[data-stack-page]',stack.pager).textContent=visible.length ? (offset+1)+'–'+(offset+visible.length)+' / '+stack.matches.length : '';
    one('[data-stack-step="-1"]',stack.pager).setAttribute('aria-disabled',String(stack.page===0));
    one('[data-stack-step="1"]',stack.pager).setAttribute('aria-disabled',String(offset+visible.length>=stack.matches.length));
  }

  function showStack(stack) {
    for (const group of placeStacks) {
      if (group!==stack && group.node.open) settleDrawer(group.node,false);
    }
    if (!stack.node.open) openGuideDrawer(stack.node);
    for (const card of stack.matches.slice(stack.page*placesPerPage,(stack.page+1)*placesPerPage)) {
      revealArt(one('img',card));
    }
    if (!stack.companion.hidden) revealArt(one('img',stack.companion));
    sceneAt('#directory',stack.node.dataset.sceneKey);
  }

  function filterPlaces(openMatch = true) {
    placeClear.hidden=!placeSearch.value.length;
    const terms=placeSearch.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const day=Number(placeDay.value);
    const kind=placeKind.value;
    let shown=0;
    for (const stack of placeStacks) {
      stack.matches=activeRegion!=='all' && activeRegion!==stack.node.dataset.placeStack ? [] : stack.cards.filter(card => {
        const index=Number(card.dataset.placeCard);
        const place=guide.places[index];
        const text=[place.title,place.formerTitle,place.address,place.area,place.category].join(' ').toLocaleLowerCase();
        return (!directoryMapScope || directoryMapScope.indices.has(index))
          && terms.every(term=>text.includes(term)) && (!day||place.days.includes(day)) && (!kind||place.category===kind);
      });
      stack.page=0;
      stack.node.hidden=stack.matches.length===0;
      if (stack.node.hidden && stack.node.open) settleDrawer(stack.node,false);
      showStackPage(stack);
      shown+=stack.matches.length;
    }
    byId('place-count').textContent=shown===guide.places.length ? placeStacks.length+' 册 · '+shown+' 处' : '找到 '+shown+' 处';
    byId('no-places').hidden=shown>0;
    const filtered=terms.length || day || kind || activeRegion!=='all' || directoryMapScope;
    placeReset.hidden=!filtered;
    if (shown && filtered && openMatch) {
      const stack=placeStacks.find(item=>item.node.open) || placeStacks.find(item=>item.matches.length);
      showStack(stack);
    }
  }

  function directorySelection() {
    if (placeReset.hidden) return null;
    const region=regionButtons.find(button=>button.dataset.region===activeRegion);
    const labels=[
      directoryMapScope?.label,
      activeRegion==='all' ? '' : region?.textContent,
      placeDay.value ? '第 '+placeDay.value+' 天' : '',
      placeKind.value,
      placeSearch.value.trim() ? '「'+placeSearch.value.trim()+'」' : '',
    ].filter(Boolean);
    return {
      indices:new Set(placeStacks.flatMap(stack=>stack.matches.map(card=>Number(card.dataset.placeCard)))),
      label:labels.join(' · '),
      kind:placeKind.value,
    };
  }

  function changeRegion(region, filter=true) {
    activeRegion=region;
    toggleChoices(regionButtons,'region',region);
    if (filter) filterPlaces();
  }

  function syncDirectoryBack() {
    if (history.state?.guideDialog) return;
    const state=history.state;
    const back=byId('directory-return');
    back.hidden=state?.guideReturn!=='directory';
    if (!back.hidden) {
      back.href=state.guideBack;
      back.textContent=state.guideBackLabel;
    }
  }

  function updateDirectoryScope(mapScope) {
    directoryMapScope=mapScope;
    const source=byId('directory-map-scope');
    source.hidden=!mapScope;
    source.textContent=mapScope ? mapScope.label : '';
  }

  function resetPlaces(day='',mapScope=null,kind='',region='all') {
    updateDirectoryScope(mapScope);
    placeSearch.value='';
    placeKind.value=kind;
    placeDay.value=day;
    changeRegion(region,false);
    for (const stack of placeStacks) if (stack.node.open) settleDrawer(stack.node,false);
    sceneAt('#directory',placeStacks[0].node.dataset.sceneKey);
    syncFilterLabels();
    filterPlaces();
  }

  function directoryView() {
    return {
      query:placeSearch.value,day:placeDay.value,kind:placeKind.value,region:activeRegion,scope:directoryMapScope,
      stacks:placeStacks.map(({page,node})=>({page,open:node.open})),
    };
  }

  function restoreDirectoryView(saved) {
    const {query,day,kind,region,scope,stacks} = saved;
    if (query!==placeSearch.value || day!==placeDay.value || kind!==placeKind.value || region!==activeRegion || scope!==directoryMapScope) {
      placeSearch.value=query;
      placeDay.value=day;
      placeKind.value=kind;
      updateDirectoryScope(scope);
      changeRegion(region,false);
      syncFilterLabels();
      filterPlaces(false);
    }
    for (const [i,stack] of placeStacks.entries()) {
      const {page,open} = stacks[i];
      const changed = stack.node.open!==open || stack.page!==page;
      if (!changed) continue;
      if (stack.node.open!==open) settleDrawer(stack.node,open);
      stack.page=page;
      showStackPage(stack);
    }
    const current=placeStacks.find(stack=>stack.node.open);
    sceneAt('#directory',(current || placeStacks[0]).node.dataset.sceneKey);
  }

  for (const stack of placeStacks) {
    stack.node.addEventListener('toggle',()=>{
      if (!stack.node.open || stack.node.hidden || printClosed.length) return;
      const summary=one('.stack-cover',stack.node);
      holdGuideView(summary,()=>showStack(stack));
    });
    for (const button of all('[data-stack-step]',stack.pager)) {
      button.addEventListener('click',()=>{
        if (button.getAttribute('aria-disabled')==='true') return;
        stack.page+=Number(button.dataset.stackStep);
        showStackPage(stack);
        gently(stack.grid,[{opacity:.56,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
      });
    }
  }
  placeSearch.addEventListener('input',event=>{if (!event.isComposing) filterPlaces();});
  placeSearch.addEventListener('compositionend',filterPlaces);
  function clearPlaceQuery() {
    placeSearch.value='';
    filterPlaces();
    placeSearch.focus({preventScroll:true});
  }
  placeClear.addEventListener('click',clearPlaceQuery);
  placeSearch.addEventListener('keydown',event=>{
    if (event.key==='Escape' && placeSearch.value) {
      event.preventDefault();
      clearPlaceQuery();
    } else if (event.key==='Enter' && !event.isComposing) {
      event.preventDefault();
      placeSearch.blur();
      gently(byId('place-count'),[{opacity:.45},{opacity:1}],240);
    }
  });
  for (const field of [placeDay,placeKind]) field.addEventListener('change',()=>{
    syncFilterLabels();
    filterPlaces();
  });
  placeReset.addEventListener('click',()=>{
    resetPlaces();
    regionButtons[0].focus({preventScroll:true});
  });
  regionButtons.forEach(button=>button.addEventListener('click',()=>changeRegion(button.dataset.region)));

  const foodButtons=all('[data-food]');
  const foodStage=byId('food-stage');
  const foodPicker=byId('dish-picker');
  const dishes=all('[data-food-index]',foodStage).map(card=>({
    card, image:one('.food-photo img',card), title:one('h3',card).textContent,
    choice:one('[data-food-choice="'+card.dataset.foodIndex+'"]',foodPicker),
  }));
  const foodSteps=all('[data-dish-step]');
  const foodPosition=byId('food-position');
  let foodGroup='all';
  let menuDishes=dishes;
  let dishPosition=0;

  function foodRegion() {
    return {伊宁:'yining',湖区:'lake',特克斯:'tekes'}[foodGroup] || 'all';
  }

  function showDishChoices() {
    const pairedCapacity=Math.max(2,Math.min(6,2*Math.floor(foodPicker.clientWidth/170)));
    const pairedDishes=menuDishes.length-menuDishes.length%2;
    const count=Math.min(pairedCapacity,pairedDishes || menuDishes.length);
    // Keep the last strip filled with distinct dishes even when the filter returns an odd number.
    const start=Math.min(Math.floor(dishPosition/count)*count,menuDishes.length-count);
    const shown=new Set(menuDishes.slice(start,start+count));
    foodPicker.style.setProperty('--dish-columns',count);
    for (const dish of dishes) {
      dish.choice.hidden=!shown.has(dish);
    }
  }

  function showDish(position) {
    const direction = Math.sign(position-dishPosition);
    dishPosition=Math.max(0,Math.min(menuDishes.length-1,position));
    const dish=menuDishes[dishPosition];
    const changed=dish.card.hidden;
    for (const item of dishes) {
      item.card.hidden=item!==dish;
      item.choice.setAttribute('aria-pressed',String(item===dish));
      item.choice.tabIndex=item===dish ? 0 : -1;
    }
    foodPosition.textContent=(dishPosition+1)+' / '+menuDishes.length;
    foodPosition.append(htmlNode('span',' · '+dish.title,'sr'));
    for (const step of foodSteps) {
      const target=dishPosition+Number(step.dataset.dishStep);
      step.setAttribute('aria-disabled',String(target<0||target>=menuDishes.length));
    }
    sceneAt('#table',dish.image.dataset.art);
    showDishChoices();
    if (changed) {
      revealArt(dish.image);
      gently(dish.image,[
        {opacity:.58,transform:`translateX(${direction*17}px)`},{opacity:1,transform:'none'},
      ]);
      gently(one('.food-copy',dish.card),[{opacity:.62,transform:'translateY(5px)'},{opacity:1,transform:'none'}]);
    }
  }

  function filterFood(group) {
    foodGroup=group;
    toggleChoices(foodButtons,'food',group);
    menuDishes=dishes.filter(({card})=>{
      const area=card.dataset.foodArea;
      return group==='all'||group===area||(group==='湖区'&&['赛里木湖','霍城'].includes(area));
    });
    showDish(0);
  }

  for (const button of foodButtons) button.addEventListener('click',()=>{
    if (button.dataset.food!==foodGroup) filterFood(button.dataset.food);
  });
  for (const button of foodSteps) button.addEventListener('click',()=>{
    if (button.getAttribute('aria-disabled')!=='true') showDish(dishPosition+Number(button.dataset.dishStep));
  });
  for (const dish of dishes) dish.choice.addEventListener('click',()=>showDish(menuDishes.indexOf(dish)));
  foodPicker.addEventListener('keydown',event=>{
    const start=menuDishes.findIndex(dish=>dish.choice===event.target);
    if (start<0) return;
    const target={ArrowLeft:start-1,ArrowRight:start+1,Home:0,End:menuDishes.length-1}[event.key];
    if (target===undefined) return;
    event.preventDefault();
    showDish(target);
    menuDishes[dishPosition].choice.focus({preventScroll:true});
  });

  bindPhotoSwipe(foodStage,event=>event.target.closest('.food-photo')?.querySelector('img'),
    direction=>dishPosition+direction>=0 && dishPosition+direction<menuDishes.length,
    direction=>showDish(dishPosition+direction));

  function initializeCollections() {
    resetPlaces();
    filterFood('all');
    if ('ResizeObserver' in window) new ResizeObserver(showDishChoices).observe(foodPicker);
    else window.addEventListener('resize',showDishChoices);
  }
