  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = byId('motion-toggle');
  let motionPreference = false;
  try { motionPreference = localStorage.getItem('sayram-guide:quiet-motion') === 'true'; }
  catch {}
  function applyMotion() {
    root.classList.toggle('quiet-motion', motionPreference || reducedMotion.matches);
    motionButton.setAttribute('aria-pressed', String(motionPreference));
  }
  function gently(element, frames) {
    if (element && !root.classList.contains('quiet-motion')) {
      element.animate(frames, {duration:240,easing:'cubic-bezier(.22,.61,.32,1)'});
    }
  }
  motionButton.addEventListener('click', () => {
    motionPreference = !motionPreference;
    try { localStorage.setItem('sayram-guide:quiet-motion', String(motionPreference)); }
    catch {}
    applyMotion();
  });
  reducedMotion.addEventListener('change', applyMotion);
  applyMotion();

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
        select.dispatchEvent(new Event('change',{bubbles:true}));
        close(true);
      });
      popup.append(item);
      return item;
    });
    function sync() {
      selectedText.textContent = select.selectedOptions[0].textContent;
      choices.forEach((item,i) => item.setAttribute('aria-selected',String(i === select.selectedIndex)));
    }
    function close(restore) {
      if (popup.hidden) return;
      popup.hidden = true;
      trigger.setAttribute('aria-expanded','false');
      if (restore) trigger.focus();
    }
    function open(index = select.selectedIndex) {
      for (const menu of menus.values()) menu.close(false);
      const box = trigger.getBoundingClientRect();
      const phoneBar = innerWidth <= 700 ? 63 : 0;
      const below = innerHeight - box.bottom - phoneBar - 10;
      const above = box.top - (innerWidth <= 700 ? 60 : 76) - 8;
      const up = below < Math.min(210,choices.length * 42) && above > below;
      popup.classList.toggle('opens-up',up);
      popup.style.setProperty('--available',Math.max(100,(up ? above : below))+'px');
      popup.hidden = false;
      trigger.setAttribute('aria-expanded','true');
      choices[index].focus({preventScroll:true});
      keepVisible(choices[index]);
    }
    function keepVisible(choice) {
      const item = choice.getBoundingClientRect();
      const panel = popup.getBoundingClientRect();
      if (item.top < panel.top) popup.scrollTop -= panel.top - item.top + 4;
      if (item.bottom > panel.bottom) popup.scrollTop += item.bottom - panel.bottom + 4;
    }
    trigger.addEventListener('click', () => popup.hidden ? open() : close(true));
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
          if (match) match.focus();
        }
      }
    });
    field.addEventListener('focusout', event => {
      if (event.relatedTarget && !field.contains(event.relatedTarget)) close(false);
    });
    label.addEventListener('click', event => { event.preventDefault(); trigger.focus(); });
    select.addEventListener('change',sync);
    select.classList.add('native-select-enhanced');
    menus.set(select,{close,sync,field});
    sync();
  }
  document.addEventListener('pointerdown', event => {
    for (const menu of menus.values()) if (!menu.field.contains(event.target)) menu.close(false);
  });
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
    one('img[data-art]',chosen).loading='eager';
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
    one('[data-slider-open]',scrub).addEventListener('click', () => {
      const stop = stops[chosen];
      if (location.hash !== '#' + stop.id) history.pushState(null,'','#' + stop.id);
      goToHash('#' + stop.id,true);
      one('summary',stop).focus({preventScroll:true});
    });
    const expand = one('[data-open-day]',day);
    function readExpanded() {
      const open = stops.every(stop => stop.open);
      expand.setAttribute('aria-expanded', String(open));
      expand.textContent = open ? '收起全部' : '展开全部';
    }
    expand.addEventListener('click', () => {
      const open = !stops.every(stop => stop.open);
      stops.forEach(stop => {stop.open = open;});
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
  stayButtons.forEach(btn => btn.addEventListener('click', () => {
    toggleChoices(stayButtons,'stay',btn.dataset.stay);
    for (const card of stayCards) card.classList.toggle('is-current',card.dataset.stayCard === btn.dataset.stay);
    gently(stayCards[Number(btn.dataset.stay)],[{opacity:.45,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
  }));

  const returnTabs = all('[data-return-tab]');
  const returnStops = all('.return-stop');
  function showReturnStop(index,animate=true) {
    const stop = returnStops[index];
    if (!stop) return;
    const changed = stop.hidden;
    toggleChoices(returnTabs,'returnTab',String(index));
    for (const panel of returnStops) panel.hidden = panel !== stop;
    one('img',stop).loading = 'eager';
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
      returnTabs[target].focus();
    });
  }
  byId('return-reset').addEventListener('click', () => {
    byId('return-form').reset();
    calculate();
  });

  function placeGallery(place) {
    const slides = (place.gallery || []).filter(([image]) => imageSource(image));
    if (!slides.length && imageSource(place.image)) slides.push([place.image,place.artCaption || place.title]);
    if (!slides.length) return null;
    const gallery = htmlNode('figure','','place-gallery');
    const viewport = htmlNode('div','','gallery-viewport');
    const caption = htmlNode('figcaption');
    const nav = htmlNode('div','','gallery-nav');
    const pagination = htmlNode('div','','gallery-ticks');
    let current = 0;
    function step(delta) { show(Math.min(slides.length-1,Math.max(0,current+delta))); }
    const previous = htmlNode('button','‹','gallery-step');
    const next = htmlNode('button','›','gallery-step');
    previous.type = next.type = 'button';
    previous.setAttribute('aria-label','上一幅插画');
    next.setAttribute('aria-label','下一幅插画');
    previous.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    const dots = slides.map((slide,i) => {
      const btn = htmlNode('button', '', 'gallery-tick');
      btn.append(artNode(slide[0],''));
      btn.type = 'button';
      btn.setAttribute('aria-label','看' + slide[1]);
      btn.addEventListener('click', () => show(i));
      pagination.append(btn);
      return btn;
    });
    function show(index, animate = true) {
      current = index;
      const [image,title] = slides[index];
      const img = artNode(image,title + ' · 示意插画');
      viewport.replaceChildren(img);
      sceneAt('#place-dialog',image);
      caption.textContent = title + ' · 旅行插画' + (slides.length > 1 ? ' · ' + (index+1) + '/' + slides.length : '');
      previous.disabled = index === 0;
      next.disabled = index === slides.length-1;
      dots.forEach((d,i) => d.setAttribute('aria-pressed',String(i === index)));
      if (animate) gently(img,[{opacity:.35},{opacity:1}]);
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
      let down;
      viewport.addEventListener('pointerdown',e => {if (e.pointerType === 'touch') down = [e.clientX,e.clientY];});
      viewport.addEventListener('pointercancel',() => {down = null;});
      viewport.addEventListener('pointerup', e => {
        if (!down) return;
        const dx = e.clientX - down[0], dy = e.clientY - down[1];
        if (Math.abs(dx) > 30 && Math.abs(dx) > 1.4*Math.abs(dy)) step(dx < 0 ? 1 : -1);
        down = null;
      });
    }
    gallery.append(caption);
    return gallery;
  }
