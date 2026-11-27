(() => {
  const byId = id => document.getElementById(id);
  const signal = byId('signal');
  const stepper = Array.from(byId('stepper').children);
  const single = byId('single-key');
  const email = byId('single-email');
  const password = byId('single-password');
  const singleForm = byId('single-form');
  const singleButton = byId('single-submit');
  const pendingPanel = byId('pending-email');
  const completePanel = byId('single-complete');
  const codeForm = byId('code-form');
  const codeInput = byId('email-code');
  const codeButton = byId('code-submit');
  const resumeButton = byId('resume-code');
  const historyList = byId('history-list');
  const codeRequestedBanner = byId('code-requested-banner');

  const storageKey = 'gateway_user_tasks_v2';
  let pending = null;
  let pendingRow = null;
  let pollInterval = null;

  const statuses = {
    ready: ['Доступен', 'success'],
    activated: ['Активирован', 'success'],
    pending: ['В обработке', 'pending'],
    used: ['Уже использован', 'pending'],
    blocked: ['Заблокирован', 'error'],
    unknown: ['Ключ не найден', 'error'],
    error: ['Ошибка', 'error'],
  };

  function setSignal(state, text) {
    if (signal) signal.dataset.state = state;
    const stEl = byId('signal-status');
    if (stEl) stEl.textContent = text;
  }

  function showFeedback(mode, message, tone, rows = []) {
    const feedback = byId(mode + '-result');
    if (!feedback) return;
    feedback.replaceChildren();
    if (message) {
      const text = document.createElement('p');
      text.textContent = message;
      feedback.append(text);
    }
    if (rows.length) {
      const list = document.createElement('ul');
      list.className = 'result-list';
      for (const [key, statusTone, statusLabel] of rows) {
        const item = document.createElement('li');
        const code = document.createElement('code');
        code.textContent = key;
        const [label, tone] = statuses[statusTone] || [statusLabel || statusTone, statusTone];
        item.append(code, statusPill(statusLabel || label, tone));
        list.append(item);
      }
      feedback.append(list);
    }
    feedback.dataset.tone = tone;
    feedback.hidden = !message && !rows.length;
    if (!feedback.hidden && typeof replayEntrance === 'function') replayEntrance(feedback);
  }

  function goToStep(number) {
    stepper.forEach((item, index) => {
      item.classList.remove('is-new');
      item.classList.toggle('is-done', index < number);
      item.firstElementChild.textContent = index < number ? '✓' : index + 1;
      if (index === number) {
        if (!item.hasAttribute('aria-current')) item.classList.add('is-new');
        item.setAttribute('aria-current', 'step');
      } else {
        item.removeAttribute('aria-current');
      }
    });
  }

  function addHistory(key, meta, status, tone, fresh = false) {
    if (!historyList) return null;
    const row = document.createElement('li');
    row.className = fresh ? 'history-entry is-new' : 'history-entry';
    row.dataset.key = key;
    const label = document.createElement('div');
    const code = document.createElement('strong');
    code.className = 'mono';
    code.textContent = key;
    const detail = document.createElement('small');
    detail.textContent = meta;
    label.append(code, detail);
    row.append(label, statusPill(status, tone));
    if (fresh) historyList.prepend(row);
    else historyList.append(row);
    return row;
  }

  function updateHistoryItem(key, meta, status, tone) {
    if (!historyList) return;
    const row = historyList.querySelector(`[data-key="${key}"]`);
    if (row) {
      const detail = row.querySelector('small');
      if (detail && meta) detail.textContent = meta;
      const pill = row.querySelector('.status-pill');
      if (pill) {
        pill.className = 'status-pill ' + tone;
        pill.textContent = status;
      }
    } else {
      addHistory(key, meta, status, tone, true);
    }
  }

  function getStoredTasks() {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) || [];
    } catch {
      return [];
    }
  }

  function saveStoredTask(taskObj) {
    try {
      const list = getStoredTasks().filter(t => t.key !== taskObj.key);
      list.unshift(taskObj);
      localStorage.setItem(storageKey, JSON.stringify(list.slice(0, 30)));
    } catch {}
  }

  function renderInitialHistory() {
    if (!historyList) return;
    historyList.replaceChildren();
    const tasks = getStoredTasks();
    if (!tasks.length) {
      addHistory('CLAUDE-DEMO-2026', 'Пример отслеживания', 'Активирован', 'success');
      return;
    }
    tasks.forEach(t => {
      addHistory(t.key, t.meta || 'Верификация', t.statusLabel || 'В обработке', t.tone || 'pending');
    });
  }

  function clearError(control, mode) {
    if (!control) return;
    control.removeAttribute('aria-invalid');
    showFeedback(mode, '', '');
  }

  function showError(control, mode, message) {
    if (!control) return;
    control.setAttribute('aria-invalid', 'true');
    showFeedback(mode, message, 'error');
    control.focus();
  }

  function toggleCode(deferred) {
    codeForm.hidden = deferred;
    resumeButton.hidden = !deferred;
    if (!deferred && typeof replayEntrance === 'function') replayEntrance(codeForm);
  }

  function showPending(deferred) {
    singleForm.hidden = true;
    pendingPanel.hidden = false;
    byId('pending-address').textContent = pending.address;
    codeInput.value = '';
    clearError(codeInput, 'code');
    goToStep(1);
    toggleCode(deferred);
    setSignal('idle', 'Заявка передана оператору');

    pendingRow = updateHistoryItem(pending.key, 'Заявка в обработке', 'В обработке', 'pending');
    if (historyList) historyList.scrollTop = 0;
    if (typeof replayEntrance === 'function') replayEntrance(pendingPanel);

    startTaskPolling(pending.taskNumber);
  }

  function resetSingle({ clear = false } = {}) {
    stopTaskPolling();
    pending = null;
    pendingRow = null;
    if (clear) {
      single.value = '';
      email.value = '';
      if (password) password.value = '';
    }
    clearError(single, 'single');
    clearError(email, 'single');
    if (codeRequestedBanner) codeRequestedBanner.style.display = 'none';
    pendingPanel.hidden = true;
    completePanel.hidden = true;
    singleForm.hidden = false;
    goToStep(0);
    setSignal('idle', 'Ожидает заявку');
    if (typeof replayEntrance === 'function') replayEntrance(singleForm);
    single.focus();
  }

  function stopTaskPolling() {
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
  }

  function startTaskPolling(taskNumber) {
    stopTaskPolling();
    if (!taskNumber) return;

    pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/tasks/status/${taskNumber}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!data || !data.success || !data.task) return;

        const currentTask = data.task;

        // Check if operator requested email code
        if (codeRequestedBanner) {
          if (currentTask.code_requested === 1) {
            codeRequestedBanner.style.display = 'block';
            if (codeForm.hidden) toggleCode(false);
          } else {
            codeRequestedBanner.style.display = 'none';
          }
        }

        if (currentTask.status === 'SUCCESS') {
          stopTaskPolling();
          pendingPanel.hidden = true;
          completePanel.hidden = false;
          goToStep(2);
          setSignal('success', 'Верификация пройдена');
          updateHistoryItem(currentTask.cdk_key, 'Верификация успешна', 'Активирован', 'success');
          saveStoredTask({
            key: currentTask.cdk_key,
            meta: 'Верификация успешна',
            statusLabel: 'Активирован',
            tone: 'success',
            status: 'SUCCESS'
          });
          if (typeof replayEntrance === 'function') replayEntrance(completePanel);
        } else if (currentTask.status === 'ERROR') {
          stopTaskPolling();
          setSignal('error', currentTask.message || 'Заявка отклонена');
          showFeedback('code', currentTask.message || 'Заявка отклонена оператором. Проверьте данные и отправьте снова.', 'error');
          updateHistoryItem(currentTask.cdk_key, currentTask.message || 'Отклонено', 'Ошибка', 'error');
          saveStoredTask({
            key: currentTask.cdk_key,
            meta: currentTask.message || 'Отклонено',
            statusLabel: 'Ошибка',
            tone: 'error',
            status: 'ERROR'
          });
        }
      } catch (err) {
        // network glitch, will retry next poll
      }
    }, 2800);
  }

  single.addEventListener('input', () => clearError(single, 'single'));
  email.addEventListener('input', () => clearError(email, 'single'));
  codeInput.addEventListener('input', () => clearError(codeInput, 'code'));

  // Single form submit
  singleForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (singleButton.disabled || pending) return;
    const key = single.value.trim().toUpperCase();
    const address = email.value.trim();
    const pwd = password ? password.value.trim() : '';

    if (!key) {
      showError(single, 'single', 'Введите ключ CDK.');
      return;
    }
    if (!address || !address.includes('@')) {
      showError(email, 'single', 'Укажите корректный адрес электронной почты.');
      return;
    }

    singleButton.disabled = true;
    singleButton.classList.add('is-loading');
    setSignal('busy', 'Проверяем заявку…');

    try {
      const res = await fetch('/api/cdk/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cdk: key,
          account_tag: address,
          extra_fields: {
            'Контактный Email': address,
            'Пароль': pwd
          }
        })
      });

      const data = await res.json();
      singleButton.disabled = false;
      singleButton.classList.remove('is-loading');

      if (!data.success) {
        showError(single, 'single', data.error || 'Ошибка активации ключа');
        setSignal('error', data.error || 'Ошибка активации');
        return;
      }

      // Success or already processing
      const task = data.task || {};
      pending = {
        key: task.cdk_key || key,
        address,
        taskNumber: task.task_number,
        taskId: task.id,
        deferred: false
      };

      saveStoredTask({
        key: pending.key,
        taskNumber: pending.taskNumber,
        meta: 'В обработке оператором',
        statusLabel: 'В обработке',
        tone: 'pending',
        status: 'PROCESSING'
      });

      showPending(false);
      if (data.already_processing) {
        showFeedback('code', 'Заявка по этому ключу уже находится в обработке. Ожидайте подтверждения.', 'pending');
      }
    } catch (err) {
      singleButton.disabled = false;
      singleButton.classList.remove('is-loading');
      showError(single, 'single', 'Ошибка подключения к серверу. Повторите попытку.');
      setSignal('error', 'Ошибка сети');
    }
  });

  // Code form submit
  codeForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (codeButton.disabled || !pending) return;
    const code = codeInput.value.trim();
    if (!code) {
      showError(codeInput, 'code', 'Введите код подтверждения.');
      return;
    }

    codeButton.disabled = true;
    codeButton.classList.add('is-loading');
    setSignal('busy', 'Отправляем код…');

    try {
      const res = await fetch(`/api/tasks/${pending.taskNumber}/code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      const data = await res.json();

      codeButton.disabled = false;
      codeButton.classList.remove('is-loading');

      if (data.success) {
        showFeedback('code', 'Код успешно передан оператору! Ожидайте завершения верификации.', 'success');
        codeInput.value = '';
        if (codeRequestedBanner) codeRequestedBanner.style.display = 'none';
        setSignal('idle', 'Код передан оператору');
      } else {
        showError(codeInput, 'code', data.error || 'Не удалось отправить код.');
        setSignal('error', 'Ошибка отправки кода');
      }
    } catch (err) {
      codeButton.disabled = false;
      codeButton.classList.remove('is-loading');
      showError(codeInput, 'code', 'Ошибка сети при отправке кода.');
      setSignal('error', 'Ошибка сети');
    }
  });

  byId('defer-code')?.addEventListener('click', () => {
    if (!pending) return;
    pending.deferred = true;
    toggleCode(true);
    setSignal('idle', 'Ожидает подтверждения');
    resumeButton.focus();
  });

  resumeButton?.addEventListener('click', () => {
    if (!pending) return;
    pending.deferred = false;
    toggleCode(false);
    codeInput.focus();
  });

  byId('edit-request')?.addEventListener('click', () => resetSingle());
  byId('another-key')?.addEventListener('click', () => resetSingle({ clear: true }));

  // Batch & Check lists
  function readKeys(control) {
    return control.value.split(/\r?\n/).map(line => line.trim().toUpperCase()).filter(Boolean);
  }

  function wireBatchAndCheck(mode) {
    const control = byId(mode + '-keys');
    const form = byId(mode + '-form');
    if (!control || !form) return;
    const button = form.querySelector('[type="submit"]');

    control.addEventListener('input', () => {
      const count = readKeys(control).length;
      const counter = byId(mode + '-counter');
      if (counter) counter.textContent = count + ' / 200';
      control.removeAttribute('aria-invalid');
      showFeedback(mode, '', '');
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      const keys = readKeys(control);
      if (!keys.length || keys.length > 200) {
        control.setAttribute('aria-invalid', 'true');
        showFeedback(mode, 'Введите от 1 до 200 ключей CDK.', 'error');
        control.focus();
        return;
      }

      button.disabled = true;
      button.classList.add('is-loading');
      setSignal('busy', mode === 'batch' ? 'Пакетная проверка…' : 'Проверка статуса…');

      try {
        const res = await fetch('/api/cdk/batch-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cdks: keys })
        });
        const data = await res.json();
        button.disabled = false;
        button.classList.remove('is-loading');

        if (data.success && Array.isArray(data.results)) {
          const rows = data.results.map(r => {
            let tone = 'unknown';
            let label = 'Не найден';
            if (r.valid) {
              if (r.status === 'ACTIVE') {
                tone = 'ready';
                label = 'Доступен';
              } else if (r.status === 'PROCESSING') {
                tone = 'pending';
                label = 'В обработке';
              } else if (r.status === 'REDEEMED') {
                tone = 'used';
                label = 'Активирован';
              } else if (r.status === 'DISABLED') {
                tone = 'blocked';
                label = 'Заблокирован';
              }
            } else {
              if (r.status === 'DISABLED') {
                tone = 'blocked';
                label = 'Заблокирован';
              } else if (r.status === 'REDEEMED') {
                tone = 'used';
                label = 'Активирован';
              }
            }
            return [r.cdk, tone, label];
          });
          showFeedback(mode, '', '', rows);
          setSignal('idle', 'Результаты готовы');
        } else {
          showFeedback(mode, data.error || 'Ошибка проверки ключей', 'error');
          setSignal('error', 'Ошибка проверки');
        }
      } catch (err) {
        button.disabled = false;
        button.classList.remove('is-loading');
        showFeedback(mode, 'Ошибка соединения с сервером.', 'error');
        setSignal('error', 'Ошибка сети');
      }
    });
  }

  // Example fillers
  document.querySelectorAll('[data-example]').forEach(button => {
    button.addEventListener('click', () => {
      const input = byId(button.dataset.example);
      if (!input || input.readOnly) return;
      if (input === single) {
        input.value = 'CLAUDE-DEMO-2026-KEY1';
        email.value = 'client_test@gmail.com';
        if (password) password.value = 'Pass12345';
        clearError(email, 'single');
      } else {
        input.value = ['CLAUDE-DEMO-2026-KEY1', 'CLAUDE-VIP-E660-14B1-41F8', 'CLAUDE-4A24-219E-2DC7'].join('\n');
      }
      input.dispatchEvent(new Event('input'));
      input.focus();
    });
  });

  renderInitialHistory();
  wireBatchAndCheck('batch');
  wireBatchAndCheck('check');

  // Resume any active task from storage if still processing
  const stored = getStoredTasks();
  const activeTask = stored.find(t => t.status === 'PROCESSING' && t.taskNumber);
  if (activeTask) {
    pending = {
      key: activeTask.key,
      address: 'клиент',
      taskNumber: activeTask.taskNumber,
      deferred: true
    };
    single.value = pending.key;
    showPending(true);
  }
})();
