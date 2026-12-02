  const pointSection=byId('trip-points');
  const pointButtons=all('[data-point-region]',pointSection);
  const pointKinds=all('.point-kinds input',pointSection);
  const pointMarkers=byId('point-markers');
  const pointList=byId('point-list');
  const pointSelected=byId('point-selected');
  const pointLandmarks=byId('point-landmarks');
  const pointPager=byId('point-pager');
  const pointSteps=all('[data-point-step]',pointPager);
  const pointQuick=byId('point-quick');
  const pointQuickAction=byId('point-quick-action');
  const pointQuickNav=byId('point-quick-nav');
  const pointStage=one('.point-stage',pointSection);
  const pointsPerPage=6;
  const poiPins=new Map();
  const landmarkInfo=guide.mapLabels.landmarks;
  const pointViews = {
    ili:['伊犁全程','daylake','从湖岸走到八卦城','先看各片区的距离，再选景点、住处或餐饮。','月亮湾'],
    lake:['赛里木湖','spring','东门落脚，留一天环湖','先认东门和住处，再决定当天要停的岸段。','月亮湾'],
    huocheng:['霍城花田与古城','lavender','四宫村花田与惠远古城','先看当天花况，再决定花田和古城各留多久。','解忧公主薰衣草农场'],
    yining:['伊宁城区','door','蓝院门与六星街','逛老城和六星街可分两段，别把餐饮和还车挤到同一小时。','六星街'],
    tekes:['特克斯与喀拉峻','grass','从离街走上草原','县城适合晚饭散步，草原留白天并提前确认区间车。','喀拉峻鲜花台'],
  };
  let pointRegion='ili';
  let poiSelected=null;
  let pointGroup=null;
  let pointPage=0;
  let pointScope=null;
  let quickSelection=null;
  const quickAreas = new Set();

  function within(p,box) {return p[0]>=box[0] && p[0]<=box[2] && p[1]>=box[1] && p[1]<=box[3];}
  function placedIn(place,region) {
    return !!place.coordinate && within(pointCoords(place.coordinate,guide.maps[region]),[0,0,1,1]);
  }
  function pointListEntries() {
    const allowed=pointKinds.filter(control=>control.checked).map(control=>control.value);
    return guide.places.map((place,index)=>({place,index})).filter(({place,index})=>
      (!pointScope || pointScope.indices.has(index)) && allowed.includes(place.category) && placedIn(place,pointRegion));
  }
  const geoScale = makeMap('point-map','ili',{drawPlaces:drawPointPlaces});

  function pointView() {
    const drawer = byId('point-list-drawer');
    return {
      region:pointRegion,scope:pointScope,kinds:pointKinds.map(input=>input.checked),
      selected:poiSelected,group:pointGroup,quick:quickSelection,page:pointPage,
      listOpen:drawer.open,listScroll:pointList.scrollTop,frame:geoScale.readView(),
    };
  }

  function restorePointView(saved) {
    const frameChanged = saved.region!==pointRegion;
    const resultsChanged = frameChanged || saved.scope!==pointScope || pointKinds.some((input,i)=>input.checked!==saved.kinds[i]);
    if (resultsChanged) {
      pointScope=saved.scope;
      pointKinds.forEach((input,i)=>{input.checked=saved.kinds[i];});
      if (frameChanged) choosePointRegion(saved.region);
      else showPointResults();
    }
    if (saved.group && saved.group!==pointGroup) showPointGroup(saved.group);
    else if (saved.selected!==poiSelected || (!saved.group && pointGroup)) {
      if (saved.selected===null) showPointOverview(pointListEntries());
      else selectPlacePoint(saved.selected);
    }
    if (saved.quick!==quickSelection) showPointQuick(saved.quick);
    const drawer=byId('point-list-drawer');
    if (drawer.open!==saved.listOpen) settleDrawer(drawer,saved.listOpen);
    if (saved.page!==pointPage) showPointPage(saved.page);
    pointList.scrollTop=saved.listScroll;
    geoScale.restoreView(saved.frame);
  }

  function updatePointQuick(animate=false) {
    const wasHidden=pointQuick.hidden;
    pointQuick.hidden=!(quickSelection && (quickAreas.size || !('IntersectionObserver' in window)) && phoneLayout.matches);
    if (!pointQuick.hidden && (wasHidden || animate)) {
      gently(pointQuick,[{opacity:.4,transform:'translateY(10px)'},{opacity:1,transform:'none'}],215);
    }
  }

  function showPointQuick(selection) {
    quickSelection=selection;
    if (selection) {
      const place=guide.places[selection.index];
      byId('point-quick-name').textContent=selection.name;
      pointQuickNav.hidden=!place;
      pointQuickAction.textContent=place ? '地点详情' : '查看附近';
      const meta=byId('point-quick-meta');
      meta.textContent=place ? place.address : selection.meta;
      meta.title=meta.textContent;
      if (place) {
        pointQuickAction.dataset.place=selection.index;
        pointQuickNav.href=placeNavigationURL(place);
        pointQuickNav.setAttribute('aria-label','导航到'+place.title);
      } else {
        delete pointQuickAction.dataset.place;
      }
    }
    updatePointQuick(true);
  }

  if ('IntersectionObserver' in window) {
    const dock=one('.navigation',masthead);
    let observer=null;
    let margin='';
    const watchStage=()=>{
      const above=masthead.offsetHeight;
      const below=phoneLayout.matches ? dock.offsetHeight : 0;
      const area=`-${above}px 0px -${below}px 0px`;
      if (margin===area) return;
      margin=area;
      observer?.disconnect();
      observer=new IntersectionObserver(entries=>{
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio>=.18) quickAreas.add(entry.target);
          else quickAreas.delete(entry.target);
        }
        updatePointQuick();
      },{rootMargin:margin,threshold:[0,.18]});
      observer.observe(pointStage);
      observer.observe(pointLandmarks);
    };
    watchStage();
    if ('ResizeObserver' in window) {
      const resize=new ResizeObserver(watchStage);
      resize.observe(masthead);
      resize.observe(dock);
    } else window.addEventListener('resize',watchStage,{passive:true});
  }
  phoneLayout.addEventListener('change',()=>updatePointQuick());
  pointQuickAction.addEventListener('click',()=>{
    if (!Number.isInteger(quickSelection?.index)) {
      alignGuide(pointSelected,true,true);
      focusDestination(pointSelected);
    }
  });
  byId('point-quick-close').addEventListener('click',()=>{
    showPointQuick(null);
    pointStage.focus({preventScroll:true});
  });

  function markerAria(entries) {
    if (entries.length>1) return entries.length+' 个相近地点，放大或查看清单';
    const item=entries[0].place;
    return item.title+' · '+item.category+(item.coordinate.precision==='area'?' · 片区':'');
  }
  function drawPointPlaces(map,locate,w,h,zoom) {
    const groups=[];
    const features=guide.mapLabels.featured[pointRegion];
    for (const entry of pointListEntries()) {
      const coord=pointCoords(entry.place.coordinate,map);
      if (!within(coord,[0,0,1,1])) continue;
      const [x,y]=locate(coord);
      if (x<10 || x>w-10 || y<10 || y>h-10) continue;
      const item={...entry,x,y,coord};
      const group=groups.find(g=>Math.hypot(g.x-x,g.y-y)<(zoom>2.4?22:29));
      if (group) group.entries.push(item);
      else groups.push({x,y,entries:[item]});
    }
    const next=new Set();
    const labels=[], obstacles=[];
    for (const group of groups) {
      const entries=group.entries;
      const ids=entries.map(e=>e.index).join('-');
      const selected=entries.find(e=>e.index===poiSelected);
      const featured=features.map(name=>entries.find(e=>e.place.title===name)).find(Boolean);
      const anchor=selected || featured || entries[0];
      const artwork=landmarkInfo[anchor.place.title];
      const cluster=entries.length>1;
      const glyph=!cluster && artwork ? artwork[1] : '';
      next.add(ids);
      let pin=poiPins.get(ids);
      if (!pin) {
        pin=htmlNode('button','','point-marker');
        pin.type='button';
        pin.dataset.kind=cluster ? '聚合' : anchor.place.category;
        const {badge,label}=mapPin(pin,'',glyph);
        pin.mapLabel=label;
        if (cluster) badge.textContent=entries.length;
        if (entries.every(e=>e.place.coordinate.precision==='area')) pin.classList.add('area-marker');
        pin.setAttribute('aria-label',markerAria(entries));
        pin.title=cluster ? markerAria(entries) : anchor.place.title;
        pin.addEventListener('click',()=> {
          const target=pin.geoGroup;
          if (target.entries.length===1) selectPlacePoint(target.entries[0].index);
          else if (pin.currentZoom<5.9) {
            geoScale.focus(target.coord,Math.min(6,pin.currentZoom*1.62));
            showPointGroup(target.entries);
          } else showPointGroup(target.entries);
        });
        poiPins.set(ids,pin);
        pointMarkers.append(pin);
      }
      pin.geoGroup={entries,coord:anchor.coord};
      pin.currentZoom=zoom;
      pin.style.left=anchor.x+'px';
      pin.style.top=anchor.y+'px';
      pin.classList.toggle('is-selected',Boolean(selected));
      const radius=cluster?12:glyph?10:7;
      obstacles.push({x:anchor.x-radius,y:anchor.y-radius,w:radius*2,h:radius*2});
      const canLabel=selected || featured || (!cluster && artwork && zoom>1.65);
      if (canLabel) {
        const name=artwork?.[0] || anchor.place.title;
        if (pin.mapLabel.textContent!==name) pin.mapLabel.textContent=name;
        labels.push({node:pin.mapLabel,x:anchor.x,y:anchor.y,rank:selected?40:18,gap:radius+4});
      } else {
        pin.mapLabel.dataset.placed='false';
      }
    }
    for (const [ids,pin] of poiPins) {
      if (!next.has(ids)) {
        pin.remove();
        poiPins.delete(ids);
      }
    }
    return {labels,obstacles};
  }

  function pointChoice(index, label, className, opensDetails=false) {
    const button=htmlNode('button',label,className);
    button.type='button';
    button.dataset.mapList=index;
    if (opensDetails) button.dataset.place=index;
    button.addEventListener('click',()=>{
      const anchor = pointSelected.contains(button) ? pointSelected : button;
      holdGuideView(anchor,()=>selectPlacePoint(index,true));
      if (!button.isConnected) focusDestination(pointSelected);
    });
    return button;
  }
  function presentPoint(view, key, caption, ...body) {
    const visual = htmlNode('figure','','point-visual');
    if (imageSource(key)) {
      const expand = htmlNode('button','↗','lightbox-button');
      expand.type = 'button';
      expand.dataset.image = key;
      expand.dataset.caption = caption;
      expand.setAttribute('aria-label','查看插画 · '+caption);
      visual.append(artNode(key,caption,true),expand,htmlNode('figcaption',caption+' · 插画','point-image-caption'));
    }
    pointSelected.dataset.pointView=view;
    pointSelected.replaceChildren(...body,visual);
    sceneAt(pointSection,key);
    gently(visual,[{opacity:.58},{opacity:1}]);
  }
  function showPointOverview(list) {
    poiSelected=null;
    pointGroup=null;
    const [area,key,name,note,featured]=pointViews[pointRegion];
    const meta=htmlNode('p',area+(pointScope ? ' · 图鉴筛选' : ' · 片区总览'),'point-meta');
    const counts=htmlNode('ul','','point-counts');
    for (const input of pointKinds) {
      const count=list.filter(({place})=>place.category===input.value).length;
      if (count) counts.append(htmlNode('li',input.value+' '+count+' 处'));
    }
    const actions=htmlNode('div','','point-actions');
    if (pointScope && list.length) {
      for (const {index,place} of list.slice(0,3)) {
        actions.append(pointChoice(index,place.title,'small-action'));
      }
      if (list.length>3) {
        const more=htmlNode('a','查看地点清单','small-action');
        more.href='#point-list-drawer';
        actions.append(more);
      }
    } else if (list.length) {
      const choice=list.find(({place})=>place.title===featured) || list[0];
      actions.append(pointChoice(choice.index,'看看'+choice.place.title,'small-action'));
    } else if (pointScope) {
      const back=htmlNode('a','返回图鉴筛选','small-action');
      back.href='#directory';
      back.dataset.pointsDirectory='';
      actions.append(back);
    } else {
      const reset=htmlNode('button','显示全部类别','small-action');
      reset.type='button';
      reset.addEventListener('click',()=>{
        for (const input of pointKinds) input.checked=true;
        showPointResults();
        pointKinds[0].focus({preventScroll:true});
      });
      actions.append(reset);
    }
    const title=pointScope ? (list.length ? '匹配地点' : '当前地图无匹配') : name;
    const body=[meta,htmlNode('h3',title)];
    if (!pointScope || !list.length) {
      const description=list.length ? note : pointScope
        ? '可以切换片区、类别，或返回图鉴。'
        : '当前筛选没有地点。重新显示各类地点即可继续查看。';
      body.push(htmlNode('p',description,'point-note'));
    }
    presentPoint(pointScope ? 'scope' : 'overview',key,area,...body,counts,actions);
    showPointQuick(null);
  }
  function showPointGroup(entries) {
    const {place}=entries[0];
    const heading=htmlNode('h3','这一处附近');
    const labels=htmlNode('div','','point-group');
    labels.append(...entries.map(({index,place})=>pointChoice(index,place.title,'small-action')));
    poiSelected=null;
    pointGroup=entries;
    presentPoint('group',place.image,place.artCaption,htmlNode('p',entries.length+' 处 · 可继续放大','point-meta'),heading,labels);
    updatePointRows(null);
    showPointQuick({name:'附近 '+entries.length+' 处地点',meta:'地图聚合点'});
    animatePointDetails();
  }
  function directoryPointType(category) {
    return pointKinds.some(v=>v.value===category);
  }
  function showPointPage(page) {
    const rows=Array.from(pointList.children);
    const pages=Math.ceil(rows.length/pointsPerPage);
    pointPage=Math.max(0,Math.min(pages-1,page));
    const start=pointPage*pointsPerPage;
    rows.forEach((row,index)=>{row.hidden=index<start||index>=start+pointsPerPage;});
    pointPager.hidden=pages<2;
    byId('point-page').textContent=rows.length ? `${start+1}–${Math.min(start+pointsPerPage,rows.length)} / ${rows.length}` : '';
    for (const button of pointSteps) {
      const target=pointPage+Number(button.dataset.pointStep);
      button.setAttribute('aria-disabled',String(target<0||target>=pages));
    }
  }
  function updatePointRows(index) {
    let selectedRow=-1;
    for (const [position,row] of all('[data-map-list]',pointList).entries()) {
      if (+row.dataset.mapList===index) {
        row.setAttribute('aria-current','true');
        selectedRow=position;
      }
      else row.removeAttribute('aria-current');
    }
    if (selectedRow>=0 && Math.floor(selectedRow/pointsPerPage)!==pointPage) {
      showPointPage(Math.floor(selectedRow/pointsPerPage));
    }
    for (const row of all('button',pointLandmarks)) {
      row.setAttribute('aria-pressed',String(+row.dataset.mapList===index));
    }
    geoScale.invalidate();
  }
  function selectPlacePoint(index,center=false) {
    const place=guide.places[index];
    if (!place?.coordinate) return;
    const changed=poiSelected!==index;
    poiSelected=index;
    pointGroup=null;
    const meta=htmlNode('p',place.area+' · '+place.category+(place.coordinate.precision==='area'?' · 片区点':''),'point-meta');
    const name=htmlNode('h3',place.title);
    const details=htmlNode('dl','','point-details');
    if (place.duration) details.append(htmlNode('dt','建议停留'),htmlNode('dd',place.duration));
    details.append(htmlNode('dt','位置'),htmlNode('dd',place.address));
    const summary=place.feature || shortCopy(place.detail,48)[0];
    const links=htmlNode('div','','point-actions');
    const button=htmlNode('button','打开地点档案','small-action');
    button.type='button';button.dataset.place=String(index);
    const source=externalLink(place.coordinate.source,'位置来源');
    links.append(externalLink(placeNavigationURL(place),'导航'),button,source);
    presentPoint('place',place.image,place.artCaption,meta,name,htmlNode('p',summary,'point-note'),details,links);
    if (center || quickSelection || changed) {
      showPointQuick({index,name:place.title});
    }
    if (changed) animatePointDetails();
    updatePointRows(index);
    if (center) {
      const coords=pointCoords(place.coordinate,guide.maps[pointRegion]);
      if (within(coords,[0,0,1,1])) geoScale.focus(coords,Math.max(geoScale.zoomLevel(),pointRegion==='ili'?2.1:1.55));
    }
  }
  function animatePointDetails() {
    gently(pointSelected,[{opacity:.72,transform:'translateY(6px)'},{opacity:1,transform:'none'}],230);
  }
  function syncPointDirectoryLink() {
    if (history.state?.guideDialog) return;
    const toDirectory=one('.section-head [data-points-directory]',pointSection);
    const state=history.state;
    const canReturn=state?.guideReturn==='map';
    toDirectory.href=canReturn ? state.guideBack : '#directory';
    toDirectory.textContent=canReturn ? state.guideBackLabel
      : pointScope ? '返回图鉴筛选' : pointRegion==='ili' && pointKinds.every(input=>input.checked) ? '查地点图鉴' : '查当前地图地点';
    const emptyBack=one('[data-points-directory]',pointSelected);
    if (emptyBack) {
      emptyBack.href=toDirectory.hash;
      emptyBack.textContent=toDirectory.textContent;
    }
  }
  function showPointResults() {
    const list=pointListEntries();
    syncPointDirectoryLink();
    byId('point-scope').hidden=!pointScope;
    if (pointScope) {
      const mapped=[...pointScope.indices].filter(index=>placedIn(guide.places[index],'ili')).length;
      const outside=pointScope.indices.size-mapped;
      byId('point-scope-label').textContent=pointScope.label;
      byId('point-scope-count').textContent='当前地图 '+list.length+' 处 · 图鉴 '+pointScope.indices.size+' 处'
        +(outside ? ' · '+outside+' 处在伊犁底图外' : '');
    }
    const byTitle=new Map(list.map(({place,index})=>[place.title,index]));
    const choices=guide.mapLabels.featured[pointRegion].filter(title=>byTitle.has(title));
    pointLandmarks.replaceChildren(...choices.map(title=>{
      const [name,symbol]=landmarkInfo[title];
      const button=pointChoice(byTitle.get(title),'','atlas-landmark-button');
      button.append(atlasGlyph(symbol),htmlNode('span',name));
      button.setAttribute('aria-pressed','false');
      return button;
    }));
    byId('map-landmarks').hidden=!choices.length;
    if (artObserver) all('img[data-art]',pointList).forEach(img=>artObserver.unobserve(img));
    pointList.replaceChildren(...list.map(({place,index})=>{
      const row=htmlNode('li');
      const button=pointChoice(index,'','point-list-button',true);
      const thumb=htmlNode('span','','point-list-thumb');
      if (imageSource(place.image)) {
        thumb.append(artNode(place.image,'',true,'thumb'));
      }
      button.append(thumb,htmlNode('span',place.title,'point-list-name'),
        htmlNode('span',place.category+(place.coordinate.precision==='area'?' · 片区':''),'point-kind-label'));
      row.append(button);
      return row;
    }));
    byId('point-count').textContent=list.length+' 处';
    showPointPage(0);
    if (!list.some(x=>x.index===poiSelected)) {
      poiSelected=null;
      showPointOverview(list);
    } else selectPlacePoint(poiSelected);
    syncPointDirectoryLink();
    geoScale.invalidate();
  }
  function choosePointRegion(region) {
    if (!guide.maps[region]) return;
    pointRegion=region;
    poiSelected=null;
    pointGroup=null;
    for (const btn of pointButtons) btn.setAttribute('aria-pressed',String(btn.dataset.pointRegion===region));
    byId('point-region-title').textContent=pointViews[region][0];
    geoScale.switchFrame(region);
    showPointResults();
  }
  function setPointScope(scope) {
    pointScope=scope;
    for (const input of pointKinds) input.checked=!scope?.kind || scope.kind===input.value;
    const placed=scope ? [...scope.indices].filter(index=>placedIn(guide.places[index],'ili')) : [];
    const frames=Object.keys(pointViews).filter(key=>key!=='ili');
    const region=placed.length ? frames.find(key=>placed.every(index=>placedIn(guide.places[index],key))) || 'ili' : 'ili';
    choosePointRegion(region);
    if (placed.length===1) selectPlacePoint(placed[0],true);
  }

  function setMapArea(region,kind) {
    pointScope=null;
    for (const input of pointKinds) input.checked=!kind || input.value===kind;
    choosePointRegion(region);
  }

  function mapReturnContext(opener,label) {
    const section=opener?.closest('[data-guide-nav]');
    const fallback={directory:'返回地点图鉴',table:'返回伊犁食单',stay:'返回七晚落脚',itinerary:'返回当天行程',lake:'返回环湖攻略',return:'返回返程安排'};
    const current=byId(location.hash.slice(1));
    return {
      guideReturn:'map',
      guideBack:section ? (section.contains(current) ? location.hash : '#'+section.id) : '#directory',
      guideBackLabel:label || fallback[section?.id] || '返回原处',
    };
  }
  function sendPointScopeToDirectory() {
    if (pointScope) return;
    if (pointRegion==='ili' && pointKinds.every(input=>input.checked)) {
      resetPlaces();
      return;
    }
    const types=pointKinds.filter(input=>input.checked).map(input=>input.value).join('、');
    resetPlaces('',{
      indices:new Set(pointListEntries().map(({index})=>index)),
      label:'地图 · '+pointViews[pointRegion][0]+(types ? ' · '+types : ''),
    });
  }
  byId('point-scope-clear').addEventListener('click',()=>{
    setPointScope(null);
    pointButtons[0].focus({preventScroll:true});
  });
  pointButtons.forEach(btn=>btn.addEventListener('click',()=>{
    if (btn.dataset.pointRegion!==pointRegion) holdGuideView(btn,()=>choosePointRegion(btn.dataset.pointRegion));
  }));
  pointKinds.forEach(input=>input.addEventListener('change',showPointResults));
  for (const button of pointSteps) button.addEventListener('click',()=>{
    if (button.getAttribute('aria-disabled')==='true') return;
    showPointPage(pointPage+Number(button.dataset.pointStep));
    pointList.scrollTop=0;
    gently(pointList,[{opacity:.63,transform:'translateY(3px)'},{opacity:1,transform:'none'}],190);
  });
  showPointResults();

  function locateAtlasPlace(index,opener) {
    const place=guide.places[index];
    if (!place || !directoryPointType(place.category) || !placedIn(place,'ili')) return;
    const target={'赛里木湖':'lake',霍城:'huocheng',伊宁:'yining',特克斯:'tekes'}[place.area] || 'ili';
    const inside=key=>placedIn(place,key);
    const region=inside(target) ? target : inside('lake') ? 'lake' : 'ili';
    const prepare=()=>{
        if (pointScope && !pointScope.indices.has(index)) {
          pointScope=null;
          for (const input of pointKinds) input.checked=true;
        }
        pointKinds.find(input=>input.value===place.category).checked=true;
        if (pointRegion!==region) choosePointRegion(region);
        else showPointResults();
        selectPlacePoint(index,true);
    };
    if (pointSection.contains(opener)) {
      prepare();
      alignGuide(one('.map-topline',pointSection),true,true);
    } else navigateGuide('#trip-points',{
      opener,destination:one('.map-topline',pointSection),context:mapReturnContext(opener),prepare,
    });
  }
