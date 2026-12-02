  const mapMercator = latitude => Math.asinh(Math.tan(latitude*Math.PI/180));

  function pointCoords({lon,lat}, map) {
    const [west,south,east,north] = map.bounds;
    return [(lon-west)/(east-west), (mapMercator(north)-mapMercator(lat))/(mapMercator(north)-mapMercator(south))];
  }

  const atlasInk = {
    paper:'#f3ebda',
    bands:['#eee5d0','#e7ddc7','#e0d6bf','#d8cfb8','#cfc7b1'],
    minor:'#8d75533c', major:'#8068465c',
    water:'#64878eaa', shore:'#3e636c8c',
    road:'#a18b675e', artery:'#9c7b54',
    route:'#a75439', routeCase:'#fbefd8',
  };
  const atlasIcons = {
    bridge:'M2 14H18 M5 14V6 M15 14V6 M2 13L5 7L10 13L15 7L18 13 M3 17H17',
    gate:'M3 17V7H17V17 M7 17V11H13V17 M2 7H18 M5 7L7 3H13L15 7',
    tower:'M2 8L10 3L18 8H2 M4 9V16 M8 9V16 M12 9V16 M16 9V16 M2 17H18',
    flower:'M10 17V9 M10 14C7 11 5 11 4 11 M10 16C13 13 15 13 16 13 M10 3V8 M7.5 5.5H12.5 M8.3 3.8L11.7 7.2 M11.7 3.8L8.3 7.2',
    grass:'M10 17V6 M10 16C9 12 7 10 4 8 M10 16C11 12 13 10 16 8 M6 17L3 13 M14 17L17 13',
    water:'M2 8Q5 4 8 8T14 8Q16 6 18 6 M2 13Q5 9 8 13T14 13Q16 11 18 11',
    mountain:'M1.5 16L7 6L10 11L13 4L18.5 16Z M11 8.5L13 9.5L14.7 7.8',
    airport:'M3 10H17 M10 3V16 M10 6L4 10 M10 6L16 10 M10 14L7 17 M10 14L13 17',
    streets:'M10 3L16 6L17 13L10 17L4 14L3 7Z M10 10L10 3 M10 10L16 6 M10 10L17 13 M10 10L10 17 M10 10L4 14 M10 10L3 7',
  };
  const glyphImages = new Map();
  const atlasPaintings = new Map();

  function atlasPainting(key, repaint) {
    const file=imageSource('atlas-'+key);
    if (!file) return null;
    if (!atlasPaintings.has(key)) {
      const image=new Image();
      const waiters=new Set();
      const record={image,waiters,ready:false,feathered:null};
      image.decoding='async';
      if (key==='lake' && location.hash==='#lake') image.fetchPriority='high';
      image.addEventListener('load',()=>{
        record.ready=true;
        for (const redraw of waiters) redraw();
        waiters.clear();
      },{once:true});
      image.addEventListener('error',()=>waiters.clear(),{once:true});
      image.src=file;
      atlasPaintings.set(key,record);
    }
    const record=atlasPaintings.get(key);
    if (!record.ready) record.waiters.add(repaint);
    return record;
  }

  function softenedAtlasDetail(record) {
    if (record.feathered) return record.feathered;
    const tile=document.createElement('canvas');
    const {image}=record;
    tile.width=Math.min(1440,image.naturalWidth);
    tile.height=Math.round(image.naturalHeight*tile.width/image.naturalWidth);
    const brush=tile.getContext('2d');
    brush.drawImage(image,0,0,tile.width,tile.height);
    brush.globalCompositeOperation='destination-in';
    for (const axis of ['x','y']) {
      const edge=brush.createLinearGradient(0,0,axis==='x'?tile.width:0,axis==='y'?tile.height:0);
      edge.addColorStop(0,'transparent');
      edge.addColorStop(.12,'#000');
      edge.addColorStop(.88,'#000');
      edge.addColorStop(1,'transparent');
      brush.fillStyle=edge;
      brush.fillRect(0,0,tile.width,tile.height);
    }
    record.feathered=tile;
    return tile;
  }

  function pictureBox(frame, child) {
    const [west,south,east,north]=child.bounds;
    const [x,y]=pointCoords({lon:west,lat:north},frame);
    const [right,bottom]=pointCoords({lon:east,lat:south},frame);
    return {x,y,w:right-x,h:bottom-y};
  }

  function atlasGlyph(symbol) {
    if (!glyphImages.has(symbol)) {
      const tile=document.createElement('canvas');
      tile.width=tile.height=72;
      const pen=tile.getContext('2d');
      pen.scale(3.6,3.6);
      pen.lineWidth=1.55;
      pen.lineCap='round';
      pen.lineJoin='round';
      pen.stroke(new Path2D(atlasIcons[symbol]));
      glyphImages.set(symbol,tile.toDataURL());
    }
    const mark=htmlNode('span','','map-glyph');
    mark.setAttribute('aria-hidden','true');
    mark.style.setProperty('--glyph','url('+glyphImages.get(symbol)+')');
    return mark;
  }

  function mapPin(node, name, symbol) {
    const badge=htmlNode('span','','map-pin-badge');
    badge.setAttribute('aria-hidden','true');
    if (symbol && atlasIcons[symbol]) badge.append(atlasGlyph(symbol));
    const label=htmlNode('span',name,'map-pin-name');
    node.replaceChildren(badge,label);
    if (symbol) node.dataset.glyph=symbol;
    return {badge,label};
  }

  function atlasLabels(labels, obstacles, width, height) {
    // Keep the north arrow, scale and each anchor clear before placing names.
    const occupied = [
      {x:width-50,y:5,w:45,h:67},
      {x:5,y:height-40,w:Math.min(width*.29+26,190),h:35},
      ...obstacles,
    ];
    const overlap=(a,b)=>a.x<b.x+b.w+3 && a.x+a.w+3>b.x && a.y<b.y+b.h+2 && a.y+a.h+2>b.y;
    const measured=labels.map(item=>({...item,w:item.node.offsetWidth,h:item.node.offsetHeight}));
    for (const item of measured.sort((a,b)=>b.rank-a.rank)) {
      const {node,x,y,w,h,gap=13,side='east',reference}=item;
      const positions={
        east:[x+gap,y-h/2], west:[x-gap-w,y-h/2],
        eastLow:[x+gap,y-h/2+6], eastHigh:[x+gap,y-h/2-6],
        westLow:[x-gap-w,y-h/2+6], westHigh:[x-gap-w,y-h/2-6],
        north:[x-w/2,y-gap-h], south:[x-w/2,y+gap],
        center:[x-w/2,y-h/2],
        northeast:[x+gap*.7,y-gap-h], northwest:[x-gap*.7-w,y-gap-h],
        southeast:[x+gap*.7,y+gap], southwest:[x-gap*.7-w,y+gap],
      };
      const order=new Set([side,'east','west','eastLow','westLow','eastHigh','westHigh',
        'north','south','northeast','northwest','southeast','southwest']);
      let placed=null;
      for (const direction of order) {
        const [left,top]=positions[direction];
        const box={x:left,y:top,w,h};
        if (left<7 || left+w>width-7 || top<7 || top+h>height-7 || occupied.some(other=>overlap(box,other))) continue;
        placed=box;
        break;
      }
      node.dataset.placed=String(Boolean(placed));
      if (!placed) continue;
      occupied.push(placed);
      node.style.left=(placed.x-(reference ? 0 : x))+'px';
      node.style.top=(placed.y-(reference ? 0 : y))+'px';
    }
  }

  function placeAtlasBadge(x,y,radius,width,height,badges,side) {
    const direction=side==='west' ? -1 : 1;
    const offsets=[[0,0]];
    for (const pad of [17,24,33]) {
      offsets.push([direction*pad,0],[-direction*pad,0],[0,-pad],[0,pad],
        [direction*pad,-pad],[-direction*pad,pad]);
    }
    for (const [dx,dy] of offsets) {
      const px=x+dx, py=y+dy;
      if (px<radius+2 || px>width-radius-2 || py<radius+2 || py>height-radius-2) continue;
      if (!badges.some(badge=>Math.hypot(badge.x-px,badge.y-py)<badge.radius+radius+3)) return [px,py];
    }
    return [x,y];
  }

  function mapVector(paths, close=false, encoded=false) {
    const vector=new Path2D();
    for (const points of paths) {
      if (encoded) {
        vector.moveTo(points[0]/10000,points[1]/10000);
        for (let i=2;i<points.length;i+=2) vector.lineTo(points[i]/10000,points[i+1]/10000);
      } else {
        vector.moveTo(...points[0]);
        for (let i=1;i<points.length;i++) vector.lineTo(...points[i]);
      }
      if (close) vector.closePath();
    }
    return vector;
  }

  const mapVectorCache = new Map();
  const mapVectorLoads = new Map();
  function frameVectors(key) {
    if (!mapVectorCache.has(key)) {
      const map=guide.maps[key];
      const contours=guide.contours[key] || {};
      const features=map.features || {};
      mapVectorCache.set(key,{
        bands:(contours.bands || []).map(rings=>mapVector(rings,true,true)),
        major:mapVector(contours.major || [],false,true), minor:mapVector(contours.minor || [],false,true),
        shore:mapVector(contours.shore || [],false,true),
        water:mapVector(features.water || []),
        lake:mapVector(map.outline.flat(),true),
        artery:mapVector(features.artery || []), road:mapVector(features.road || []),
        day:new Map(Object.entries(map.routes || {}).map(([name,points])=>[name,mapVector([points])])),
        full:mapVector(Object.values(map.routes || {})),
      });
    }
    return mapVectorCache.get(key);
  }

  function loadFrameVectors(key) {
    if (!mapVectorLoads.has(key)) {
      const pending=fetch(guide.mapFiles[key]).then(response=>{
        if (!response.ok) throw new Error('Map details unavailable');
        return response.json();
      }).then(detail=>{
        if (!detail.contours || !detail.features) throw new Error('Map details incomplete');
        guide.contours[key]=detail.contours;
        guide.maps[key].features=detail.features;
        mapVectorCache.delete(key);
        return frameVectors(key);
      }).catch(()=>{
        mapVectorLoads.delete(key);
        return null;
      });
      mapVectorLoads.set(key,pending);
    }
    return mapVectorLoads.get(key);
  }

  function makeMap(canvasId, initialFrame, options = {}) {
    const canvas=byId(canvasId);
    const stage=canvas.parentElement;
    const figure=stage.closest('.geo-figure');
    const layer=one('.geo-labels',stage);
    const ctx=canvas.getContext('2d');
    const controls=all('[data-map-zoom]',figure);
    const scale=one('.geo-scale',stage);
    const touchTools=htmlNode('div','','map-touch-tools');
    const touchHint=htmlNode('span','双指缩放，单指滑动页面','map-touch-hint');
    const touchPan=htmlNode('button','拖动地图','map-touch-pan');
    touchPan.type='button';
    touchPan.setAttribute('aria-pressed','false');
    touchTools.append(touchHint,touchPan);
    one('.geo-caption',figure).prepend(touchTools);
    function setTouchPan(active) {
      touchPan.setAttribute('aria-pressed',String(active));
      touchPan.textContent=active?'完成拖动':'拖动地图';
      touchHint.textContent=active?'单指可拖动图面':'双指缩放，单指滑动页面';
      stage.classList.toggle('touch-panning',active);
    }
    touchPan.addEventListener('click',()=>{
      const active=touchPan.getAttribute('aria-pressed')==='false';
      setTouchPan(active);
      if (active && view.zoom<=1) zoomBy('in');
    });
    const leaders=htmlNode('div','','map-leaders');
    leaders.setAttribute('aria-hidden','true');
    stage.insertBefore(leaders,layer);
    const markers=all('[data-geo]',stage).map(node=>{
      const name=node.textContent.trim();
      if (node.tagName==='BUTTON') node.setAttribute('aria-label',name);
      const {label}=mapPin(node,name,node.dataset.symbol);
      const leader=htmlNode('span','','map-leader');
      leader.hidden=true;
      leaders.append(leader);
      return {node,label,leader};
    });
    const references=htmlNode('div','','map-context');
    references.setAttribute('aria-hidden','true');
    stage.insertBefore(references,layer);

    let frameKey, map, vectors, features=[], landPaint, lakeDetail;
    let nested=[];
    let view={zoom:1,x:.5,y:.5};
    let width=0,height=0,spanX=0,spanY=0,aspect=1;
    let dayIndex=-1, shoreIndex=0;
    let frame=0, tween=0, pulse=null;
    let gesture=null;
    let nearView=!('IntersectionObserver' in window);
    const touches=new Map();

    function prepareFrame() {
      const key=frameKey;
      if (!landPaint) landPaint=atlasPainting(key,schedule);
      if (guide.mapFiles?.[key] && !guide.maps[key].features) {
        loadFrameVectors(key).then(detail=>{
          if (!detail || frameKey!==key) return;
          vectors=detail;
          schedule();
        });
      }
    }

    function configure(key) {
      setTouchPan(false);
      touches.clear();
      gesture=null;
      frameKey=key;
      map=guide.maps[key];
      vectors=frameVectors(key);
      landPaint=null;
      delete stage.dataset.atlasArt;
      nested=key==='ili' ? ['huocheng','yining','tekes','lake'].map(key=>({
        key, ...pictureBox(map,guide.maps[key]),
      })) : [];
      lakeDetail=nested.find(tile=>tile.key==='lake');
      const [west,south,east,north]=map.bounds;
      aspect=(east-west)*Math.PI/180/(mapMercator(north)-mapMercator(south));
      stage.style.setProperty('--map-ratio',aspect.toFixed(5));
      stage.dataset.frame=key;
      features=(guide.mapLabels.frames[key] || []).map(([name,lon,lat,kind])=>{
          const node=htmlNode('span',name,'map-context-name');
          node.dataset.context=kind;
          return {node,point:pointCoords({lon,lat},map),kind};
        });
      references.replaceChildren(...features.map(item=>item.node));
      view={zoom:1,x:.5,y:.5};
      spanX=spanY=0;
      syncControls();
      if (nearView) prepareFrame();
      schedule();
    }

    function toPixels([x,y]) {
      return [(x-view.x)*spanX*view.zoom+width/2,(y-view.y)*spanY*view.zoom+height/2];
    }

    function applyView(zoom,x,y) {
      view.zoom=zoom;
      const margin=.5/zoom;
      view.x=Math.min(1-margin,Math.max(margin,x));
      view.y=Math.min(1-margin,Math.max(margin,y));
      syncControls();
      schedule();
    }

    function maxZoom() {return options.drawPlaces ? 6 : 4;}

    function syncControls() {
      stage.classList.toggle('is-zoomed',view.zoom>1);
      stage.dataset.zoom=view.zoom.toFixed(2);
      for (const button of controls) {
        button.disabled=button.dataset.mapZoom==='in' ? view.zoom>=maxZoom()-.01 : view.zoom<=1.001;
      }
    }

    function schedule() {
      if (!frame) frame=requestAnimationFrame(draw);
    }

    function stroke(path,color,weight) {
      ctx.strokeStyle=color;
      ctx.lineWidth=weight/Math.sqrt(spanX*spanY)/view.zoom;
      ctx.stroke(path);
    }

    function drawRelief() {
      ctx.fillStyle=atlasInk.paper;
      ctx.fillRect(0,0,1,1);
      if (landPaint?.ready) {
        ctx.drawImage(landPaint.image,0,0,1,1);
        stage.dataset.atlasArt='atlas-'+frameKey;
        if (frameKey==='lake') {
          stroke(vectors.major,'#435b4033',.54);
        } else {
          if (view.zoom>1.55) paintDetails();
          ctx.fillStyle='#f8efd920';
          ctx.fillRect(0,0,1,1);
          stroke(vectors.major,'#514e382c',.63);
        }
        return;
      }
      delete stage.dataset.atlasArt;
      for (const [index,band] of vectors.bands.entries()) {
        ctx.fillStyle=atlasInk.bands[index];
        ctx.fill(band,'evenodd');
      }
      stroke(vectors.minor,atlasInk.minor,.44);
      stroke(vectors.major,atlasInk.major,.67);
    }

    function paintDetails() {
      const border=.5/view.zoom;
      const opacity=Math.min(.88,(view.zoom-1.55)*1.35);
      for (const tile of nested) {
        if (tile.x+tile.w<view.x-border || tile.x>view.x+border ||
            tile.y+tile.h<view.y-border || tile.y>view.y+border) continue;
        const art=atlasPainting(tile.key,schedule);
        if (!art?.ready) continue;
        ctx.globalAlpha=opacity;
        ctx.drawImage(softenedAtlasDetail(art),tile.x,tile.y,tile.w,tile.h);
        ctx.globalAlpha=1;
      }
    }

    function drawWater() {
      stroke(vectors.water,atlasInk.water,frameKey==='ili'?.86:1.05);
      if (!map.outline.length) return;
      if (frameKey!=='lake' || !landPaint?.ready) {
        const basin=ctx.createLinearGradient(.2,.24,.73,.76);
        basin.addColorStop(0,'#508f9f');
        basin.addColorStop(1,'#2e617e');
        ctx.fillStyle=basin;
        ctx.fill(vectors.lake,'evenodd');

        // The regional map reuses the georeferenced lake when it reaches detail scale.
        const detail=lakeDetail && view.zoom>1.55 && atlasPainting('lake',schedule);
        if (detail?.ready) {
          ctx.save();
          ctx.clip(vectors.lake,'evenodd');
          ctx.globalAlpha=Math.min(1,(view.zoom-1.55)*1.35);
          ctx.drawImage(detail.image,lakeDetail.x,lakeDetail.y,lakeDetail.w,lakeDetail.h);
          ctx.restore();
        }
      }
      stroke(vectors.lake,atlasInk.shore,frameKey==='lake' ? .57 : .73);
    }

    function drawShoreRoad() {
      const dedicated=initialFrame==='lake';
      stroke(vectors.shore,'#fff4dbdc',dedicated ? 3.1 : 2.3);
      stroke(vectors.shore,'#895d44ce',dedicated ? 1.55 : 1.16);
      if (!dedicated) return;
      const [x,y]=map.sites[map.selected[shoreIndex]];
      const ink=ctx.createRadialGradient(x,y,.025,x,y,.162);
      ink.addColorStop(0,'#a8563c');
      ink.addColorStop(.7,'#a8563c83');
      ink.addColorStop(1,'#a8563c00');
      stroke(vectors.shore,ink,2.55);
    }

    function emphasize(path,weight=2.6) {
      stroke(path,atlasInk.routeCase,weight+2.4);
      stroke(path,atlasInk.route,weight);
    }

    function dayRoute(index) {
      const name=map.dayTrack[index]?.[0];
      return index<0 ? vectors.full : name ? vectors.day.get(name) : vectors.shore;
    }

    function drawFrame(now) {
      ctx.lineJoin='round';
      ctx.lineCap='round';
      drawRelief();
      drawWater();
      stroke(vectors.road,atlasInk.road,frameKey==='yining' ? .54 : .74);
      stroke(vectors.artery,'#fff2daab',2.6);
      stroke(vectors.artery,atlasInk.artery,.96);

      if (frameKey==='lake') drawShoreRoad();
      if (initialFrame==='ili' && !options.drawPlaces) {
        if (dayIndex>=0) stroke(vectors.full,'#a9543a45',1.4);
        emphasize(dayRoute(dayIndex),dayIndex<0 ? 2.45 : 2.95);
      }
      if (pulse) drawPulse(now);
    }

    function startPulse(index) {
      const [name,first]=map.dayTrack[index] || [];
      if (!name) return null;
      const route=map.routes[name];
      const distance=([x,y],[a,b])=>Math.hypot((x-a)*aspect,y-b);
      const origin=map.sites[first];
      const points=distance(origin,route[0])<distance(origin,route.at(-1)) ? route : route.slice().reverse();
      const lengths=[0];
      for (let i=1;i<points.length;i++) lengths.push(lengths[i-1]+distance(points[i-1],points[i]));
      return {points,lengths,start:performance.now()};
    }

    function drawPulse(now) {
      const {points,lengths,start}=pulse;
      const progress=Math.max(0,(now-start)/580);
      if (progress>=1) {
        pulse=null;
        return;
      }
      const length=lengths.at(-1)*progress;
      const next=lengths.findIndex(w=>w>length);
      if (next>0) {
        const part=(length-lengths[next-1])/(lengths[next]-lengths[next-1]);
        const point=points[next-1].map((value,i)=>value+(points[next][i]-value)*part);
        const radius=3.5/spanY/view.zoom;
        ctx.beginPath();
        ctx.ellipse(point[0],point[1],radius/aspect,radius,0,0,Math.PI*2);
        ctx.fillStyle='#fff7e3';
        ctx.fill();
      }
      schedule();
    }

    function mapScale() {
      const [west,south,east,north]=map.bounds;
      const latitude=Math.atan(Math.sinh(mapMercator(north)-view.y*(mapMercator(north)-mapMercator(south))));
      const metresWide=111320*(east-west)*Math.cos(latitude);
      const limit=metresWide/(spanX*view.zoom)*Math.min(width*.23,135);
      const distance=[100000,50000,25000,10000,5000,2000,1000,500,250,100,50].find(m=>m<=limit) || 25;
      scale.style.setProperty('--scale-width',distance/metresWide*view.zoom*spanX+'px');
      one('span',scale).textContent=distance>=1000 ? (distance/1000)+' km' : distance+' m';
    }

    function syncOverlay() {
      const labels=[], obstacles=[], badges=[];
      for (const {node,label,leader} of markers) {
        const point=map.sites[node.dataset.geo];
        if (!point) continue;
        const [anchorX,anchorY]=toPixels(point);
        const inView=anchorX>=8&&anchorX<=width-8&&anchorY>=9&&anchorY<=height-9;
        node.classList.toggle('geo-offstage',!inView);
        node.inert=!inView && node.tagName==='BUTTON';
        leader.hidden=true;
        if (!inView) continue;
        const rank=node.getAttribute('aria-pressed')==='true' ? 30 : node.tagName==='BUTTON' ? 20 : 16;
        const radius=node.tagName==='BUTTON' ? 12 : 9;
        const [x,y]=placeAtlasBadge(anchorX,anchorY,radius,width,height,badges,node.dataset.markSide);
        node.style.left=x+'px';
        node.style.top=y+'px';
        const length=Math.hypot(x-anchorX,y-anchorY);
        if (length>1) {
          leader.style.left=anchorX+'px';
          leader.style.top=anchorY+'px';
          leader.style.width=length+'px';
          leader.style.rotate=Math.atan2(y-anchorY,x-anchorX)+'rad';
          leader.hidden=false;
        }
        badges.push({x,y,radius});
        obstacles.push({x:x-radius,y:y-radius,w:2*radius,h:2*radius});
        labels.push({node:label,x,y,rank,gap:radius+4,side:node.dataset.markSide});
      }
      for (const {node,point,kind} of features) {
        const [x,y]=toPixels(point);
        if (x<7 || x>width-7 || y<8 || y>height-8) node.dataset.placed='false';
        else labels.push({node,x,y,rank:kind==='water'?21:8,gap:7,side:'center',reference:true});
      }
      if (options.drawPlaces) {
        const pointOverlay=options.drawPlaces(map,toPixels,width,height,view.zoom);
        labels.push(...pointOverlay.labels);
        obstacles.push(...pointOverlay.obstacles);
      }
      atlasLabels(labels,obstacles,width,height);
      layer.dataset.mapReady='true';
      mapScale();
    }

    function draw(now) {
      frame=0;
      if (!nearView) return;
      width=stage.clientWidth;
      height=stage.clientHeight;
      if (!width || !height || !ctx) return;
      spanY=Math.min(height,width/aspect);
      spanX=spanY*aspect;
      const dpr=Math.min(window.devicePixelRatio || 1,3);
      const pixelW=Math.round(width*dpr), pixelH=Math.round(height*dpr);
      if (canvas.width!==pixelW || canvas.height!==pixelH) {
        canvas.width=pixelW;
        canvas.height=pixelH;
      }
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.fillStyle=atlasInk.paper;
      ctx.fillRect(0,0,width,height);
      const [x,y]=toPixels([0,0]);
      ctx.translate(x,y);
      ctx.scale(spanX*view.zoom,spanY*view.zoom);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0,0,1,1);
      ctx.clip();
      drawFrame(now);
      ctx.restore();
      syncOverlay();
    }

    function focusTarget() {
      if (options.drawPlaces) return [view.x,view.y];
      if (initialFrame==='lake') return map.sites[map.selected[shoreIndex]];
      return dayIndex<0 ? [.39,.51] : map.sites[map.dayTrack[dayIndex][1]];
    }

    function zoomTo(zoom,center,{animate=true}={}) {
      cancelAnimationFrame(tween);
      const start=performance.now(), origin={...view};
      const duration=animate ? 210 : 0;
      function tick(now) {
        const t=duration ? Math.min(1,(now-start)/duration) : 1;
        const ease=1-(1-t)**3;
        applyView(origin.zoom+(zoom-origin.zoom)*ease,
          origin.x+(center[0]-origin.x)*ease,origin.y+(center[1]-origin.y)*ease);
        tween=t<1 ? requestAnimationFrame(tick) : 0;
      }
      tick(start);
    }

    function zoomBy(action) {
      const next=action==='reset' ? 1 : Math.min(maxZoom(),Math.max(1,view.zoom*(action==='in'?1.4:1/1.4)));
      if (next===1) setTouchPan(false);
      const center=next===1 ? [.5,.5] : view.zoom<=1 ? focusTarget() : [view.x,view.y];
      zoomTo(next,center);
    }

    function anchoredAt(x,y) {
      return [view.x+(x-width/2)/(spanX*view.zoom),view.y+(y-height/2)/(spanY*view.zoom)];
    }

    function magnifyAt(at, x, y, zoom) {
      const next=Math.max(1,Math.min(maxZoom(),zoom));
      applyView(next,at[0]-(x-width/2)/(spanX*next),at[1]-(y-height/2)/(spanY*next));
    }

    function localPoint(event) {
      const box=stage.getBoundingClientRect();
      return [event.clientX-box.left,event.clientY-box.top];
    }

    function touchPair() {
      const [first,second]=touches.values();
      return {point:[(first[0]+second[0])/2,(first[1]+second[1])/2],distance:Math.hypot(first[0]-second[0],first[1]-second[1])};
    }

    controls.forEach(button=>button.addEventListener('click',()=>zoomBy(button.dataset.mapZoom)));
    stage.addEventListener('keydown',event=>{
      if (event.target!==stage) return;
      const action={'+':'in','=':'in','-':'out','Home':'reset'}[event.key];
      if (action) {
        event.preventDefault();
        zoomBy(action);
        return;
      }
      const arrow={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
      if (!arrow || view.zoom<=1) return;
      event.preventDefault();
      applyView(view.zoom,view.x+arrow[0]*.12/view.zoom,view.y+arrow[1]*.12/view.zoom);
    });
    stage.addEventListener('wheel',event=>{
      if (!event.ctrlKey || !spanX) return;
      event.preventDefault();
      cancelAnimationFrame(tween);
      const [x,y]=localPoint(event);
      magnifyAt(anchoredAt(x,y),x,y,view.zoom*Math.exp(-event.deltaY*.008));
    },{passive:false});
    stage.addEventListener('pointerdown',event=>{
      if (event.button!==0 || !spanX) return;
      const touch = event.pointerType==='touch';
      const onMarker = event.target.closest('button, a');
      if (!touch && onMarker) return;
      const [x,y]=localPoint(event);
      if (touch) touches.set(event.pointerId,[x,y]);
      cancelAnimationFrame(tween);
      if (touches.size===2) {
        for (const id of touches.keys()) stage.setPointerCapture(id);
        const pair=touchPair();
        gesture={type:'pinch',distance:Math.max(1,pair.distance),anchor:anchoredAt(...pair.point),zoom:view.zoom};
      } else if (!onMarker && view.zoom>1 && touches.size<2 && (!touch || stage.classList.contains('touch-panning'))) {
        gesture={type:'drag',id:event.pointerId,x,y,at:[view.x,view.y]};
        stage.setPointerCapture(event.pointerId);
        stage.classList.add('is-dragging');
      }
    });
    stage.addEventListener('pointermove',event=>{
      const [x,y]=localPoint(event);
      if (touches.has(event.pointerId)) touches.set(event.pointerId,[x,y]);
      if (gesture?.type==='pinch' && touches.size>=2) {
        const pair=touchPair();
        magnifyAt(gesture.anchor,...pair.point,gesture.zoom*pair.distance/gesture.distance);
      } else if (gesture?.type==='drag' && gesture.id===event.pointerId) {
        applyView(view.zoom,gesture.at[0]-(x-gesture.x)/(spanX*view.zoom),gesture.at[1]-(y-gesture.y)/(spanY*view.zoom));
      }
    });
    for (const eventName of ['pointerup','pointercancel','lostpointercapture']) {
      stage.addEventListener(eventName,event=>{
        if (event.type==='lostpointercapture' && event.target!==stage) return;
        touches.delete(event.pointerId);
        if (gesture?.type==='pinch' || gesture?.id===event.pointerId) {
          gesture=null;
          stage.classList.remove('is-dragging');
        }
        if (!touches.size && view.zoom<=1) setTouchPan(false);
      });
    }

    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(stage);
    else window.addEventListener('resize',schedule);
    document.fonts?.ready.then(schedule);
    configure(initialFrame);
    if ('IntersectionObserver' in window) new IntersectionObserver(([entry])=>{
      nearView=entry.isIntersecting;
      if (nearView) {
        prepareFrame();
        schedule();
      }
    },{rootMargin:'180px 0px'}).observe(stage);

    return {
      set(index,reveal=false) {
        if (initialFrame==='ili') {
          if (index!==dayIndex) pulse=startPulse(index);
          dayIndex=index;
        } else shoreIndex=index;
        if (reveal && view.zoom>1) {
          if (initialFrame==='ili' && index<0) zoomTo(1,[.5,.5],{animate:false});
          else zoomTo(view.zoom,focusTarget());
        }
        schedule();
      },
      switchFrame(key) {
        cancelAnimationFrame(tween);
        configure(key);
      },
      focus(at,level) {
        zoomTo(Math.min(maxZoom(),Math.max(1,level)),at);
      },
      zoomLevel:()=>view.zoom,
      readView:()=>({...view,panning:stage.classList.contains('touch-panning')}),
      restoreView(saved) {
        if (view.zoom!==saved.zoom || view.x!==saved.x || view.y!==saved.y) {
          cancelAnimationFrame(tween);
          applyView(saved.zoom,saved.x,saved.y);
        }
        if (stage.classList.contains('touch-panning')!==saved.panning) setTouchPan(saved.panning);
      },
      invalidate:schedule,
    };
  }

  const regionalMap = makeMap('trip-map','ili');
  const shoreMap = makeMap('lake-map','lake');
