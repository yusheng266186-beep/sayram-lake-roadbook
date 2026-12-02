  const sceneryHosts = new WeakMap();
  const sceneObserver='IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    for (const entry of entries) {
      const current=sceneryHosts.get(entry.target);
      current.visible=entry.isIntersecting;
      if (current.visible && current.wanted) sceneAt(entry.target,current.wanted);
    }
  },{rootMargin:'155px 0px'}) : null;

  async function sceneAt(container, artKey) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) return false;

    const source = artKey && imageSource(artKey,'view');
    if (artKey && !source) return false;
    let state = sceneryHosts.get(host);
    if (!state && !artKey) return true;
    if (!state) {
      const backdrop = htmlNode('div', '', 'scene-backdrop');
      backdrop.setAttribute('aria-hidden', 'true');
      const field = htmlNode('div', '', 'scene-field');
      const layers = [htmlNode('img'), htmlNode('img')];
      for (const image of layers) {
        image.alt = '';
        image.decoding = 'async';
        image.draggable = false;
      }
      field.append(...layers);
      backdrop.append(field);
      host.classList.add('scene-host');
      host.prepend(backdrop);
      state = {layers, front: 0, key: null, revision: 0, pending: null, cancelLoad: null,
        wanted: null, visible: !sceneObserver || host.tagName==='DIALOG'};
      sceneryHosts.set(host, state);
      if (!state.visible) sceneObserver.observe(host);
    }
    state.wanted=artKey;
    if (artKey && !state.visible) return false;

    if (state.pending?.key === artKey) return state.pending.result;
    if (!state.pending && state.key === artKey) return true;
    const revision = ++state.revision;
    state.cancelLoad?.();
    state.pending = null;
    if (!artKey) {
      for (const layer of state.layers) layer.removeAttribute('data-scene-visible');
      state.key = null;
      delete host.dataset.scene;
      return true;
    }
    if (state.key === artKey) return true;

    const incoming = 1 - state.front;
    const image = state.layers[incoming];
    image.setAttribute('data-scene-preparing', '');
    const loaded = new Promise(resolve => {
      const finish = success => {
        image.onload = null;
        image.onerror = null;
        state.cancelLoad = null;
        resolve(success);
      };
      state.cancelLoad = () => finish(false);
      image.onload = () => finish(image.naturalWidth > 0);
      image.onerror = () => finish(false);
      image.src = source;
      if (image.complete && image.naturalWidth) finish(true);
    });

    const result = (async () => {
      if (!await loaded || revision !== state.revision) return false;
      try {
        await image.decode?.();
      } catch {
        // A loaded image can still render when Safari rejects decode in a hidden dialog.
        if (!image.naturalWidth) return false;
      }
      if (revision !== state.revision) return false;

      // Commit the hidden frame before its transition starts.
      void getComputedStyle(image).opacity;
      image.removeAttribute('data-scene-preparing');
      state.layers[state.front].removeAttribute('data-scene-visible');
      image.setAttribute('data-scene-visible', '');
      state.front = incoming;
      state.key = artKey;
      host.dataset.scene = artKey;
      return true;
    })().finally(() => {
      if (revision === state.revision) {
        image.removeAttribute('data-scene-preparing');
        state.pending = null;
      }
    });
    state.pending = {key: artKey, result};
    return result;
  }
