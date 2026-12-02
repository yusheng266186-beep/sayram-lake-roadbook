  function toggleChoices(items, key, selected) {
    for (const item of items) item.setAttribute('aria-pressed', String(item.dataset[key] === selected));
  }

  const menus = new Map();
  for (const select of all('select[data-theme-select]')) {
    const field = select.parentElement;
    const label = one('label',field);
    const trigger = htmlNode('button', '', 'select-trigger');
    const popup = htmlNode('div', '', 'select-popup');
    const selectedText = htmlNode('span');
    const arrow = htmlNode('span', '', 'select-arrow');
    label.id = select.id + '-label';
    selectedText.id = select.id + '-value';
    popup.id = select.id + '-options';
    popup.hidden = true;
    popup.setAttribute('role','listbox');
    popup.setAttribute('aria-labelledby',label.id);
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup','listbox');
    trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-controls',popup.id);
    trigger.setAttribute('aria-labelledby',label.id + ' ' + selectedText.id);
    trigger.append(selectedText,arrow);
    field.append(trigger,popup);
    const choices = [...select.options].map((option,index) => {
      const item = htmlNode('button',option.textContent,'select-option');
      item.type = 'button';
      item.setAttribute('role','option');
      item.tabIndex = -1;
      item.addEventListener('click', () => {
        select.selectedIndex = index;
        close(true);
        select.dispatchEvent(new Event('change',{bubbles:true}));
      });
      popup.append(item);
      return item;
    });
    function sync() {
      selectedText.textContent = select.selectedOptions[0].textContent;
      choices.forEach((item,i) => item.setAttribute('aria-selected',String(i === select.selectedIndex)));
    }
    function close(restore) {
      if (trigger.getAttribute('aria-expanded')!=='true') return;
      trigger.setAttribute('aria-expanded','false');
      popup.inert = true;
      const animation = popup.animate([{opacity:1},{opacity:0}],{duration:130});
      animation.finished.then(() => {
        if (trigger.getAttribute('aria-expanded')==='false') popup.hidden=true;
      }).catch(()=>{});
      if (restore) trigger.focus({preventScroll:true});
    }
    function placeMenu() {
      const box = field.getBoundingClientRect();
      const visual = window.visualViewport;
      const viewTop = visual?.offsetTop || 0;
      const viewBottom = viewTop + (visual?.height || innerHeight);
      const dockHeight = one('.navigation').getBoundingClientRect().height;
      // Reserve the resting position even while the bottom navigation slides in.
      const bottom = phoneLayout.matches ? Math.min(viewBottom,innerHeight-dockHeight) : viewBottom;
      const top = Math.max(viewTop,masthead.getBoundingClientRect().bottom);
      const below = bottom - box.bottom - 8;
      const above = box.top - top - 8;
      const up = below < Math.min(210,choices.length * 42) && above > below;
      popup.classList.toggle('opens-up',up);
      popup.style.setProperty('--available',Math.max(40,Math.floor(up ? above : below))+'px');
      return up;
    }
    function refreshPosition() {
      if (trigger.getAttribute('aria-expanded')==='true') placeMenu();
    }
    function open(index = select.selectedIndex) {
      for (const menu of menus.values()) menu.close(false);
      const up=placeMenu();
      popup.getAnimations().forEach(animation=>animation.cancel());
      popup.hidden = false;
      popup.inert = false;
      trigger.setAttribute('aria-expanded','true');
      gently(popup,[{opacity:.25,transform:`translateY(${up ? 5 : -5}px)`},{opacity:1,transform:'none'}],170);
      choices[index].focus({preventScroll:true});
      refreshPosition();
      keepVisible(choices[index]);
    }
    function keepVisible(choice) {
      const item = choice.getBoundingClientRect();
      const panel = popup.getBoundingClientRect();
      if (item.top < panel.top) popup.scrollTop -= panel.top - item.top + 4;
      if (item.bottom > panel.bottom) popup.scrollTop += item.bottom - panel.bottom + 4;
    }
    trigger.addEventListener('click', () => trigger.getAttribute('aria-expanded')==='true' ? close(true) : open());
    trigger.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        open();
      }
    });
    popup.addEventListener('keydown', event => {
      const index = choices.indexOf(document.activeElement);
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      } else if (event.key === 'Tab') {
        close(true);
      } else {
        const move = {Home:0,End:choices.length-1,ArrowDown:Math.min(choices.length-1,index+1),ArrowUp:Math.max(0,index-1)};
        if (event.key in move) {
          event.preventDefault();
          choices[move[event.key]].focus({preventScroll:true});
          keepVisible(choices[move[event.key]]);
        } else if (event.key.length === 1 && !event.altKey && !event.metaKey && !event.ctrlKey && event.key !== ' ') {
          const match = choices.find(item => item.textContent.startsWith(event.key));
          if (match) {
            match.focus({preventScroll:true});
            keepVisible(match);
          }
        }
      }
    });
    field.addEventListener('focusout', event => {
      if (event.relatedTarget && !field.contains(event.relatedTarget)) close(false);
    });
    label.addEventListener('click', event => {
      event.preventDefault();
      trigger.focus({preventScroll:true});
      trigger.click();
    });
    select.addEventListener('change',sync);
    select.classList.add('native-select-enhanced');
    menus.set(select,{close,sync,field,refreshPosition});
    sync();
  }
  document.addEventListener('pointerdown', event => {
    for (const menu of menus.values()) if (!menu.field.contains(event.target)) menu.close(false);
  });
  const refreshMenus=()=>{
    for (const menu of menus.values()) menu.refreshPosition();
  };
  window.addEventListener('scroll',refreshMenus,{passive:true});
  window.addEventListener('resize',refreshMenus,{passive:true});
  window.visualViewport?.addEventListener('scroll',refreshMenus,{passive:true});
  window.visualViewport?.addEventListener('resize',refreshMenus,{passive:true});
  function syncMenus() {
    for (const menu of menus.values()) menu.sync();
  }

  function rangeFill(input) {
    const progress = (+input.value - +input.min) / (+input.max - +input.min || 1);
    const rail=input.parentElement;
    rail.style.setProperty('--fill', progress * 100 + '%');
    for (const mark of all('.scale-marks i',rail)) {
      const offset=Number.parseFloat(mark.style.left)/100;
      mark.classList.toggle('past',offset<progress);
      mark.classList.toggle('chosen',Math.abs(offset-progress)<.004);
    }
  }
  function scaleMarks(parent, stops, min, max) {
    parent.replaceChildren(...stops.map(n => {
      const mark = htmlNode('i');
      mark.style.left = ((n-min)/(max-min || 1)*100) + '%';
      return mark;
    }));
  }

  const routeInput = byId('route-range');
  const routeControls = all('[data-route-day]');
  const tripFrames = all('[data-trip-frame]');
  scaleMarks(one('.route-scale .scale-marks'),[0,1,2,3,4,5,6,7,8],0,8);
  function showRoute(day, animate = true) {
    routeInput.value = day;
    routeInput.setAttribute('aria-valuetext',day ? '第 ' + day + ' 天' : '全程');
    rangeFill(routeInput);
    toggleChoices(routeControls,'routeDay',String(day));
    const chosen = tripFrames[day];
    if (animate) revealArt(one('img[data-art]',chosen));
    const fresh = !chosen.classList.contains('is-current');
    for (const frame of tripFrames) frame.classList.toggle('is-current',frame === chosen);
    if (fresh && animate) gently(chosen,[{opacity:.48,transform:'translateY(6px)'},{opacity:1,transform:'none'}]);
    const map = one('.trip-chart');
    map.dataset.routeView = day ? 'day' : 'overview';
    byId('route-map-mode').textContent = day ? '第 ' + day + ' 天' : '新疆段全程';
    byId('route-legend-text').textContent = day === 3 ? '环湖参考路段' : day ? '当日自驾参考' : '新疆段自驾线路';
    sceneAt('#route',chosen.dataset.routeScene);
    regionalMap.set(day-1,true);
  }
  routeInput.addEventListener('input', () => showRoute(Number(routeInput.value)));
  routeControls.forEach(btn => btn.addEventListener('click', () => showRoute(Number(btn.dataset.routeDay))));
  showRoute(0,false);

  for (const scrub of all('[data-scrubber]')) {
    const day = byId('day-' + scrub.dataset.scrubber);
    const input = one('input[type=range]',scrub);
    const stops = all('.timeline details',day);
    const result = one('[data-slider-output]',scrub);
    const times = stops.map((stop,i) => {
      const result = /^(\d\d):(\d\d)[–-]/.exec(one('.time',stop).textContent);
      return {value:result ? +result[1]*60 + +result[2] : null, index:i, stop};
    });
    const timed = times.slice(0,-1).every(item => item.value !== null);
    if (timed && times[times.length-1].value === null) {
      times[times.length-1].value = times[times.length-2].value + 150;
    }
    const keys = times.map(item => timed ? item.value : item.index);
    input.min = keys[0]; input.max = keys[keys.length-1]; input.value = keys[0];
    input.step = timed ? 5 : 1;
    scaleMarks(one('[data-slider-marks]',scrub),keys,+input.min,+input.max);
    let chosen = 0;
    function update(force = false) {
      rangeFill(input);
      const read = keys.reduce((best,n,i) => Math.abs(n-input.value) < Math.abs(keys[best]-input.value) ? i : best,0);
      if (read === chosen && !force) return;
      chosen = read;
      const stop = stops[chosen];
      const time = one('.time',stop).textContent;
      const title = one('.stop-title',stop).firstChild.textContent;
      result.replaceChildren(htmlNode('span',time),document.createTextNode(' ' + title));
      input.setAttribute('aria-valuetext',time + ' ' + title);
      stops.forEach((s,i) => s.classList.toggle('from-scale',i === chosen));
    }
    input.addEventListener('input', () => update());
    input.addEventListener('change', () => {input.value = keys[chosen];rangeFill(input);});
    input.addEventListener('keydown', event => {
      const directions = {ArrowLeft:-1,ArrowDown:-1,ArrowUp:1,ArrowRight:1,Home:-99,End:99};
      if (!(event.key in directions)) return;
      event.preventDefault();
      const next = Math.min(keys.length-1,Math.max(0,chosen+directions[event.key]));
      input.value = keys[next];
      update();
    });
    const openStop = one('[data-slider-open]',scrub);
    openStop.addEventListener('click',()=>navigateGuide('#'+stops[chosen].id,{opener:openStop,keepVisible:true}));
    const expand = one('[data-open-day]',day);
    function readExpanded() {
      const open = stops.every(stop => stop.open);
      expand.setAttribute('aria-expanded', String(open));
      expand.textContent = open ? '收起全部' : '展开全部';
    }
    expand.addEventListener('click', () => {
      const open = !stops.every(stop => stop.open);
      holdGuideView(expand,()=>stops.forEach(stop=>settleDrawer(stop,open)));
      readExpanded();
    });
    for (const stop of stops) {
      stop.addEventListener('toggle',() => {
        readExpanded();
        if (stop.open && !matchMedia('print').matches) {
          gently(one('.stop-body',stop),[{opacity:.25,transform:'translateY(-4px)'},{opacity:1,transform:'none'}]);
        }
      });
    }
    update(true);
  }

  const stayButtons = all('[data-stay]');
  const stayCards = all('[data-stay-card]');
  let currentStay=0;
  function showStay(index,animate=true) {
    const active=stayCards[index];
    const changed=index!==currentStay;
    currentStay=index;
    toggleChoices(stayButtons,'stay',String(index));
    for (const card of stayCards) card.classList.toggle('is-current',card===active);
    sceneAt('#stay',active.dataset.stayScene);
    if (animate && changed) gently(active,[{opacity:.45,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
  }
  for (const button of stayButtons) button.addEventListener('click',()=>{
    showStay(Number(button.dataset.stay));
    rememberReading();
  });
  showStay(0,false);

  const returnTabs = all('[data-return-tab]');
  const returnStops = all('.return-stop');
  function showReturnStop(index,animate=true) {
    const stop = returnStops[index];
    if (!stop) return;
    const changed = stop.hidden;
    toggleChoices(returnTabs,'returnTab',String(index));
    for (const panel of returnStops) panel.hidden = panel !== stop;
    if (animate) revealArt(one('img',stop));
    sceneAt('#return',stop.dataset.returnScene);
    if (animate && changed) gently(stop,[{opacity:.5,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
  }
  for (const [index,tab] of returnTabs.entries()) {
    tab.addEventListener('click',()=>showReturnStop(index));
    tab.addEventListener('keydown',event=>{
      const next = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:returnTabs.length-1}[event.key];
      if (next===undefined) return;
      event.preventDefault();
      const target = Math.max(0,Math.min(returnTabs.length-1,next));
      showReturnStop(target);
      returnTabs[target].focus({preventScroll:true});
    });
  }

  function placeGallery(place) {
    const slides = (place.gallery || []).filter(([image]) => imageSource(image));
    if (!slides.length && imageSource(place.image)) slides.push([place.image,place.artCaption || place.title]);
    if (!slides.length) return null;
    const gallery = htmlNode('figure','','place-gallery');
    const viewport = htmlNode('div','','gallery-viewport');
    const expand=htmlNode('button','↗','lightbox-button');
    expand.type='button';
    const caption = htmlNode('figcaption');
    const nav = htmlNode('div','','gallery-nav');
    const pagination = htmlNode('div','','gallery-ticks');
    let current = 0;
    const canStep = delta => current+delta>=0 && current+delta<slides.length;
    function step(delta) { if (canStep(delta)) show(current+delta); }
    const previous = htmlNode('button','‹','gallery-step');
    const next = htmlNode('button','›','gallery-step');
    previous.type = next.type = 'button';
    previous.setAttribute('aria-label','上一幅插画');
    next.setAttribute('aria-label','下一幅插画');
    previous.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    const dots = slides.map((slide,i) => {
      const btn = htmlNode('button', '', 'gallery-tick');
      btn.append(artNode(slide[0],'',true,'thumb'));
      btn.type = 'button';
      btn.setAttribute('aria-label','看' + slide[1]);
      btn.addEventListener('click', () => show(i));
      pagination.append(btn);
      return btn;
    });
    function show(index, animate = true) {
      const direction = Math.sign(index-current);
      current = index;
      const [image,title] = slides[index];
      const img = artNode(image,title + ' · 示意插画');
      expand.dataset.image=image;
      expand.dataset.caption=title;
      expand.setAttribute('aria-label','查看高清插画 · '+title);
      viewport.replaceChildren(img,expand);
      sceneAt('#place-dialog',image);
      caption.textContent = title + ' · 旅行插画' + (slides.length > 1 ? ' · ' + (index+1) + '/' + slides.length : '');
      previous.disabled = index === 0;
      next.disabled = index === slides.length-1;
      const active=document.activeElement;
      const first=Math.max(0,Math.min(index,slides.length-2));
      dots.forEach((dot,i)=>{
        dot.hidden=i<first||i>first+1;
        dot.setAttribute('aria-pressed',String(i===index));
      });
      if (dots.includes(active) && active.hidden) dots[index].focus({preventScroll:true});
      if (animate && direction) gently(img,[
        {opacity:.58,transform:`translateX(${direction*19}px)`},{opacity:1,transform:'none'},
      ]);
    }
    show(0,false);
    nav.append(previous,pagination,next);
    gallery.append(viewport);
    if (slides.length > 1) {
      gallery.append(nav);
      gallery.addEventListener('keydown',event => {
        if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        step(event.key === 'ArrowLeft' ? -1 : 1);
      });
      bindPhotoSwipe(viewport,()=>one('img',viewport),canStep,step);
    }
    gallery.append(caption);
    return gallery;
  }
