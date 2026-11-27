  const placeSearch = byId('place-search');
  const placeDay = byId('place-day');
  const placeKind = byId('place-kind');
  const placeReset = byId('place-reset');
  const regionButtons = all('[data-region]');
  const placeStacks = all('[data-place-stack]').map(node => ({
    node,
    grid:one('.directory-grid',node),
    cards:all('[data-place-card]',node),
    count:one('[data-stack-count]',node),
    pager:one('.stack-pager',node),
    page:0,
    matches:[],
  }));
  const placesPerPage = 5;
  let activeRegion='all';

  function showStackPage(stack) {
    const offset=stack.page*placesPerPage;
    const visible=stack.matches.slice(offset,offset+placesPerPage);
    stack.grid.dataset.single=String(visible.length<=1);
    stack.grid.style.setProperty('--stack-rows',Math.max(1,visible.length-1));
    const visibleSet=new Set(visible);
    for (const card of stack.cards) {
      card.hidden=!visibleSet.has(card);
      card.classList.toggle('is-stack-lead',visible[0]===card);
    }
    if (stack.node.open) {
      for (const card of visible) one('img',card).loading='eager';
    }
    stack.count.textContent=stack.matches.length+' 处';
    stack.pager.hidden=stack.matches.length<=placesPerPage;
    one('[data-stack-page]',stack.pager).textContent=visible.length ? (offset+1)+'–'+(offset+visible.length)+' / '+stack.matches.length : '';
    one('[data-stack-step="-1"]',stack.pager).setAttribute('aria-disabled',String(stack.page===0));
    one('[data-stack-step="1"]',stack.pager).setAttribute('aria-disabled',String(offset+visible.length>=stack.matches.length));
  }

  function showStack(stack) {
    for (const group of placeStacks) group.node.open=group===stack;
    for (const card of stack.matches.slice(stack.page*placesPerPage,(stack.page+1)*placesPerPage)) {
      one('img',card).loading='eager';
    }
    sceneAt('#directory',stack.node.dataset.sceneKey);
  }

  function filterPlaces() {
    const terms=placeSearch.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const day=Number(placeDay.value);
    const kind=placeKind.value;
    let shown=0;
    for (const stack of placeStacks) {
      stack.matches=activeRegion!=='all' && activeRegion!==stack.node.dataset.placeStack ? [] : stack.cards.filter(card => {
        const place=guide.places[Number(card.dataset.placeCard)];
        const text=[place.title,place.formerTitle,place.address,place.area,place.category].join(' ').toLocaleLowerCase();
        return terms.every(term=>text.includes(term)) && (!day||place.days.includes(day)) && (!kind||place.category===kind);
      });
      stack.page=0;
      stack.node.hidden=stack.matches.length===0;
      if (stack.node.hidden) stack.node.open=false;
      showStackPage(stack);
      shown+=stack.matches.length;
    }
    byId('place-count').textContent=shown===guide.places.length ? placeStacks.length+' 册 · '+shown+' 处' : '找到 '+shown+' 处';
    byId('no-places').hidden=shown>0;
    const filtered=terms.length || day || kind || activeRegion!=='all';
    placeReset.hidden=!filtered;
    if (shown && filtered) {
      const stack=placeStacks.find(item=>item.node.open) || placeStacks.find(item=>item.matches.length);
      showStack(stack);
    }
  }

  function changeRegion(region, filter=true) {
    activeRegion=region;
    toggleChoices(regionButtons,'region',region);
    if (filter) filterPlaces();
  }

  function resetPlaces(day='') {
    placeSearch.value='';
    placeKind.value='';
    placeDay.value=day;
    changeRegion('all',false);
    for (const stack of placeStacks) stack.node.open=false;
    sceneAt('#directory',placeStacks[0].node.dataset.sceneKey);
    syncMenus();
    const back=byId('directory-return');
    back.hidden=!day;
    if (day) {
      back.href='#day-'+day;
      back.textContent='回到第 '+day+' 天';
    }
    filterPlaces();
  }

  for (const stack of placeStacks) {
    stack.node.addEventListener('toggle',()=>{
      if (!stack.node.open || stack.node.hidden || printClosed.length) return;
      const summary=one('.stack-cover',stack.node);
      const before=summary.getBoundingClientRect().top;
      showStack(stack);
      const y=summary.getBoundingClientRect().top;
      if (before>=0 && before<innerHeight && y<0) {
        summary.scrollIntoView({block:'start',behavior:root.classList.contains('quiet-motion')?'instant':'smooth'});
      }
    });
    for (const button of all('[data-stack-step]',stack.pager)) {
      button.addEventListener('click',event=>{
        if (button.getAttribute('aria-disabled')==='true') return;
        stack.page+=Number(button.dataset.stackStep);
        showStackPage(stack);
        gently(stack.grid,[{opacity:.56,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
        if (event.detail && stack.grid.getBoundingClientRect().top<90) {
          stack.grid.scrollIntoView({block:'start',behavior:root.classList.contains('quiet-motion')?'instant':'smooth'});
        }
      });
    }
  }
  placeSearch.addEventListener('input',filterPlaces);
  placeDay.addEventListener('change',filterPlaces);
  placeKind.addEventListener('change',filterPlaces);
  placeReset.addEventListener('click',()=>{
    resetPlaces();
    placeSearch.focus({preventScroll:true});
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
  let menuDishes=dishes;
  let dishPosition=0;

  function showDishChoices() {
    const capacity=Math.max(3,Math.min(6,Math.floor(foodPicker.clientWidth/92)));
    const pages=Math.ceil(menuDishes.length/capacity);
    // Divide the last few dishes between pages so a page never ends with a lone tile.
    const page=Math.floor(dishPosition*pages/menuDishes.length);
    const start=Math.ceil(page*menuDishes.length/pages);
    const end=Math.ceil((page+1)*menuDishes.length/pages);
    const shown=new Set(menuDishes.slice(start,end));
    foodPicker.style.setProperty('--dish-columns',shown.size);
    for (const dish of dishes) {
      dish.choice.hidden=!shown.has(dish);
      if (!dish.choice.hidden) one('img',dish.choice).loading='eager';
    }
  }

  function showDish(position) {
    dishPosition=Math.max(0,Math.min(menuDishes.length-1,position));
    const dish=menuDishes[dishPosition];
    const changed=dish.card.hidden;
    for (const item of dishes) {
      item.card.hidden=item!==dish;
      item.choice.setAttribute('aria-pressed',String(item===dish));
      item.choice.tabIndex=item===dish ? 0 : -1;
    }
    dish.image.loading='eager';
    foodPosition.textContent=(dishPosition+1)+' / '+menuDishes.length;
    foodPosition.append(htmlNode('span',' · '+dish.title,'sr'));
    for (const step of foodSteps) {
      const target=dishPosition+Number(step.dataset.dishStep);
      step.setAttribute('aria-disabled',String(target<0||target>=menuDishes.length));
    }
    sceneAt('#table',dish.image.dataset.art);
    showDishChoices();
    if (changed) gently(dish.card,[{opacity:.60,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
  }

  function filterFood(group) {
    toggleChoices(foodButtons,'food',group);
    menuDishes=dishes.filter(({card})=>{
      const area=card.dataset.foodArea;
      return group==='all'||group===area||(group==='湖区'&&['赛里木湖','霍城'].includes(area));
    });
    showDish(0);
  }

  for (const button of foodButtons) button.addEventListener('click',()=>filterFood(button.dataset.food));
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

  let dishSwipe;
  foodStage.addEventListener('pointerdown',event=>{
    if (event.pointerType!=='touch' || !event.target.closest('.food-photo') || event.target.closest('button')) return;
    dishSwipe={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  foodStage.addEventListener('pointercancel',()=>{dishSwipe=null;});
  foodStage.addEventListener('pointerup',event=>{
    if (dishSwipe?.id!==event.pointerId) return;
    const dx=event.clientX-dishSwipe.x,dy=event.clientY-dishSwipe.y;
    dishSwipe=null;
    if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.5) showDish(dishPosition+(dx<0?1:-1));
  });

  function initializeCollections() {
    resetPlaces();
    filterFood('all');
    if ('ResizeObserver' in window) new ResizeObserver(showDishChoices).observe(foodPicker);
    else window.addEventListener('resize',showDishChoices);
  }
