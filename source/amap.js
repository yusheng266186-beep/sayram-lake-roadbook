  function setAmapLink(link, place) {
    link.href = place.amap.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.dataset.amap = place.shareId;
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-label','高德地图 · '+place.title);
  }

  function amapLink(place, label) {
    const link = htmlNode('a',label);
    setAmapLink(link,place);
    return link;
  }

  const amapPanel = byId('amap-dialog');
  const ua = navigator.userAgent;
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const mobileMap = android || ios || /Mobile|HarmonyOS/i.test(ua);
  const restrictedMap = mobileMap && /MicroMessenger|\bQQ\//i.test(ua);
  const amapNative = byId('amap-native');
  const amapWeb = byId('amap-web');
  const amapRetry = byId('amap-retry');
  const amapCopy = byId('amap-copy-browser');
  let activeAmap;

  function nativeAmap(place, web) {
    if (!android && !ios) return place.amap.url;
    const params = new URLSearchParams({sourceApplication:guide.amapSource});
    const position = place.amap.position;
    if (position) {
      const [lon,lat] = position;
      params.set('poiname',place.title);
      params.set('lon',lon);
      params.set('lat',lat);
      params.set('dev','1');
    } else {
      params.set(ios ? 'name' : 'keywords',place.amap.query);
      params.set('dev','0');
    }
    const action = position ? 'viewMap' : 'poi';
    if (ios) return 'iosamap://'+action+'?'+params;
    return 'intent://'+action+'?'+params+'#Intent;scheme=androidamap;package=com.autonavi.minimap;'
      +'S.browser_fallback_url='+encodeURIComponent(web)+';end';
  }

  function updateAmapHandoff(url) {
    history.replaceState(history.state,'',url);
    handledURL = location.href;
  }

  function takeAmapHandoff() {
    const url = new URL(location.href);
    const id = url.searchParams.get('amap');
    if (id===null) return null;
    url.searchParams.delete('amap');
    updateAmapHandoff(url);
    return sharePlaces.has(id) ? id : null;
  }

  function showAmap(id, opener) {
    const place = guide.places[sharePlaces.get(id)];
    if (!place || amapPanel.open) return;
    activeAmap = id;
    byId('amap-title').textContent = place.title;
    byId('amap-address').textContent = place.address;
    byId('amap-browser-help').hidden = !restrictedMap;
    byId('amap-copy-status').hidden = true;
    byId('amap-copy-text').hidden = true;
    amapCopy.hidden = !restrictedMap;

    const web = new URL(place.amap.url);
    web.searchParams.set('callnative','0');
    amapWeb.href = web.href;
    amapWeb.target = restrictedMap ? '_self' : '_blank';
    amapNative.hidden = restrictedMap || !mobileMap;
    if (amapNative.hidden) amapNative.removeAttribute('href');
    else amapNative.href = nativeAmap(place,web.href);
    amapRetry.hidden = restrictedMap || (!android && !ios);
    if (amapRetry.hidden) amapRetry.removeAttribute('href');
    else amapRetry.href = place.amap.url;

    openLocalPanel(amapPanel,opener,{amapPlace:id});
    if (restrictedMap && location.protocol.startsWith('http')) {
      const url = new URL(location.href);
      url.searchParams.set('amap',id);
      updateAmapHandoff(url);
    }
  }

  document.addEventListener('click',event=>{
    const anchor = event.target.closest('a[data-amap]');
    if (event.defaultPrevented || !linkFromClick(event,anchor) || !sharePlaces.has(anchor.dataset.amap)) return;
    event.preventDefault();
    showAmap(anchor.dataset.amap,anchor);
  });

  amapCopy.addEventListener('click',async ()=>{
    const id = activeAmap;
    const url = new URL(guide.website);
    url.searchParams.set('amap',id);
    url.hash = 'place-'+id;
    const copied = await copyText(url.href,amapPanel,amapCopy);
    if (!amapPanel.open || activeAmap!==id) return;
    const status = byId('amap-copy-status');
    const field = byId('amap-copy-text');
    status.hidden = false;
    status.textContent = copied ? '已复制地点链接，可粘贴到手机浏览器。' : '长按复制，再粘贴到手机浏览器。';
    field.hidden = copied;
    if (!copied) {
      field.textContent = url.href;
      field.focus({preventScroll:true});
    }
  });
