  const motionByElement = new WeakMap();
  const drawerMotions = new WeakMap();

  function gently(element, frames, duration = 260) {
    if (!element) return;
    motionByElement.get(element)?.cancel();
    const animation = element.animate(frames, {duration,easing:'cubic-bezier(.2,.65,.3,1)'});
    motionByElement.set(element,animation);
  }

  function bindPhotoSwipe(target, image, canStep, step) {
    let start;
    target.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' || !event.isPrimary || event.target.closest('button, a')) return;
      const surface = image(event);
      if (!surface) return;
      start = {id:event.pointerId,x:event.clientX,y:event.clientY,surface,dragging:false,offset:0};
    });
    target.addEventListener('pointermove', event => {
      if (start?.id !== event.pointerId || !start.surface) return;
      const dx = event.clientX-start.x, dy = event.clientY-start.y;
      if (!start.dragging) {
        if (Math.abs(dy)>9 && Math.abs(dy)>Math.abs(dx)) {start=null; return;}
        if (Math.abs(dx)<9 || Math.abs(dx)<1.25*Math.abs(dy)) return;
        start.dragging=true;
        target.setPointerCapture(event.pointerId);
      }
      const direction = dx<0 ? 1 : -1;
      start.offset = canStep(direction) ? dx*.78 : dx*.22;
      start.surface.style.setProperty('--swipe-offset', start.offset+'px');
    });
    function finish(event) {
      if (start?.id !== event.pointerId) return;
      if (event.type === 'lostpointercapture' && event.target !== target) return;
      const {dragging,surface,offset,x} = start;
      start = null;
      if (!dragging) return;
      surface.style.removeProperty('--swipe-offset');
      const direction = offset<0 ? 1 : -1;
      if (event.type === 'pointerup' && Math.abs(event.clientX-x)>=38 && canStep(direction)) {
        step(direction);
      } else {
        gently(surface,[{transform:`translateX(${offset}px)`},{transform:'none'}],180);
      }
    }
    for (const name of ['pointerup','pointercancel','lostpointercapture']) target.addEventListener(name,finish);
  }

  function settleDrawer(drawer, opening) {
    const summary = drawer.firstElementChild;
    drawerMotions.get(drawer)?.animation.cancel();
    drawerMotions.delete(drawer);
    drawer.open = opening;
    if (summary.nextElementSibling) summary.nextElementSibling.inert = false;
    summary.removeAttribute('aria-expanded');
    drawer.classList.remove('drawer-in-flight','is-closing');
  }

  function openGuideDrawer(drawer) {
    if (!drawer.open || drawerMotions.has(drawer)) settleDrawer(drawer,true);
  }

  function holdGuideView(anchor, update) {
    const before = anchor.getBoundingClientRect().top;
    update();
    const after = anchor.getBoundingClientRect().top;
    if (before>=-anchor.offsetHeight && before<innerHeight && Math.abs(after-before)>1) {
      window.scrollBy({top:after-before,behavior:'instant'});
    }
  }

  function setChoiceFocus(group, chosen) {
    for (const button of all(':scope > button',group)) button.tabIndex = button===chosen ? 0 : -1;
  }

  function bindChoiceKeys(group) {
    group.addEventListener('keydown',event=>{
      const buttons = all(':scope > button',group);
      const index = buttons.indexOf(event.target);
      if (index<0) return;
      const columns = parseInt(getComputedStyle(group).getPropertyValue('--choice-columns'),10) || 1;
      const moves = {ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index-columns,ArrowDown:index+columns,Home:0,End:buttons.length-1};
      if (!(event.key in moves)) return;
      event.preventDefault();
      const target = buttons[Math.min(buttons.length-1,Math.max(0,moves[event.key]))];
      setChoiceFocus(group,target);
      target.focus({preventScroll:true});
      const panel=group.closest('.guide-panel');
      const bounds=panel.getBoundingClientRect();
      const item=target.getBoundingClientRect();
      if (item.top<bounds.top+10) panel.scrollTop-=bounds.top+10-item.top;
      else if (item.bottom>bounds.bottom-10) panel.scrollTop+=item.bottom-bounds.bottom+10;
    });
  }

  function initializeInteraction() {
    document.addEventListener('click', event => {
      const summary = event.target.closest('summary');
      if (!summary || event.target.closest('a, button, input, select') || event.defaultPrevented) return;
      const drawer = summary.parentElement;
      if (!drawer.matches('.reading-drawer,.timeline details,.place-stack,.alternate,.food-pairing')) return;
      const body = summary.nextElementSibling;
      if (!body || body.nextElementSibling) return;
      event.preventDefault();
      const running = drawerMotions.get(drawer);
      const opening = running ? !running.opening : !drawer.open;
      const initialHeight = drawer.getBoundingClientRect().height;
      running?.animation.cancel();
      drawer.open = true;
      body.inert = !opening;
      drawer.classList.toggle('is-closing',!opening);
      drawer.classList.add('drawer-in-flight');
      summary.setAttribute('aria-expanded',String(opening));
      const finalHeight = opening ? drawer.getBoundingClientRect().height :
        initialHeight - body.getBoundingClientRect().height;
      // Opening and closing share the current height so repeated taps can reverse in place.
      const animation = drawer.animate(
        [{height:initialHeight+'px'},{height:Math.max(summary.offsetHeight,finalHeight)+'px'}],
        {duration:opening?245:205,easing:'cubic-bezier(.22,.72,.24,1)'},
      );
      const run = {animation,opening};
      drawerMotions.set(drawer,run);
      animation.finished.then(() => {
        if (drawerMotions.get(drawer)===run) settleDrawer(drawer,opening);
      }).catch(() => {});
    });

    if ('IntersectionObserver' in window) {
      const crossings = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          gently(entry.target,[{opacity:.62,transform:'translateY(13px)'},{opacity:1,transform:'none'}],380);
          crossings.unobserve(entry.target);
        }
      },{threshold:.28});
      all('main .section-head').forEach(heading => crossings.observe(heading));
    }
  }
