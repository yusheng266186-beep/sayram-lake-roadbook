(() => {
  'use strict';

  const guide = JSON.parse(document.getElementById('guide-data').textContent);
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const one = (selector, parent = document) => parent.querySelector(selector);
  const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  root.classList.add('js');
  const pictures = new Map();
  const artStyle = getComputedStyle(root);
  const coverPortrait = matchMedia('(max-width: 700px) and (orientation: portrait)');
  const smallPhoto = matchMedia('(max-width: 810px)');
  function imageSource(key, size='') {
    const variable=size ? key+'-'+size : key;
    if (!pictures.has(variable)) {
      const asset = artStyle.getPropertyValue('--asset-' + variable).trim();
      const url=/^url\("(?:data:image\/webp;base64,|\.\/assets\/)[^"]+"\)$/.test(asset) ? asset.slice(5,-2) : null;
      pictures.set(variable,url);
    }
    return pictures.get(variable) || (size ? imageSource(key) : null);
  }
  const artObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) revealArt(entry.target);
  },{rootMargin:'200px 0px'}) : null;

  function revealArt(img) {
    const hero=img.classList.contains('hero-img');
    const key = hero && coverPortrait.matches ? 'cover-phone' : img.dataset.art;
    if (!key) return;
    const size=img.dataset.artSize || (!hero && smallPhoto.matches ? 'view' : '');
    const asset = imageSource(key,size);
    if (!asset || img.getAttribute('src')===asset) return;
    img.dataset.loadedArt = key;
    img.src = asset;
    artObserver?.unobserve(img);
  }

  function queueArt(img) {
    if (img.classList.contains('hero-img') && (!location.hash || location.hash==='#top')) {
      img.loading='eager';
      img.fetchPriority='high';
      revealArt(img);
    } else if (artObserver && img.loading==='lazy') artObserver.observe(img);
    else revealArt(img);
  }
  for (const img of all('img[data-art]')) queueArt(img);
  coverPortrait.addEventListener('change', () => {
    const hero = one('.hero-img[data-art]');
    if (hero?.dataset.loadedArt) revealArt(hero);
  });
  const daily = all('.day');
  const tabs = all('[data-day]');
  const navLinks = all('.navigation a');
  const sharePlaces=new Map(guide.places.map((place,index)=>[place.shareId,index]));
  const lastDayKey = 'sayram-guide:last-day:v1';
  let lastDay=0;
  try {
    const savedDay=Number(localStorage.getItem(lastDayKey));
    if (Number.isInteger(savedDay) && savedDay>=1 && savedDay<=daily.length) lastDay=savedDay;
  } catch {}
  const resumeItinerary=byId('resume-itinerary');
  function updateResumeLink() {
    if (!lastDay) return;
    resumeItinerary.href='#day-'+lastDay;
    resumeItinerary.textContent='继续第 '+lastDay+' 天';
  }
  updateResumeLink();

  function updateNav(id) {
    for (const link of navLinks) {
      if (link.hash === '#' + id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  let readDay = 0;
  function chooseDay(number, animate = false, remember = false) {
    if (remember && lastDay!==number) {
      lastDay=number;
      updateResumeLink();
      try { localStorage.setItem(lastDayKey,String(number)); } catch {}
    }
    if (number === readDay) return;
    readDay = number;
    for (const day of daily) day.classList.toggle('is-current', day.id === 'day-' + number);
    const current = byId('day-' + number);
    sceneAt('#itinerary',current.dataset.dayScene);
    if (animate) {
      revealArt(one('.day-photo img',current));
      gently(one('.day-lead', current),[
        {opacity:.5, transform:'translateY(9px)'}, {opacity:1, transform:'none'},
      ]);
    }
    for (const tab of tabs) {
      if (Number(tab.dataset.day) === number) tab.setAttribute('aria-current', 'date');
      else tab.removeAttribute('aria-current');
    }
  }

  const readingPositions = new Map();
  const readingTools = new Map();
  const dayStrip = one('.day-strip');
  let entrySequence = 0;
  let handledURL = location.href;
  let activeReadingEntry = history.state?.guideDialog ? null : history.state?.guideEntry;

  function rememberReadingTools() {
    if (!activeReadingEntry) return;
    readingTools.set(activeReadingEntry,{directory:directoryView(),map:pointView()});
  }

  function restoreReadingTools(entry) {
    const saved = readingTools.get(entry);
    if (!saved) return;
    restoreDirectoryView(saved.directory);
    restorePointView(saved.map);
  }

  function writeGuideEntry(method, state, url = location.href) {
    if (method==='pushState') rememberReadingTools();
    history[method]({...state,guideEntry:`${performance.timeOrigin}:${++entrySequence}`},'',url);
    // WebKit gives a new entry its own scroll restoration setting.
    history.scrollRestoration='manual';
    handledURL = location.href;
    activeReadingEntry = state.guideDialog ? null : history.state.guideEntry;
  }

  function captureGuidePosition(opener) {
    const anchor = opener?.closest('.point-quick') ? one('.point-stage') : opener;
    const offset = anchor?.isConnected && anchor.getClientRects().length ? anchor.getBoundingClientRect().top : null;
    return {top:scrollY,width:innerWidth,opener,anchor,offset};
  }

  function readingInset(target) {
    return masthead.offsetHeight + (target.closest('.day') ? dayStrip.offsetHeight : 0) + (target.id==='stops' ? 0 : 10);
  }

  function readingBottom() {
    return innerHeight - (phoneLayout.matches ? one('.navigation',masthead).offsetHeight : 0);
  }

  function restoreGuidePosition(position, focus = true) {
    const {opener,anchor,offset} = position;
    if (opener?.closest('dialog[open]')) {
      if (focus) opener.focus({preventScroll:true});
      return;
    }
    let top = position.top;
    if (anchor?.isConnected && Number.isFinite(offset) && anchor.getClientRects().length && !anchor.closest('.head,.day-strip,.skip,dialog')) {
      const rect = anchor.getBoundingClientRect();
      const desired = position.width===innerWidth ? offset
        : Math.max(readingInset(anchor),Math.min(offset,readingBottom()-rect.height-10));
      top = scrollY + rect.top - desired;
    }
    if (Math.abs(scrollY-top)>1) window.scrollTo({top,behavior:'instant'});
    if (focus) {
      const target = opener?.isConnected && opener.getClientRects().length ? opener : anchor;
      const box = target?.getBoundingClientRect();
      if (box?.height && box.bottom>0 && box.top<innerHeight) target.focus({preventScroll:true});
    }
  }

  function rememberReading(opener) {
    const key = history.state?.guideEntry;
    if (!key || location.href!==handledURL || history.state?.guideDialog || dialogs.some(dialog=>dialog.open)) return;
    const position = captureGuidePosition(opener || readingPositions.get(key)?.opener);
    readingPositions.set(key,{...position,day:readDay,stay:currentStay});
  }

  function restoreReading(position) {
    chooseDay(position.day);
    if (position.stay>=0) showStay(position.stay,false);
    restoreGuidePosition(position);
  }

  function alignGuide(target, smooth = false, keepVisible = false) {
    const from = scrollY;
    const offset = readingInset(target);
    const rect = target.getBoundingClientRect();
    if (keepVisible && rect.top>=offset-10 && rect.top<readingBottom()-75) return;
    const top = target===document.body ? 0 : Math.max(0,Math.round(from+rect.top-offset));
    if (Math.abs(top-from)<2) return;
    const nearby = Math.abs(top-from) < innerHeight * 1.25;
    window.scrollTo({top,behavior:smooth && nearby ? 'smooth' : 'instant'});
  }

  function focusDestination(target) {
    const heading = target.matches('details') ? one('summary',target)
      : byId(target.getAttribute('aria-labelledby')) || one('h2,h3,h4',target) || target;
    if (!heading.matches('summary')) {
      heading.classList.add('guide-focus-target');
      if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
    }
    heading.focus({preventScroll:true});
  }

  function goToHash(hash, {smooth=false, focus=false, keepVisible=false, destination=null} = {}) {
    const name = hash.slice(1);
    byId('toast').classList.remove('show');
    if (name.startsWith('place-')) {
      const index=sharePlaces.get(name.slice(6));
      const dialog=byId('place-dialog');
      const state=history.state;
      const previous=state?.guideDialog==='image-dialog' ? state.placeReturnHash : state?.returnHash;
      const background=typeof previous==='string' && !previous.startsWith('#place-') ? previous : '#directory';
      if (index===undefined) {
        writeGuideEntry('replaceState',{},'#directory');
        goToHash('#directory',{smooth,focus});
      } else if (!dialog.open || dialog.shareHash!==hash) {
        const position = readingPositions.get(state?.returnEntry);
        if (position) restoreReading(position);
        else goToHash(background || '#top');
        showPlace(index,position?.opener?.isConnected ? position.opener : byId('directory-title'),background);
      }
      return;
    }
    let target = byId(name || 'top');
    const day = /^day-([1-8])(?:-stop-\d+|-group-\d+|-schedule)?$/.exec(name);
    if (day) {
      chooseDay(Number(day[1]), smooth, true);
      updateNav('itinerary');
    } else {
      if (target?.hasAttribute('data-stay-card')) {
        showStay(Number(target.dataset.stayCard),smooth);
        target = byId('stay');
      }
      updateNav(target?.closest('[data-guide-nav]')?.dataset.guideNav || '');
    }
    for (let drawer=target?.closest('details');drawer;drawer=drawer.parentElement.closest('details')) openGuideDrawer(drawer);
    if (!target) return;
    if (focus && target!==document.body) focusDestination(destination || target);
    alignGuide(destination || target,smooth,keepVisible);
  }

  function navigateGuide(hash, {opener, prepare, destination, context, keepVisible = false, focus = !keepVisible, replace = false} = {}) {
    const sameContext = !context || Object.entries(context).every(([key,value])=>history.state?.[key]===value);
    if (replace) {
      writeGuideEntry('replaceState',context || {},hash);
    } else if (location.hash!==hash || !sameContext) {
      rememberReading(opener);
      writeGuideEntry('pushState',context || {},hash);
    }
    prepare?.();
    syncDirectoryBack();
    syncPointDirectoryLink();
    goToHash(hash,{smooth:true,focus,keepVisible,destination});
    rememberReading();
  }

  function linkFromClick(event, link) {
    return link && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
  }

  const dialogs = all('dialog');
  let dismissedDialog;
  const dialogAnimations = new WeakMap();
  const historyClosedDialogs = new WeakSet();
  const guideMenu = byId('guide-menu');
  const guideMenuTrigger = byId('open-guide-index');
  function dismissDialog(dialog) {
    if (!dialog.open || dialogAnimations.has(dialog)) return;
    const mobile = phoneLayout.matches;
    const animation = dialog.animate(
      [{opacity:1,transform:'none'},{opacity:0,transform:mobile?'translateY(20px)':'translateY(10px) scale(.99)'}],
      {duration:170,easing:'ease-in',fill:'forwards'},
    );
    dialogAnimations.set(dialog,animation);
    animation.finished.then(() => {
      if (dialog.open) dialog.close();
    }).catch(() => {});
  }
  for (const dialog of dialogs) {
    one('.dialog-close', dialog).addEventListener('click', () => dismissDialog(dialog));
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      dismissDialog(dialog);
    });
    function onBackdrop(event) {
      const box = dialog.getBoundingClientRect();
      return event.target===dialog && (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom);
    }
    let backdropPress = false;
    dialog.addEventListener('pointerdown',event=>{backdropPress=onBackdrop(event);});
    dialog.addEventListener('click',event=>{
      if (backdropPress && onBackdrop(event)) dismissDialog(dialog);
      backdropPress=false;
    });
    dialog.addEventListener('close', () => {
      dialogAnimations.get(dialog)?.cancel();
      dialogAnimations.delete(dialog);
      if (dialog.hasAttribute('data-local-dialog')) dialog.openedBy?.setAttribute('aria-expanded','false');
      if (historyClosedDialogs.delete(dialog)) return;
      if (history.state?.guideDialog === dialog.id) {
        dismissedDialog = dialog;
        history.back();
      } else {
        if (dialog.shareHash===location.hash) writeGuideEntry('replaceState',{},dialog.openedHash || '#directory');
        restoreDialogFocus(dialog);
      }
    });
  }

  function restoreDialogFocus(dialog) {
    const url = location.href;
    requestAnimationFrame(() => {
      if (location.href!==url || dialog.open) return;
      const locating = Number.isInteger(dialog.mapTarget);
      if (dialog.openedHash===location.hash && dialog.openedPosition) restoreGuidePosition(dialog.openedPosition,!locating);
      else if (dialog.openedBy?.isConnected && !locating) dialog.openedBy.focus({preventScroll:true});
      if (locating) {
        const index=dialog.mapTarget;
        dialog.mapTarget=null;
        locateAtlasPlace(index,dialog.openedBy);
      }
    });
  }

  function htmlNode(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function artNode(key, alt, lazy = false, size='') {
    const img = htmlNode('img');
    img.dataset.art = key;
    if (size) img.dataset.artSize=size;
    if (lazy) img.loading = 'lazy';
    img.alt = alt;
    img.decoding = 'async';
    queueArt(img);
    return img;
  }

  function shortCopy(text, ideal=54) {
    const parts = text?.match(/[^。！？；]+[。！？；]*/g) || [];
    const lines = [];
    for (const part of parts) {
      const last = lines.length-1;
      if (last>=0 && lines[last].length+part.length<=ideal) lines[last] += part;
      else lines.push(part);
    }
    return lines;
  }

  function readingDrawer(label, className, body) {
    const drawer=htmlNode('details','','reading-drawer '+className);
    const summary=htmlNode('summary');
    summary.append(htmlNode('span',label,'drawer-label'));
    drawer.append(summary,body);
    return drawer;
  }

  function readingAside(label, text) {
    const body=htmlNode('div','','drawer-body');
    body.append(...shortCopy(text).map(part=>htmlNode('p',part,'reading-paragraph')));
    return readingDrawer(label,'place-reading',body);
  }

  function externalLink(url, label) {
    const a = htmlNode('a', label);
    a.href = url;
    a.target = /^https:\/\/(?:www|ditu|uri)\.amap\.com\//i.test(url) ? '_self' : '_blank';
    if (a.target==='_blank') a.rel = 'noopener';
    return a;
  }

  let toastTimeout;
  function toast(message) {
    const feedback = byId('toast');
    feedback.textContent = message;
    feedback.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => feedback.classList.remove('show'), 2200);
  }

  async function copyText(text, dialog, button) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const field = htmlNode('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      Object.assign(field.style, {position:'fixed', opacity:'0'});
      dialog.append(field);
      field.select();
      try { return document.execCommand('copy'); }
      catch { return false; }
      finally {
        field.remove();
        if (dialog.open) button.focus({preventScroll:true});
      }
    }
  }

  async function copyAddress(address, button) {
    const dialog = byId('place-dialog');
    const status = one('.place-copy-status', dialog);
    if (!await copyText(address,dialog,button)) {
      const range = document.createRange();
      range.selectNodeContents(one('address', dialog));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = '已选中地址，可手动复制';
      return;
    }
    button.textContent = '地址已复制';
    status.textContent = '已复制地址';
  }

  const sharePlaceButton=byId('share-place');
  sharePlaceButton.addEventListener('click',async ()=>{
    const dialog=byId('place-dialog');
    const hash=dialog.shareHash;
    const url=new URL(hash,guide.website).href;
    const copied=await copyText(url,dialog,sharePlaceButton);
    if (!dialog.open || dialog.shareHash!==hash) return;
    const field=byId('place-share-url');
    byId('place-share-sheet').hidden=false;
    byId('place-share-status').textContent=copied ? '地点链接已复制' : '复制此链接，同行者可直达这个地点';
    field.hidden=copied;
    if (!copied) {
      field.textContent=url;
      field.focus({preventScroll:true});
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(field);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  });

  function showPlace(index, opener, background=null) {
    const place = guide.places[index];
    const dialog = byId('place-dialog');
    if (!place || typeof dialog.showModal !== 'function') return false;
    byId('place-share-sheet').hidden=true;
    byId('place-share-status').textContent='';
    byId('place-modal-title').textContent = place.title;
    const copy = htmlNode('div', '', 'dialog-copy');
    const arrival = htmlNode('section', '', 'place-arrival');
    arrival.setAttribute('aria-label','所在位置与导航');
    const actions = htmlNode('div', '', 'links place-drawer-actions');
    const button = htmlNode('button', '复制地址', 'outline');
    button.type = 'button';
    button.addEventListener('click', () => void copyAddress(place.address, button));
    const navigation = amapLink(place, '打开高德');
    navigation.classList.add('place-navigate');
    actions.append(navigation,button);
    const copyStatus = htmlNode('span','','sr place-copy-status');
    copyStatus.setAttribute('role','status');
    const address = htmlNode('address');
    address.append(amapLink(place,place.address));
    arrival.append(
      htmlNode('p',`${place.area} · ${place.category} · 第 ${place.days.join('、')} 天`,'fine place-drawer-meta'),
      address,actions,copyStatus,
    );
    const body = byId('place-modal-body');
    const summary = htmlNode('div','','place-story');
    const story=shortCopy(place.why || place.detail,45);
    if (place.why) summary.append(htmlNode('h3','为什么选这里'));
    summary.append(htmlNode('p',story[0]));
    if (place.duration || place.when) summary.append(htmlNode('p',[place.duration,place.when].filter(Boolean).join(' · '),'fine'));
    if (summary.childElementCount) copy.prepend(summary);
    if (place.feature) copy.append(readingAside('看什么',place.feature));
    if (place.notice) copy.append(readingAside('现场留意',place.notice));
    if (place.mapTip) copy.append(readingAside('入口与停车',place.mapTip));
    if (place.why || story.length>1) {
      const detail=story.slice(1).join('')+(place.why ? place.detail : '');
      copy.append(readingAside('停靠与行程说明',detail));
    }
    if (directoryPointType(place.category) && placedIn(place,'ili')) {
      const mapButton=htmlNode('button','地图定位','small-action');
      mapButton.type='button';
      mapButton.addEventListener('click',()=> {dialog.mapTarget=index;dismissDialog(dialog);});
      actions.append(mapButton);
    }
    if (place.photoRefs?.length || place.artRefs?.length || place.source || place.imageSource) {
      const real=htmlNode('div','','drawer-body reference-links');
      for (const item of place.photoRefs || []) {
        const source=externalLink(item.url,item.caption);
        const credit=htmlNode('span',item.credit || '实景出处','fine');
        const row=htmlNode('div');
        row.append(source);
        if (item.source !== item.url) row.append(externalLink(item.source,'出处'));
        row.append(credit);
        real.append(row);
      }
      for (const [label,url] of place.artRefs || []) {
        const row=htmlNode('div');
        row.append(externalLink(url,label));
        real.append(row);
      }
      if (place.source) real.append(externalLink(place.source,'查看地点资料'));
      if (place.imageSource) real.append(externalLink(place.imageSource,'查看现场来源'));
      copy.append(readingDrawer(place.photoRefs?.length ? '查看实景与出处' : '地点和插画参照','photo-references',real));
    }
    const gallery = placeGallery(place);
    body.replaceChildren(arrival);
    if (gallery) body.append(gallery);
    body.append(copy);
    openDialog(dialog, opener, '#place-'+place.shareId, background);
    if (opener && byId('directory').contains(opener)) sceneAt('#directory',place.image);
    return true;
  }

  function showImage(key, caption, opener) {
    if (!imageSource(key)) return;
    const dialog = byId('image-dialog');
    if (typeof dialog.showModal !== 'function') return;
    byId('image-modal-title').textContent = caption;
    byId('image-modal-body').replaceChildren(artNode(key, caption, false, 'full'));
    openDialog(dialog, opener, null, null, {
      image:{key,caption},
      placeReturnHash:byId('place-dialog').openedHash,
    });
  }

  function openDialog(dialog, opener, shareHash=null, background=null, data={}) {
    const previous = history.state;
    const push = location.hash!==shareHash && previous?.guideDialog!==dialog.id;
    if (push) rememberReading(opener);
    dialog.openedBy = opener;
    dialog.openedHash = background ?? location.hash;
    dialog.openedEntry = push ? previous?.guideEntry : previous?.returnEntry;
    dialog.shareHash=shareHash;
    dialog.openedPosition = captureGuidePosition(opener);
    dialog.scrollTop = 0;
    if (!dialog.open) dialog.showModal();
    if (shareHash) byId('place-modal-title').focus({preventScroll:true});
    if (push) {
      writeGuideEntry('pushState',{
        guideDialog:dialog.id, returnHash:dialog.openedHash,
        returnEntry:previous?.returnEntry || previous?.guideEntry, ...data,
      },shareHash || location.href);
    }
  }

  function positionLocalPanels() {
    const panel = one('.guide-panel[open]');
    if (!panel) return;
    const viewport = window.visualViewport;
    const height = viewport?.height || innerHeight;
    const top = viewport?.offsetTop || 0;
    panel.style.setProperty('--panel-height',height+'px');
    panel.style.setProperty('--panel-center',(top+height/2)+'px');
    panel.style.setProperty('--panel-floor',Math.max(0,innerHeight-height-top)+'px');
  }

  function openLocalPanel(panel, opener, data={}) {
    opener?.setAttribute('aria-expanded','true');
    openDialog(panel,opener,null,null,{control:opener?.id,...data});
    positionLocalPanels();
    one('h2',panel).focus({preventScroll:true});
  }

  for (const name of ['resize','scroll']) window.visualViewport?.addEventListener(name,positionLocalPanels,{passive:true});
  window.addEventListener('resize',positionLocalPanels,{passive:true});
  guideMenuTrigger.addEventListener('click',event=>{
    if (!linkFromClick(event,guideMenuTrigger) || guideMenu.open) return;
    event.preventDefault();
    const groups=byId('guide-index-groups').cloneNode(true);
    groups.removeAttribute('id');
    for (const link of all('a',groups)) {
      if (link.hash===location.hash) link.setAttribute('aria-current','location');
    }
    byId('guide-menu-body').replaceChildren(groups);
    openLocalPanel(guideMenu,guideMenuTrigger);
  });

  document.addEventListener('click', event => {
    const target = event.target.closest('[data-place], [data-image], a[href^="#"]');
    if (event.defaultPrevented || !linkFromClick(event, target)) return;
    if (target.hasAttribute('data-place')) {
      if (showPlace(Number(target.dataset.place), target)) event.preventDefault();
      return;
    }
    if (target.hasAttribute('data-image')) {
      showImage(coverPortrait.matches && target.classList.contains('hero-credit') ? 'cover-phone' : target.dataset.image, target.dataset.caption, target);
      return;
    }
    if (target.dataset.poiTarget !== undefined) {
      event.preventDefault();
      locateAtlasPlace(Number(target.dataset.poiTarget),target);
      return;
    }
    if (!target.hash || !byId(target.hash.slice(1))) return;
    event.preventDefault();
    const returnTo = history.state?.guideReturn;
    if (returnTo && (target.dataset.returnFrom===returnTo || (target.hasAttribute('data-points-directory') && returnTo==='map'))) {
      history.back();
      return;
    }
    const options = {
      opener:target,
      destination:byId(target.dataset.guideTarget),
      keepVisible:target.hasAttribute('data-day') || target.classList.contains('header-lookup'),
    };
    if (target.classList.contains('header-lookup')) options.focus=event.detail===0;
    if (target.dataset.follow) options.context={guideReturn:target.dataset.follow};
    if (target.hasAttribute('data-directory-map')) {
      options.context=mapReturnContext(target,'返回地点图鉴');
      options.prepare=()=>setPointScope(directorySelection());
    } else if (target.hasAttribute('data-points-directory')) {
      options.context={guideReturn:'directory',guideBack:'#trip-points',guideBackLabel:'返回沿途地图'};
      options.prepare=sendPointScopeToDirectory;
    }
    if (target.dataset.filterDay) {
      const day=target.dataset.filterDay;
      options.context={guideReturn:'directory',guideBack:'#day-'+day,guideBackLabel:'回到第 '+day+' 天'};
      options.prepare=()=>resetPlaces(target.dataset.filterDay);
    }
    if (target.dataset.filterKind) {
      options.context={guideReturn:'directory',guideBack:'#table',guideBackLabel:'返回伊犁食单'};
      options.prepare=()=>resetPlaces('',null,target.dataset.filterKind,foodRegion());
    }
    if (target.hasAttribute('data-food-stay')) {
      const area=foodRegion();
      if (area!=='all') {
        navigateGuide('#stay-'+area,options);
        return;
      }
    }
    if (target.dataset.mapArea) {
      options.context=mapReturnContext(target);
      options.prepare=()=>setMapArea(target.dataset.mapArea);
    }
    if (target.hasAttribute('data-map-stay')) {
      options.context=mapReturnContext(target,'返回七晚落脚');
      options.prepare=()=>setMapArea(['yining','lake','tekes'][currentStay],'住宿');
    }
    if (guideMenu.open && guideMenu.contains(target)) {
      if (target.hash===location.hash) {
        dismissDialog(guideMenu);
        return;
      }
      historyClosedDialogs.add(guideMenu);
      guideMenu.close();
      options.replace=true;
    }
    navigateGuide(target.hash,options);
  });

  function readGuideLocation() {
    handledURL=location.href;
    if (activeReadingEntry && history.state?.guideEntry!==activeReadingEntry) rememberReadingTools();
    if (!history.state?.guideEntry) writeGuideEntry('replaceState',history.state || {});
    const state=history.state;
    activeReadingEntry=state.guideDialog ? null : state.guideEntry;
    if (dismissedDialog) {
      syncDirectoryBack();
      syncPointDirectoryLink();
      restoreDialogFocus(dismissedDialog);
      dismissedDialog = null;
      return;
    }
    let closed;
    for (const dialog of [...dialogs].reverse()) {
      if (!dialog.open || state.guideDialog===dialog.id || (dialog.shareHash && dialog.shareHash===location.hash)) continue;
      historyClosedDialogs.add(dialog);
      dialog.mapTarget=null;
      dialog.close();
      closed=dialog;
    }
    if (state.guideDialog==='amap-dialog' && state.amapPlace) {
      if (location.hash.startsWith('#place-')) goToHash(location.hash);
      const remembered=byId('amap-dialog').openedBy;
      const opener=remembered?.isConnected && remembered.dataset.amap===state.amapPlace ? remembered
        : one('#place-dialog[open] .place-navigate');
      showAmap(state.amapPlace,opener);
      return;
    }
    if (state.control) {
      if (!byId(state.guideDialog)?.open) byId(state.control)?.click();
      return;
    }
    if (state?.guideDialog==='image-dialog' && state.image) {
      if (location.hash.startsWith('#place-')) goToHash(location.hash);
      const {key,caption}=state.image;
      const placeOpener=one('#place-dialog[open] .gallery-viewport .lightbox-button');
      if (!byId('image-dialog').open) showImage(key,caption,placeOpener || document.activeElement);
      return;
    }
    if (closed?.id==='image-dialog' && byId('place-dialog').open) {
      restoreDialogFocus(closed);
      return;
    }
    if (closed && closed.openedHash===location.hash && (!closed.openedEntry || closed.openedEntry===state.guideEntry)) {
      syncDirectoryBack();
      syncPointDirectoryLink();
      restoreDialogFocus(closed);
      return;
    }
    if (!state.guideDialog && !location.hash.startsWith('#place-')) restoreReadingTools(state.guideEntry);
    syncDirectoryBack();
    syncPointDirectoryLink();
    const position=readingPositions.get(state.guideEntry);
    if (position && !location.hash.startsWith('#place-')) {
      restoreReading(position);
      updateReadingNav();
    } else {
      // Let the browser apply a newly opened URL fragment before placing its reading target.
      requestAnimationFrame(()=>{
        if (history.state?.guideEntry!==state.guideEntry) return;
        goToHash(location.hash || '#top');
        updateReadingNav();
        rememberReading();
      });
    }
  }

  window.addEventListener('popstate',readGuideLocation);
  window.addEventListener('hashchange',()=>{
    if (location.href!==handledURL) readGuideLocation();
  });

  const sectionTrail = all('[data-guide-nav]');
  const phoneLayout = matchMedia('(max-width: 700px), (max-width: 1000px) and (max-height: 500px) and (orientation: landscape) and (any-pointer: coarse)');
  const cover = one('.hero');
  const masthead = one('.head');
  function syncPhoneCover() {
    root.classList.toggle('phone-cover', phoneLayout.matches && cover.getBoundingClientRect().bottom > masthead.offsetHeight + 16);
  }
  function updateReadingNav() {
    syncPhoneCover();
    const limit = Math.min(innerHeight * .35, 235);
    const reached = sectionTrail.findLast(section=>section.getBoundingClientRect().top<=limit);
    updateNav(reached?.dataset.guideNav || '');
  }
  window.addEventListener('resize', syncPhoneCover, {passive:true});
  let navFrame = 0;
  window.addEventListener('scroll', () => {
    if (navFrame) return;
    navFrame = requestAnimationFrame(() => {
      updateReadingNav();
      rememberReading();
      navFrame = 0;
    });
  }, {passive:true});

  const mapButtons = all('[data-point]');
  const atlasCards = all('[data-atlas]');

  function selectPoint(index) {
    const changed = !atlasCards[index].classList.contains('is-current');
    mapButtons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.point) === index)));
    atlasCards.forEach((card,i) => card.classList.toggle('is-current',i === index));
    byId('lake-map-mode').textContent=one('h3',atlasCards[index]).textContent;
    shoreMap.set(index,true);
    sceneAt('#lake',one('img[data-art]',atlasCards[index]).dataset.art);
    if (changed) {
      revealArt(one('img[data-art]',atlasCards[index]));
      gently(atlasCards[index],[{opacity:.48,transform:'translateY(3px)'},{opacity:1,transform:'none'}]);
    }
  }

  mapButtons.forEach(button => button.addEventListener('click', () => selectPoint(Number(button.dataset.point))));

  const fmt = new Intl.NumberFormat('zh-CN');
  function range(low, high) {
    return '¥' + fmt.format(low) + '–' + fmt.format(high);
  }

  function updateBudget(people, animate = false) {
    const subtotals = {person:[0,0],group:[0,0]};
    for (const row of all('[data-budget-row]')) {
      const budget = guide.budgets[Number(row.dataset.budgetRow)];
      const multiplier = budget.unit === 'person' ? people : 1;
      const min = budget.min * multiplier;
      const max = budget.max * multiplier;
      const subtotal = subtotals[budget.unit];
      subtotal[0] += min;
      subtotal[1] += max;
      row.textContent = range(min,max);
    }
    for (const [unit,[min,max]] of Object.entries(subtotals)) {
      one('[data-budget-subtotal="'+unit+'"]').textContent = range(min,max);
      one('[data-budget-segment="'+unit+'"]').style.flexGrow = min + max;
    }
    const low = subtotals.person[0] + subtotals.group[0];
    const high = subtotals.person[1] + subtotals.group[1];
    byId('budget-total').textContent = range(low,high);
    byId('budget-person').textContent = range(Math.round(low / people),Math.round(high / people)) + ' / 人';
    byId('budget-rooms').textContent = guide.roomPlans[people];
    if (animate) gently(byId('budget-total'),[{opacity:.56,transform:'translateY(3px)'},{opacity:1,transform:'none'}],200);
  }

  all('input[name=people]').forEach(input => input.addEventListener('change', () => updateBudget(Number(input.value),true)));

  const checklist = all('[data-check]');
  const checkSteps = all('[data-check-step]').map(section => ({
    section, label:one('[data-step-count]',section), boxes:all('[data-check]',section),
  }));
  const storageKey = 'sayram-guide:checklist:v1';
  function savedChecks() {
    try { return JSON.parse(localStorage.getItem(storageKey)) || []; }
    catch { return []; }
  }

  function updateChecklist(save) {
    const active = checklist.filter(input => input.checked).map(input => input.dataset.check);
    byId('check-count').textContent = `${active.length} / ${checklist.length} 项已确认`;
    byId('prep-progress').value=active.length;
    for (const {section,label,boxes} of checkSteps) {
      const done=boxes.filter(input=>input.checked).length;
      label.textContent=done+' / ';
      section.dataset.complete=String(done===boxes.length);
    }
    if (save) {
      gently(byId('check-count'),[{opacity:.54},{opacity:1}],180);
      try { localStorage.setItem(storageKey, JSON.stringify(active)); }
      catch { toast('此浏览器未保存勾选'); }
    }
  }

  const saved = savedChecks();
  for (const input of checklist) {
    input.checked = Array.isArray(saved) && saved.includes(input.dataset.check);
    input.addEventListener('change', () => updateChecklist(true));
  }

  const depart = byId('depart-time');
  const arrive = byId('arrive-time');
  const returnAdvice = byId('time-note');
  function minute(value) {
    const [h,m] = value.split(':').map(Number);
    return h * 60 + m;
  }
  function timeLabel(total) {
    const day = Math.floor(total / 1440);
    const minutes = ((total % 1440) + 1440) % 1440;
    const label = [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2,'0')).join(':');
    return (day === -1 ? '前一天 ' : day === 1 ? '次日 ' : day > 1 ? '第三天 ' : '') + label;
  }
  function calculate(animate = false) {
    if (animate) gently(one('.time-results'),[{opacity:.64,transform:'translateY(3px)'},{opacity:1,transform:'none'}],200);
    if (!depart.value || !arrive.value) {
      byId('car-time').textContent = '—';
      byId('rail-time').textContent = '—';
      returnAdvice.dataset.connection = 'empty';
      returnAdvice.textContent = '请填入两个机票时刻。';
      return;
    }
    const takeoff = minute(depart.value);
    const plan = minute(arrive.value);
    const nextDay = plan < takeoff;
    const landing = plan + (nextDay ? 1440 : 0);
    byId('car-time').textContent = timeLabel(takeoff - 180);
    byId('rail-time').textContent = timeLabel(landing + 100);
    returnAdvice.dataset.connection = nextDay ? 'overnight' : plan > 1140 ? 'late' : 'normal';
    returnAdvice.textContent = nextDay
      ? '到港按次日计算。若要当天回自贡，请改选更早的航班。'
      : plan > 1140 ? '到港晚于 19:00。先核当日末班，接不上时提前约好接送。'
        : '用试算时间筛当天车次，再按实际到港和取行李时间决定。';
  }
  byId('return-form').addEventListener('submit', event => event.preventDefault());
  depart.addEventListener('input', () => calculate(true));
  arrive.addEventListener('input', () => calculate(true));

  let printClosed = [];
  window.addEventListener('beforeprint', () => {
    if (printClosed.length) return;
    printClosed = all('main details:not([open])');
    printClosed.forEach(item => { item.open = true; });
  });
  window.addEventListener('afterprint', () => {
    printClosed.forEach(item => { item.open = false; });
    printClosed = [];
  });
  byId('print-page').addEventListener('click', () => window.print());

  /* EDITION */

  initializeInteraction();
  syncPhoneCover();
  for (const drawer of all('[data-fold-on-load]')) drawer.open=false;
  for (const link of all('[data-offline-download]')) link.hidden=!location.protocol.startsWith('http');
  chooseDay(lastDay || 1);
  initializeCollections();
  sceneAt('.route-stops','daylake');
  sceneAt('#prep','lavender');
  showReturnStop(0,false);
  sceneAt('#sources','daylake');
  selectPoint(0);
  updateBudget(Number(one('.people input:checked').value));
  updateChecklist(false);
  calculate();
  if (history.state?.guideEntry) history.scrollRestoration='manual';
  else writeGuideEntry('replaceState',history.state || {});
  const pendingAmap = takeAmapHandoff();
  requestAnimationFrame(()=>{
    if (location.hash) readGuideLocation();
    else rememberReading();
    if (pendingAmap) requestAnimationFrame(()=>showAmap(pendingAmap,one('#place-dialog[open] .place-navigate')));
  });
})();
