(() => {
  const byId = id => document.getElementById(id);
  const signal = byId('signal');
  const stepper = Array.from(byId('stepper')?.children || []);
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
  let pollInterval = null;
  let uiConfig = null;

  const statuses = {
    ready: ['Доступен', 'success'],
    activated: ['Активирован', 'success'],
    pending: ['В обработке', 'pending'],
    used: ['Уже использован', 'pending'],
    blocked: ['Заблокирован', 'error'],
    unknown: ['Ключ не найден', 'error'],
    error: ['Ошибка', 'error'],
  };

  function setText(id, val) {
    const el = byId(id);
    if (el && val !== undefined && val !== null) el.textContent = val;
  }

  function setVisible(id, visible) {
    const el = byId(id);
    if (el) el.style.display = visible === false ? 'none' : '';
  }

  function renderCustomBlocks(blocks) {
    const containers = {
      above_form: byId('custom-blocks-above'),
      below_form: byId('custom-blocks-below'),
      sidebar: byId('custom-blocks-sidebar')
    };
    Object.values(containers).forEach(c => { if (c) c.replaceChildren(); });

    if (!Array.isArray(blocks) || !blocks.length) return;

    blocks.forEach(b => {
      const target = containers[b.position] || containers.sidebar;
      if (!target) return;

      const card = document.createElement('div');
      card.className = 'surface';
      card.style.cssText = 'padding: 16px 18px; border-radius: 14px;';
      if (b.tone === 'ok') {
        card.style.background = 'var(--ok-bg)';
        card.style.borderColor = 'transparent';
        card.style.color = 'var(--ok)';
      } else if (b.tone === 'warn') {
        card.style.background = 'var(--warn-bg)';
        card.style.borderColor = 'transparent';
        card.style.color = 'var(--warn)';
      }

      if (b.title) {
        const h = document.createElement('h3');
        h.style.cssText = 'font-size: 15px; font-weight: 660; margin-bottom: 6px;';
        h.textContent = b.title;
        card.append(h);
      }
      if (b.text) {
        const p = document.createElement('p');
        p.style.cssText = 'font-size: 13px; line-height: 1.5; white-space: pre-wrap; opacity: 0.92;';
        p.textContent = b.text;
        card.append(p);
      }
      if (b.link_url) {
        const a = document.createElement('a');
        a.href = b.link_url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'text-button';
        a.style.cssText = 'display: inline-flex; margin-top: 10px; font-size: 13px; font-weight: 620;';
        a.textContent = (b.link_label || 'Подробнее') + ' ↗';
        card.append(a);
      }
      target.append(card);
    });
  }

  function applyUiConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    uiConfig = cfg;

    if (cfg.brand_name) {
      setText('cfg-brand-name', cfg.brand_name);
      document.title = `Верификация Verif | ${cfg.brand_name}`;
    }
    if (cfg.header_badge) setText('cfg-header-badge-text', cfg.header_badge);
    if (cfg.accent_color && /^#[0-9a-fA-F]{6}$/.test(cfg.accent_color)) {
      document.documentElement.style.setProperty('--action', cfg.accent_color);
    }

    if (cfg.hero_title) {
      const heroEl = byId('hero-title');
      if (heroEl) {
        heroEl.replaceChildren();
        const lines = String(cfg.hero_title).split('\n');
        lines.forEach((line, i) => {
          heroEl.append(document.createTextNode(line));
          if (i < lines.length - 1) heroEl.append(document.createElement('br'));
        });
      }
    }
    setText('cfg-hero-subtitle', cfg.hero_subtitle);
    setText('cfg-guide-btn-text', cfg.guide_btn_text);
    if (!pending && cfg.signal_idle_text) setText('signal-status', cfg.signal_idle_text);

    setText('cfg-tab-single', cfg.tab_single_label);
    setText('cfg-tab-batch', cfg.tab_batch_label);
    setText('cfg-tab-check', cfg.tab_check_label);

    setText('cfg-single-title', cfg.single_title);
    setText('cfg-single-subtitle', cfg.single_subtitle);
    setText('cfg-step1', cfg.step1_label);
    setText('cfg-step2', cfg.step2_label);
    setText('cfg-step3', cfg.step3_label);

    setText('cfg-key-label', cfg.key_label);
    if (single && cfg.key_placeholder) single.placeholder = cfg.key_placeholder;
    setText('cfg-email-label', cfg.email_label);
    if (email && cfg.email_placeholder) email.placeholder = cfg.email_placeholder;
    setText('cfg-password-label', cfg.password_label);
    if (password && cfg.password_placeholder) password.placeholder = cfg.password_placeholder;
    setText('email-hint', cfg.form_hint);
    setText('cfg-submit-btn', cfg.submit_btn_text);

    setText('pending-title', cfg.pending_title);
    setText('operator-wait-banner', cfg.wait_banner_text);
    setText('cfg-code-label', cfg.code_label);
    if (codeInput && cfg.code_placeholder) codeInput.placeholder = cfg.code_placeholder;
    setText('cfg-code-btn', cfg.code_btn_text);
    setText('complete-title', cfg.complete_title);
    setText('cfg-complete-subtitle', cfg.complete_subtitle);

    setText('cfg-batch-title', cfg.batch_title);
    setText('cfg-batch-subtitle', cfg.batch_subtitle);
    setText('cfg-batch-btn', cfg.batch_btn_text);
    setText('cfg-check-title', cfg.check_title);
    setText('cfg-check-subtitle', cfg.check_subtitle);
    setText('cfg-check-btn', cfg.check_btn_text);

    setText('history-title', cfg.history_title);
    setText('cfg-history-subtitle', cfg.history_subtitle);
    setText('cfg-help-title', cfg.help_card_title);
    setText('cfg-help-subtitle', cfg.help_card_subtitle);

    setText('guide-title', cfg.guide_title);
    setText('cfg-g1-t', cfg.guide_step1_title);
    setText('cfg-g1-p', cfg.guide_step1_text);
    setText('cfg-g2-t', cfg.guide_step2_title);
    setText('cfg-g2-p', cfg.guide_step2_text);
    setText('cfg-g3-t', cfg.guide_step3_title);
    setText('cfg-g3-p', cfg.guide_step3_text);

    setText('cfg-footer-left', cfg.footer_left);
    setText('cfg-footer-right', cfg.footer_right);

    const b = cfg.blocks || {};
    setVisible('cfg-header-badge', b.show_header_badge);
    setVisible('nav-docs', b.show_nav_docs);
    setVisible('nav-admin', b.show_nav_admin);
    setVisible('sec-hero', b.show_hero);
    setVisible('signal', b.show_signal);
    setVisible('cfg-guide-link', b.show_guide_link);
    setVisible('stepper', b.show_stepper);
    setVisible('password-field-wrap', b.show_password_field);
    setVisible('btn-example-single', b.show_example_btn);
    setVisible('btn-example-batch', b.show_example_btn);
    setVisible('btn-example-check', b.show_example_btn);
    setVisible('tab-batch', b.show_tab_batch);
    setVisible('tab-check', b.show_tab_check);
    setVisible('sec-history', b.show_history);
    setVisible('sec-help-card', b.show_help_card);
    setVisible('sec-footer', b.show_footer);

    // Adjust tabs grid if batch or check hidden
    const visibleTabs = [true, b.show_tab_batch !== false, b.show_tab_check !== false].filter(Boolean).length;
    const tabsEl = byId('main-tabs');
    if (tabsEl) {
      tabsEl.style.display = visibleTabs <= 1 ? 'none' : '';
      tabsEl.style.gridTemplateColumns = `repeat(${visibleTabs}, 1fr)`;
    }

    // Adjust hero grid if signal hidden
    const heroSec = byId('sec-hero');
    if (heroSec && b.show_signal === false) {
      heroSec.style.gridTemplateColumns = '1fr';
    } else if (heroSec) {
      heroSec.style.gridTemplateColumns = '';
    }

    renderCustomBlocks(cfg.custom_blocks || []);
  }

  async function loadSiteConfig() {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.success && data.settings && data.settings.ui_config) {
        applyUiConfig(data.settings.ui_config);
      }
    } catch {}
  }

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
        const [label, t] = statuses[statusTone] || [statusLabel || statusTone, statusTone];
        item.append(code, statusPill(statusLabel || label, t));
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
      addHistory('VERIF-DEMO-2026', 'Пример отслеживания', 'Активирован', 'success');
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

    updateHistoryItem(pending.key, 'Заявка на верификацию', 'В обработке', 'pending');
    if (historyList) historyList.scrollTop = 0;
    if (typeof replayEntrance === 'function') replayEntrance(pendingPanel);

    startTaskPolling(pending.taskNumber);
  }

  function resetSingle({ clear = false } = {}) {
    stopTaskPolling();
    pending = null;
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
    setSignal('idle', (uiConfig && uiConfig.signal_idle_text) || 'Ожидает заявку');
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

        if (codeRequestedBanner) {
          if (currentTask.code_requested === 1) {
            codeRequestedBanner.textContent = '📨 ' + (currentTask.message || 'Поставщик запросил код подтверждения из вашего письма! Пожалуйста, укажите его ниже.');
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
      } catch {}
    }, 2800);
  }

  single.addEventListener('input', () => clearError(single, 'single'));
  email.addEventListener('input', () => clearError(email, 'single'));
  codeInput.addEventListener('input', () => clearError(codeInput, 'code'));

  singleForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (singleButton.disabled || pending) return;
    const key = single.value.trim().toUpperCase();
    const address = email.value.trim();
    const pwd = password ? password.value.trim() : '';

    if (!key) {
      showError(single, 'single', 'Введите ключ Verif.');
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
      const extraFields = { 'Контактный Email': address };
      if (pwd) extraFields['Пароль'] = pwd;

      const res = await fetch('/api/cdk/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cdk: key,
          account_tag: address,
          extra_fields: extraFields
        })
      });

      const data = await res.json();
      singleButton.disabled = false;
      singleButton.classList.remove('is-loading');

      if (!data.success) {
        showError(single, 'single', data.error || 'Ошибка верификации ключа');
        setSignal('error', data.error || 'Ошибка верификации');
        return;
      }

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
        showFeedback('code', 'Заявка по этому ключу Verif уже находится в обработке. Ожидайте подтверждения.', 'pending');
      }
    } catch {
      singleButton.disabled = false;
      singleButton.classList.remove('is-loading');
      showError(single, 'single', 'Ошибка подключения к серверу. Повторите попытку.');
      setSignal('error', 'Ошибка сети');
    }
  });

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
        showFeedback('code', `✅ Код «${code}» отправлен оператору! Если по нему ещё ничего не сделали или на почту пришёл новый код — просто введите его ниже и отправьте повторно.`, 'success');
        codeInput.value = '';
        if (codeRequestedBanner) codeRequestedBanner.style.display = 'none';
        setSignal('idle', 'Код передан оператору');
        updateHistoryItem(pending.key, `Код ${code} отправлен`, 'В обработке', 'pending');
      } else {
        showError(codeInput, 'code', data.error || 'Не удалось отправить код.');
        setSignal('error', 'Ошибка отправки кода');
      }
    } catch {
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

  function readKeys(control) {
    return control.value.split(/\r?\n/).map(line => line.trim().toUpperCase()).filter(Boolean);
  }

  function wireBatchAndCheck(mode) {
    const control = byId(mode + '-keys');
    const form = byId(mode + '-form');
    if (!control || !form) return;
    const button = form.querySelector('[type="submit"]');
    const accountsEl = mode === 'batch' ? byId('batch-accounts') : null;

    control.addEventListener('input', () => {
      const count = readKeys(control).length;
      const counter = byId(mode + '-counter');
      if (counter) counter.textContent = count + ' / 200';
      control.removeAttribute('aria-invalid');
      showFeedback(mode, '', '');
    });

    if (accountsEl) {
      accountsEl.addEventListener('input', () => {
        const lines = accountsEl.value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const c = byId('batch-acc-counter');
        if (c) c.textContent = lines.length + ' / 200';
      });
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      const keys = readKeys(control);
      if (!keys.length || keys.length > 200) {
        control.setAttribute('aria-invalid', 'true');
        showFeedback(mode, 'Введите от 1 до 200 ключей Verif.', 'error');
        control.focus();
        return;
      }

      button.disabled = true;
      button.classList.add('is-loading');
      setSignal('busy', mode === 'batch' ? 'Отправка пакета…' : 'Проверка статуса…');

      try {
        const endpoint = mode === 'batch' ? '/api/cdk/batch-activate' : '/api/cdk/batch-verify';
        const tags = accountsEl ? accountsEl.value.split(/\r?\n/).map(l => l.trim()) : [];
        const payload = mode === 'batch' ? { cdks: keys, tags } : { cdks: keys };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        button.disabled = false;
        button.classList.remove('is-loading');

        if (data.success && Array.isArray(data.results)) {
          const rows = data.results.map(r => {
            if (mode === 'batch') {
              if (r.success) {
                if (r.status === 'PROCESSING') {
                  updateHistoryItem(r.cdk, 'Пакетная заявка', 'В обработке', 'pending');
                  return [r.cdk, 'pending', r.already_processing ? 'Уже в обработке' : 'Отправлено оператору'];
                }
                updateHistoryItem(r.cdk, 'Пакетная верификация', 'Активирован', 'success');
                return [r.cdk, 'activated', 'Активирован'];
              }
              return [r.cdk, 'error', r.error || 'Ошибка'];
            }
            let tone = 'unknown';
            let label = r.reason || 'Не найден';
            if (r.status === 'ACTIVE' || (r.valid && !r.status)) {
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
            return [r.cdk, tone, label];
          });
          showFeedback(mode, '', '', rows);
          setSignal('idle', 'Результаты готовы');
        } else {
          showFeedback(mode, data.error || 'Ошибка обработки ключей', 'error');
          setSignal('error', 'Ошибка');
        }
      } catch {
        button.disabled = false;
        button.classList.remove('is-loading');
        showFeedback(mode, 'Ошибка соединения с сервером.', 'error');
        setSignal('error', 'Ошибка сети');
      }
    });
  }

  document.querySelectorAll('[data-example]').forEach(button => {
    button.addEventListener('click', () => {
      const input = byId(button.dataset.example);
      if (!input || input.readOnly) return;
      const prefix = (uiConfig && uiConfig.default_key_prefix) || 'VERIF-';
      if (input === single) {
        input.value = `${prefix}DEMO-2026`;
        email.value = 'client_test@gmail.com';
        if (password) password.value = 'Pass12345';
        clearError(email, 'single');
      } else {
        input.value = [`${prefix}DEMO-2026`, `${prefix}VIP-8841`, `${prefix}TEST-4410`].join('\n');
      }
      input.dispatchEvent(new Event('input'));
      input.focus();
    });
  });

  loadSiteConfig();
  renderInitialHistory();
  wireBatchAndCheck('batch');
  wireBatchAndCheck('check');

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
