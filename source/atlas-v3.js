  const pointSection=byId('trip-points');
  const pointButtons=all('[data-point-region]',pointSection);
  const pointKinds=all('.point-kinds input',pointSection);
  const pointMarkers=byId('point-markers');
  const pointList=byId('point-list');
  const pointSelected=byId('point-selected');
  const pointLandmarks=byId('point-landmarks');
  const pointPager=byId('point-pager');
  const pointSteps=all('[data-point-step]',pointPager);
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
  let pointPage=0;

  function within(p,box) {return p[0]>=box[0] && p[0]<=box[2] && p[1]>=box[1] && p[1]<=box[3];}
  function pointListEntries() {
    const allowed=pointKinds.filter(control=>control.checked).map(control=>control.value);
    return guide.places.map((place,index)=>({place,index})).filter(({place})=>place.coordinate
      && allowed.includes(place.category) && (
        pointRegion==='ili' || within(pointCoords(place.coordinate,guide.maps[pointRegion]),[0,0,1,1])
      ));
  }
  const geoScale = makeMap('point-map','ili',{drawPlaces:drawPointPlaces});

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
          if (target.entries.length===1) selectPlacePoint(target.entries[0].index,false,true);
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

  function pointChoice(index, label, className) {
    const button=htmlNode('button',label,className);
    button.type='button';
    button.dataset.mapList=index;
    button.addEventListener('click',()=>selectPlacePoint(index,true,true));
    return button;
  }
  function presentPoint(key, caption, ...body) {
    const visual = htmlNode('figure','','point-visual');
    if (imageSource(key)) {
      const expand = htmlNode('button','⤢','lightbox-button');
      expand.type = 'button';
      expand.dataset.image = key;
      expand.dataset.caption = caption;
      expand.setAttribute('aria-label','查看插画 · '+caption);
      visual.append(artNode(key,caption),expand,htmlNode('figcaption',caption+' · 插画','point-image-caption'));
    }
    pointSelected.replaceChildren(visual,...body);
    sceneAt(pointSection,key);
    gently(visual,[{opacity:.58},{opacity:1}]);
  }
  function showPointOverview(list) {
    const [area,key,name,note,featured]=pointViews[pointRegion];
    const meta=htmlNode('p',area+' · 片区总览','point-meta');
    const heading=htmlNode('h3',name);
    const counts=htmlNode('ul','','point-counts');
    for (const input of pointKinds) {
      const count=list.filter(({place})=>place.category===input.value).length;
      if (count) counts.append(htmlNode('li',input.value+' '+count+' 处'));
    }
    const actions=htmlNode('div','','point-actions');
    if (list.length) {
      const choice=list.find(({place})=>place.title===featured) || list[0];
      actions.append(pointChoice(choice.index,'看看'+choice.place.title,'small-action'));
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
    presentPoint(key,area,meta,heading,htmlNode('p',list.length ? note : '当前筛选没有地点。重新显示各类地点即可继续查看。','point-note'),counts,actions);
  }
  function showPointGroup(entries) {
    const {place}=entries[0];
    const heading=htmlNode('h3','这一处附近');
    const labels=htmlNode('div','','point-group');
    labels.append(...entries.map(({index,place})=>pointChoice(index,place.title,'small-action')));
    poiSelected=null;
    presentPoint(place.image,place.artCaption,htmlNode('p',entries.length+' 处 · 可继续放大','point-meta'),heading,labels);
    updatePointRows(null);
    revealPointPreview();
  }
  function directoryPointType(category) {
    return pointKinds.some(v=>v.value===category);
  }
  function revealPointPreview() {
    if (matchMedia('(max-width: 700px)').matches) pointSelected.scrollIntoView({
      block:'nearest',behavior:root.classList.contains('quiet-motion')?'instant':'smooth',
    });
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
  function selectPlacePoint(index,center=false,reveal=false) {
    const place=guide.places[index];
    if (!place?.coordinate) return;
    poiSelected=index;
    const meta=htmlNode('p',place.area+' · '+place.category+(place.coordinate.precision==='area'?' · 片区点':''),'point-meta');
    const name=htmlNode('h3',place.title);
    const details=htmlNode('dl','','point-details');
    if (place.duration) details.append(htmlNode('dt','建议停留'),htmlNode('dd',place.duration));
    else details.append(htmlNode('dt','位置'),htmlNode('dd',place.address));
    const summary=place.feature || shortCopy(place.detail,48)[0];
    const links=htmlNode('div','','point-actions');
    const button=htmlNode('button','打开地点档案','small-action');
    button.type='button';button.dataset.place=String(index);
    const source=externalLink(place.coordinate.source,'位置来源');
    links.append(button,source);
    presentPoint(place.image,place.artCaption,meta,name,htmlNode('p',summary,'point-note'),details,links);
    updatePointRows(index);
    if (center) {
      const coords=pointCoords(place.coordinate,guide.maps[pointRegion]);
      if (within(coords,[0,0,1,1])) geoScale.focus(coords,Math.max(geoScale.zoomLevel(),pointRegion==='ili'?2.1:1.55));
    }
    if (reveal) revealPointPreview();
  }
  function showPointResults() {
    const list=pointListEntries();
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
    pointList.replaceChildren(...list.map(({place,index})=>{
      const row=htmlNode('li');
      const button=pointChoice(index,'','point-list-button');
      const thumb=htmlNode('span','','point-list-thumb');
      if (imageSource(place.image)) {
        const image=artNode(place.image,'');
        image.loading='lazy';
        thumb.append(image);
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
    geoScale.invalidate();
  }
  function choosePointRegion(region) {
    if (!guide.maps[region]) return;
    pointRegion=region;
    poiSelected=null;
    for (const btn of pointButtons) btn.setAttribute('aria-pressed',String(btn.dataset.pointRegion===region));
    byId('point-region-title').textContent=pointViews[region][0];
    geoScale.switchFrame(region);
    showPointResults();
  }
  pointButtons.forEach(btn=>btn.addEventListener('click',()=>choosePointRegion(btn.dataset.pointRegion)));
  pointKinds.forEach(input=>input.addEventListener('change',showPointResults));
  for (const button of pointSteps) button.addEventListener('click',()=>{
    if (button.getAttribute('aria-disabled')!=='true') showPointPage(pointPage+Number(button.dataset.pointStep));
  });
  showPointResults();

  function locateAtlasPlace(index,scroll=true) {
    const place=guide.places[index];
    if (!place?.coordinate || !directoryPointType(place.category)) return;
    const target={'赛里木湖':'lake',霍城:'huocheng',伊宁:'yining',特克斯:'tekes'}[place.area] || 'ili';
    const inside=(key)=>guide.maps[key] && within(pointCoords(place.coordinate,guide.maps[key]),[0,0,1,1]);
    const region=inside(target) ? target : inside('lake') ? 'lake' : 'ili';
    const option=pointKinds.find(input=>input.value===place.category);
    option.checked=true;
    if (pointRegion!==region && guide.maps[region]) choosePointRegion(region);
    else showPointResults();
    selectPlacePoint(index,true);
    if (scroll) {
      if (location.hash !== '#trip-points') history.pushState(null,'','#trip-points');
      goToHash('#trip-points',true);
      byId('point-title').tabIndex=-1;
      byId('point-title').focus({preventScroll:true});
    }
  }
