  const clock = byId('time-picker');
  const clockTitle = byId('clock-title');
  const clockHour = byId('clock-hour');
  const clockMinute = byId('clock-minute');
  const clockError = byId('clock-error');
  const clockPresets = all('[data-clock-minute]',clock);
  const timeTriggers = all('[data-time-field]').map(trigger => {
    const field = byId(trigger.dataset.timeField);
    const sync = () => {one('[data-time-value]',trigger).textContent = field.value;};
    field.addEventListener('input',sync);
    return {trigger,field,sync,example:field.value};
  });
  let editingTime;

  function clockNumber(field, max) {
    const value = field.value.normalize('NFKC');
    return /^\d{1,2}$/.test(value) && Number(value)<=max ? Number(value) : null;
  }

  function syncClock() {
    clockError.hidden = true;
    clockHour.removeAttribute('aria-invalid');
    clockMinute.removeAttribute('aria-invalid');
    const minutes = clockNumber(clockMinute,59);
    for (const preset of clockPresets) preset.setAttribute('aria-pressed',String(Number(preset.dataset.clockMinute)===minutes));
  }

  function setClock(total) {
    // Minute steps carry through the hour and across midnight.
    const value = timeLabel((total+1440)%1440);
    [clockHour.value,clockMinute.value] = value.split(':');
    syncClock();
  }

  function stepClock(delta) {
    const example = minute(editingTime.value);
    const hours = clockNumber(clockHour,23) ?? Math.floor(example/60);
    const minutes = clockNumber(clockMinute,59) ?? example%60;
    setClock(hours*60 + minutes + delta);
  }

  function positionClock() {
    if (!clock.open) return;
    const height = window.visualViewport?.height || innerHeight;
    const top = window.visualViewport?.offsetTop || 0;
    clock.style.setProperty('--clock-height',height+'px');
    clock.style.setProperty('--clock-center',(top+height/2)+'px');
  }

  for (const {trigger,field} of timeTriggers) {
    trigger.addEventListener('click',()=>{
      editingTime = field;
      setClock(minute(field.value));
      clockTitle.textContent = trigger.labels[0].textContent;
      clock.openedBy = trigger;
      clock.openedHash = location.hash;
      clock.openedPosition = captureGuidePosition(trigger);
      clock.showModal();
      positionClock();
      clock.scrollTop = 0;
      clockTitle.focus({preventScroll:true});
    });
  }
  for (const button of all('[data-clock-step]',clock)) button.addEventListener('click',()=>stepClock(Number(button.dataset.clockStep)));
  for (const preset of clockPresets) preset.addEventListener('click',()=>{
    clockMinute.value = preset.dataset.clockMinute.padStart(2,'0');
    syncClock();
  });
  for (const [field,step] of [[clockHour,60],[clockMinute,1]]) {
    field.addEventListener('input',syncClock);
    field.addEventListener('focus',()=>field.select());
    field.addEventListener('keydown',event=>{
      if (event.key!=='ArrowUp' && event.key!=='ArrowDown') return;
      event.preventDefault();
      stepClock(event.key==='ArrowUp' ? step : -step);
      field.select();
    });
  }
  window.addEventListener('resize',positionClock,{passive:true});
  window.visualViewport?.addEventListener('resize',positionClock,{passive:true});
  window.visualViewport?.addEventListener('scroll',positionClock,{passive:true});
  byId('clock-cancel').addEventListener('click',()=>dismissDialog(clock));
  byId('clock-form').addEventListener('submit',event=>{
    event.preventDefault();
    const hours = clockNumber(clockHour,23);
    const minutes = clockNumber(clockMinute,59);
    if (hours===null || minutes===null) {
      const field = hours===null ? clockHour : clockMinute;
      field.setAttribute('aria-invalid','true');
      clockError.textContent = hours===null ? '小时请填 00–23。' : '分钟请填 00–59。';
      clockError.hidden = false;
      field.focus({preventScroll:true});
      return;
    }
    editingTime.value = timeLabel(hours*60 + minutes);
    editingTime.dispatchEvent(new Event('input',{bubbles:true}));
    dismissDialog(clock);
  });
  byId('return-reset').addEventListener('click',()=>{
    for (const {field,sync,example} of timeTriggers) {
      field.value = example;
      sync();
    }
    calculate(true);
  });
