  const clock = byId('time-picker');
  const clockValues = byId('clock-values');
  const clockReadings = all('[data-clock-part]',clock);
  const clockSteps = all('[data-clock-step]',clock);
  const timeTriggers = all('[data-time-field]').map(trigger => {
    const field = byId(trigger.dataset.timeField);
    const sync = () => {one('[data-time-value]',trigger).textContent = field.value;};
    field.addEventListener('input',sync);
    return {trigger,field,sync,example:field.value};
  });
  let editingTime;
  let clockPart = 'hour';
  let draftTime = 0;

  function changeClockPart(part, moveFocus = false) {
    clockPart = part;
    const hourMode = part==='hour';
    byId('clock-choices-title').textContent = hourMode ? '选择小时' : '选择分钟，± 微调';
    for (const reading of clockReadings) reading.setAttribute('aria-pressed',String(reading.dataset.clockPart===part));
    for (const [i,step] of clockSteps.entries()) {
      step.setAttribute('aria-label',(i ? '加一' : '减一')+(hourMode ? '小时' : '分钟'));
    }
    if (clockValues.dataset.clockMode!==part) {
      clockValues.dataset.clockMode = part;
      const options = Array.from({length:hourMode ? 24 : 12},(_,i)=>{
        const value = hourMode ? i : i*5;
        const button = htmlNode('button',String(value).padStart(2,'0'));
        button.type = 'button';
        button.dataset.clockValue = value;
        button.setAttribute('aria-label',value+(hourMode ? '时' : '分'));
        return button;
      });
      clockValues.replaceChildren(...options);
      if (clock.open) gently(clockValues,[{opacity:.56,transform:'translateY(4px)'},{opacity:1,transform:'none'}],170);
    }
    syncClock(moveFocus);
  }

  function syncClock(moveFocus = false) {
    const time = timeLabel(draftTime);
    const [hour,minutes] = time.split(':');
    clockReadings.forEach((button,i)=>{button.firstElementChild.textContent = i===0 ? hour : minutes;});
    byId('clock-preview').textContent = '当前选中 '+time;
    const options = all('[data-clock-value]',clockValues);
    const hourMode = clockPart==='hour';
    const value = Number(hourMode ? hour : minutes);
    const closest = options[hourMode ? value : Math.min(11,Math.round(value/5))];
    for (const option of options) option.setAttribute('aria-pressed',String(Number(option.dataset.clockValue)===value));
    setChoiceFocus(clockValues,closest);
    if (moveFocus) closest.focus({preventScroll:true});
  }

  for (const {trigger,field} of timeTriggers) {
    trigger.addEventListener('click',()=>{
      if (clock.open) return;
      editingTime = field;
      draftTime = minute(field.value);
      byId('clock-title').textContent = trigger.labels[0].textContent;
      changeClockPart('hour');
      openLocalPanel(clock,trigger);
    });
  }
  for (const reading of clockReadings) {
    reading.addEventListener('click',()=>changeClockPart(reading.dataset.clockPart));
  }
  for (const step of clockSteps) {
    step.addEventListener('click',()=>{
      const amount = Number(step.dataset.clockStep) * (clockPart==='hour' ? 60 : 1);
      draftTime = (draftTime+1440+amount)%1440;
      syncClock();
    });
  }
  bindChoiceKeys(clockValues);
  clockValues.addEventListener('click',event=>{
    const option = event.target.closest('[data-clock-value]');
    if (!option) return;
    const value = Number(option.dataset.clockValue);
    if (clockPart==='hour') {
      draftTime = value*60 + draftTime%60;
      changeClockPart('minute',event.detail===0);
    } else {
      draftTime = Math.floor(draftTime/60)*60 + value;
      syncClock();
    }
  });
  byId('clock-cancel').addEventListener('click',()=>dismissDialog(clock));
  byId('clock-form').addEventListener('submit',event=>{
    event.preventDefault();
    if (dialogAnimations.has(clock)) return;
    editingTime.value = timeLabel(draftTime);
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
