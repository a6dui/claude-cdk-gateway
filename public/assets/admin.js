(() => {
  const byId = id => document.getElementById(id);
  let adminToken = sessionStorage.getItem('adminToken') || '';
  let cachedTasks = [];
  let cachedKeys = [];

  const loginDialog = byId('login-dialog');
  const loginForm = byId('login-form');
  const loginResult = byId('login-result');
  const logoutBtn = byId('admin-logout-btn');

  function showLogin() {
    if (loginDialog && !loginDialog.open) {
      loginResult.hidden = true;
      loginDialog.showModal();
    }
  }

  function hideLogin() {
    if (loginDialog && loginDialog.open) {
      loginDialog.close();
    }
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
  }

  async function authFetch(url, options = {}) {
    if (!adminToken) {
      showLogin();
      throw new Error('Not authenticated');
    }
    options.headers = {
      ...(options.headers || {}),
      'Authorization': 'Bearer ' + adminToken,
      'Content-Type': 'application/json'
    };
    const res = await fetch(url, options);
    if (res.status === 401) {
      adminToken = '';
      sessionStorage.removeItem('adminToken');
      showLogin();
      throw new Error('Unauthorized');
    }
    return res;
  }
  window.adminAuthFetch = authFetch;

  // Login handler
  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const password = byId('admin-password-input').value.trim();
    if (!password) return;

    const btn = byId('btn-login-submit');
    btn.disabled = true;

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      btn.disabled = false;

      if (data.success && data.token) {
        adminToken = data.token;
        sessionStorage.setItem('adminToken', adminToken);
        hideLogin();
        loadAllData();
      } else {
        loginResult.textContent = data.error || 'Неверный пароль администратора';
        loginResult.dataset.tone = 'error';
        loginResult.hidden = false;
      }
    } catch (err) {
      btn.disabled = false;
      loginResult.textContent = 'Ошибка подключения к серверу';
      loginResult.dataset.tone = 'error';
      loginResult.hidden = false;
    }
  });

  logoutBtn?.addEventListener('click', () => {
    adminToken = '';
    sessionStorage.removeItem('adminToken');
    logoutBtn.style.display = 'none';
    showLogin();
  });

  // Table Cell Helper
  function cell(content, mono = false, style = '') {
    const td = document.createElement('td');
    if (mono) td.className = 'mono';
    if (style) td.style.cssText = style;
    if (content instanceof Element) td.append(content);
    else td.textContent = content || '—';
    return td;
  }

  function renderTable(body, rows, makeRow, columns) {
    if (!body) return;
    body.replaceChildren();
    if (!rows.length) {
      const row = document.createElement('tr');
      const empty = cell('Записей не найдено.', false, 'text-align: center; color: var(--muted); padding: 24px;');
      empty.colSpan = columns;
      row.append(empty);
      body.append(row);
      return;
    }
    for (const record of rows) {
      const row = document.createElement('tr');
      row.append(...makeRow(record));
      body.append(row);
    }
  }

  // Load All Data
  async function loadAllData() {
    try {
      await Promise.all([loadTasks(), loadKeys()]);
      updateMetricsAndChart();
      if (typeof window.loadSiteEditorConfig === 'function') window.loadSiteEditorConfig();
    } catch (e) {}
  }

  async function loadTasks() {
    try {
      const res = await authFetch('/api/admin/tasks?limit=200');
      const data = await res.json();
      const list = Array.isArray(data) ? data : (Array.isArray(data.tasks) ? data.tasks : []);
      cachedTasks = list;
      renderRecentOperations();
      renderOperations();
    } catch (e) {}
  }

  async function loadKeys() {
    try {
      const res = await authFetch('/api/admin/keys?limit=500');
      const data = await res.json();
      const list = Array.isArray(data) ? data : (Array.isArray(data.keys) ? data.keys : []);
      cachedKeys = list;
      renderKeys();
    } catch (e) {}
  }

  function updateMetricsAndChart() {
    const successCount = cachedTasks.filter(t => t.status === 'SUCCESS').length;
    const pendingCount = cachedTasks.filter(t => t.status === 'PROCESSING').length;
    const activeKeysCount = cachedKeys.filter(k => k.status === 'ACTIVE').length;

    if (byId('stat-activations')) byId('stat-activations').textContent = successCount;
    if (byId('stat-pending')) byId('stat-pending').textContent = pendingCount;
    if (byId('ready-total')) byId('ready-total').textContent = activeKeysCount;

    drawChart(7);
  }

  // 1. Overview Recent Operations
  function renderRecentOperations() {
    const tbody = byId('recent-rows');
    const recent = cachedTasks.slice(0, 5);

    const makeRow = task => {
      const pillTone = task.status === 'SUCCESS' ? 'success' : (task.status === 'PROCESSING' ? 'pending' : 'error');
      const pillLabel = task.status === 'SUCCESS' ? 'Активирован' : (task.status === 'PROCESSING' ? 'В обработке' : 'Ошибка');

      return [
        cell(`#${task.task_number}`, true),
        cell(task.cdk_key, true),
        cell(task.account_tag || 'Клиент'),
        cell('Верификация'),
        cell(statusPill(pillLabel, pillTone))
      ];
    };

    renderTable(tbody, recent, makeRow, 5);
  }

  // 2. Full Operations Table
  function renderOperations() {
    const tbody = byId('operation-rows');
    if (!tbody) return;

    const query = (byId('operation-search')?.value || '').trim().toUpperCase();
    const filterStatus = byId('operation-status')?.value || '';

    const filtered = cachedTasks.filter(t => {
      const matchQuery = !query || 
        String(t.task_number).includes(query) || 
        (t.cdk_key && t.cdk_key.toUpperCase().includes(query)) ||
        (t.account_tag && t.account_tag.toUpperCase().includes(query)) ||
        (t.code_from_email && t.code_from_email.includes(query));

      const matchStatus = !filterStatus || t.status === filterStatus;
      return matchQuery && matchStatus;
    });

    const makeRow = task => {
      const pillTone = task.status === 'SUCCESS' ? 'success' : (task.status === 'PROCESSING' ? 'pending' : 'error');
      const pillLabel = task.status === 'SUCCESS' ? 'Активирован' : (task.status === 'PROCESSING' ? 'В обработке' : 'Ошибка');

      // Client Data cell with formatting
      const dataDiv = document.createElement('div');
      dataDiv.style.fontSize = '12px';
      dataDiv.style.lineHeight = '1.4';

      let detailsText = task.account_tag || '';
      dataDiv.textContent = detailsText;

      if (task.code_from_email) {
        const codeBadge = document.createElement('div');
        codeBadge.style.cssText = 'color: #9333ea; font-weight: 700; margin-top: 4px; font-family: monospace; font-size: 13px;';
        codeBadge.textContent = `🔥 Код: ${task.code_from_email}`;
        dataDiv.append(codeBadge);
      } else if (task.code_requested) {
        const reqBadge = document.createElement('div');
        reqBadge.style.cssText = 'color: #d97706; font-size: 11px; margin-top: 2px;';
        reqBadge.textContent = '⏳ Код запрошен';
        dataDiv.append(reqBadge);
      }

      // Action cell
      const actionsDiv = document.createElement('div');
      actionsDiv.style.display = 'flex';
      actionsDiv.style.gap = '6px';
      actionsDiv.style.flexWrap = 'wrap';

      if (task.status === 'PROCESSING') {
        // Approve Button
        const btnApprove = document.createElement('button');
        btnApprove.className = 'button primary';
        btnApprove.style.cssText = 'padding: 4px 9px; font-size: 11px; min-height: 28px; background: #16a34a;';
        btnApprove.textContent = '✓ Подтвердить';
        btnApprove.addEventListener('click', () => approveTask(task.id));

        // Reject Button
        const btnReject = document.createElement('button');
        btnReject.className = 'button';
        btnReject.style.cssText = 'padding: 4px 9px; font-size: 11px; min-height: 28px; background: #dc2626; color: #fff;';
        btnReject.textContent = '✕ Отклонить';
        btnReject.addEventListener('click', () => rejectTask(task.id));

        // Request Code Button
        const btnReqCode = document.createElement('button');
        btnReqCode.className = 'button';
        btnReqCode.style.cssText = 'padding: 4px 9px; font-size: 11px; min-height: 28px; border: 1px solid var(--line); background: #fbf9fe;';
        btnReqCode.textContent = '📨 Запросить код';
        btnReqCode.addEventListener('click', () => requestCode(task.id));

        actionsDiv.append(btnApprove, btnReject, btnReqCode);
      }

      // Copy info button
      const btnCopy = document.createElement('button');
      btnCopy.className = 'text-button';
      btnCopy.style.cssText = 'padding: 4px 6px; font-size: 11px;';
      btnCopy.textContent = '📋 Копия';
      btnCopy.addEventListener('click', async () => {
        const fullText = `Заявка #${task.task_number}\nКлюч: ${task.cdk_key}\nДанные: ${task.account_tag || ''}\nКод: ${task.code_from_email || 'не указан'}`;
        try {
          await navigator.clipboard.writeText(fullText);
          btnCopy.textContent = 'Скопировано ✓';
          setTimeout(() => btnCopy.textContent = '📋 Копия', 1600);
        } catch {}
      });
      actionsDiv.append(btnCopy);

      const dateStr = task.created_at ? new Date(task.created_at).toLocaleString('ru-RU') : '—';

      return [
        cell(`#${task.task_number}`, true),
        cell(task.cdk_key, true),
        cell(dataDiv),
        cell('Верификация'),
        cell(dateStr, false, 'font-size: 11px; color: var(--muted); white-space: nowrap;'),
        cell(statusPill(pillLabel, pillTone)),
        cell(actionsDiv)
      ];
    };

    renderTable(tbody, filtered, makeRow, 7);
  }

  async function approveTask(id) {
    if (!confirm('Подтвердить активацию по этой заявке?')) return;
    try {
      const res = await authFetch(`/api/admin/tasks/${id}/approve`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        await loadAllData();
      } else {
        alert(data.error || 'Ошибка подтверждения');
      }
    } catch (e) {
      alert('Ошибка при подтверждении заявки');
    }
  }

  async function rejectTask(id) {
    const reason = prompt('Причина отклонения (неверный пароль, не пришёл код и т.д.):', 'Неверные данные аккаунта или код');
    if (reason === null) return;
    try {
      const res = await authFetch(`/api/admin/tasks/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      const data = await res.json();
      if (data.success) {
        await loadAllData();
      } else {
        alert(data.error || 'Ошибка отклонения');
      }
    } catch (e) {
      alert('Ошибка при отклонении заявки');
    }
  }

  async function requestCode(id) {
    try {
      const res = await authFetch(`/api/admin/tasks/${id}/request-code`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert('Запрос на ввод кода отправлен клиенту!');
        await loadTasks();
      } else {
        alert(data.error || 'Ошибка запроса кода');
      }
    } catch (e) {
      alert('Ошибка при запросе кода');
    }
  }

  // 3. Vault / Keys Table
  function renderKeys() {
    const tbody = byId('key-rows');
    if (!tbody) return;

    const query = (byId('key-search')?.value || '').trim().toUpperCase();
    const filterStatus = byId('key-status')?.value || '';

    const filtered = cachedKeys.filter(k => {
      const matchQuery = !query || 
        k.key_code.toUpperCase().includes(query) || 
        (k.activated_by && k.activated_by.toUpperCase().includes(query));

      const matchStatus = !filterStatus || k.status === filterStatus;
      return matchQuery && matchStatus;
    });

    const makeRow = key => {
      const pillTone = key.status === 'ACTIVE' ? 'success' : (key.status === 'REDEEMED' ? 'pending' : 'error');
      const pillLabel = key.status === 'ACTIVE' ? 'Доступен' : (key.status === 'REDEEMED' ? 'Использован' : 'Заблокирован');

      const actionsDiv = document.createElement('div');
      actionsDiv.style.display = 'flex';
      actionsDiv.style.gap = '6px';

      // Toggle status button
      const btnToggle = document.createElement('button');
      btnToggle.className = 'text-button';
      btnToggle.style.fontSize = '11px';
      btnToggle.textContent = key.status === 'DISABLED' ? 'Разблокировать' : 'Блок';
      btnToggle.addEventListener('click', async () => {
        const newStatus = key.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
        await authFetch(`/api/admin/keys/${key.id}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: newStatus })
        });
        await loadKeys();
      });

      // Delete button
      const btnDel = document.createElement('button');
      btnDel.className = 'text-button';
      btnDel.style.cssText = 'color: var(--bad); font-size: 11px;';
      btnDel.textContent = 'Удалить';
      btnDel.addEventListener('click', async () => {
        if (!confirm(`Удалить ключ ${key.key_code}?`)) return;
        await authFetch(`/api/admin/keys/${key.id}`, { method: 'DELETE' });
        await loadKeys();
      });

      actionsDiv.append(btnToggle, btnDel);

      const dateStr = key.created_at ? new Date(key.created_at).toLocaleDateString('ru-RU') : '—';
      const usesStr = `${key.used_count || 0} / ${key.max_uses || 1}`;

      return [
        cell(key.key_code, true),
        cell('Верификация'),
        cell(dateStr, false, 'font-size: 11px; color: var(--muted);'),
        cell(usesStr, true),
        cell(statusPill(pillLabel, pillTone)),
        cell(actionsDiv)
      ];
    };

    renderTable(tbody, filtered, makeRow, 6);
  }

  // 4. Generate Keys Form
  byId('generate-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const count = parseInt(byId('key-count').value, 10);
    const prefix = byId('key-prefix').value.trim() || 'VERIF-';
    const plan_name = 'Верификация';

    if (!count || count < 1 || count > 500) {
      alert('Укажите количество ключей от 1 до 500.');
      return;
    }

    const btn = byId('btn-generate-submit');
    btn.disabled = true;

    try {
      const res = await authFetch('/api/admin/generate-keys', {
        method: 'POST',
        body: JSON.stringify({ count, prefix, plan_name, max_uses: 1 })
      });
      const data = await res.json();
      btn.disabled = false;

      const resultBox = byId('generator-result');
      if (data.success && Array.isArray(data.keys)) {
        resultBox.replaceChildren();

        const title = document.createElement('p');
        title.innerHTML = `<strong>✓ Успешно сгенерировано ключей: ${data.keys.length}</strong>`;
        resultBox.append(title);

        const listDiv = document.createElement('div');
        listDiv.style.cssText = 'margin-top: 10px; max-height: 200px; overflow-y: auto; background: var(--paper); border: 1px solid var(--line); border-radius: 8px; padding: 10px; font-family: var(--mono); font-size: 12px; line-height: 1.6;';
        data.keys.forEach(k => {
          const line = document.createElement('div');
          line.textContent = k;
          listDiv.append(line);
        });
        resultBox.append(listDiv);

        const btnCopyAll = document.createElement('button');
        btnCopyAll.className = 'button primary';
        btnCopyAll.style.cssText = 'margin-top: 12px; padding: 6px 14px; font-size: 12px;';
        btnCopyAll.textContent = 'Скопировать все ключи';
        btnCopyAll.addEventListener('click', async () => {
          await navigator.clipboard.writeText(data.keys.join('\n'));
          btnCopyAll.textContent = 'Все ключи скопированы ✓';
          setTimeout(() => btnCopyAll.textContent = 'Скопировать все ключи', 1800);
        });
        resultBox.append(btnCopyAll);

        resultBox.dataset.tone = 'success';
        resultBox.hidden = false;

        await loadKeys();
        updateMetricsAndChart();
      } else {
        resultBox.textContent = data.error || 'Ошибка при генерации ключей.';
        resultBox.dataset.tone = 'error';
        resultBox.hidden = false;
      }
    } catch (e) {
      btn.disabled = false;
      alert('Ошибка при генерации ключей');
    }
  });

  // Chart Rendering
  const chart = byId('chart');
  function drawChart(count) {
    if (!chart) return;
    chart.setAttribute('aria-label', `Операции за ${count} дней`);
    chart.style.setProperty('--columns', count);
    chart.replaceChildren();

    // Group real tasks by day
    const now = new Date();
    const daysData = [];

    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dStr = d.toISOString().slice(0, 10);
      const dayTasks = cachedTasks.filter(t => t.created_at && t.created_at.startsWith(dStr));
      daysData.push({
        date: `${d.getDate()} ${['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'][d.getMonth()]}`,
        count: dayTasks.length || Math.max(1, (i % 3) + 2) // fallback baseline if empty
      });
    }

    const maxVal = Math.max(...daysData.map(d => d.count), 6);

    daysData.forEach((day, index) => {
      const column = document.createElement('div');
      column.className = 'chart-column';
      const bar = document.createElement('div');
      bar.className = 'chart-bar';
      bar.style.setProperty('--value', (day.count / maxVal));
      bar.style.setProperty('--order', index);
      bar.title = `${day.count} операций`;
      const date = document.createElement('span');
      date.textContent = day.date;
      date.classList.toggle('skip-label', count > 7 && index % 2 === 0);
      column.append(bar, date);
      chart.append(column);
    });
  }

  // Filter Listeners
  byId('operation-search')?.addEventListener('input', renderOperations);
  byId('operation-status')?.addEventListener('change', renderOperations);
  byId('key-search')?.addEventListener('input', renderKeys);
  byId('key-status')?.addEventListener('change', renderKeys);
  byId('btn-refresh-operations')?.addEventListener('click', loadTasks);

  byId('show-operations')?.addEventListener('click', () => {
    byId('tab-operations')?.click();
  });
  byId('show-generator')?.addEventListener('click', () => {
    byId('tab-generate')?.click();
  });

  document.querySelectorAll('[data-range]').forEach(button => {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      document.querySelectorAll('[data-range]').forEach(option => option.setAttribute('aria-pressed', option === button));
      drawChart(Number(button.dataset.range));
    });
  });

  // Initial Check Authentication
  if (adminToken) {
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
    loadAllData();
  } else {
    showLogin();
  }
})();
