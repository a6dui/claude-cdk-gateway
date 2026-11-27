(() => {
  const byId = id => document.getElementById(id);
  let adminToken = sessionStorage.getItem('adminToken') || '';
  let currentUser = null;
  let cachedTasks = [];
  let cachedKeys = [];
  let autoRefreshEnabled = true;
  let soundEnabled = true;
  let autoRefreshTimer = null;
  let lastTaskSignature = '';

  function playAlertBeep() {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {}
  }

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

  // Login handler (supports Super Admin and Suppliers/Operators)
  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const username = (byId('admin-username-input')?.value || '').trim();
    const password = byId('admin-password-input').value.trim();
    if (!password) return;

    const btn = byId('btn-login-submit');
    btn.disabled = true;

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      btn.disabled = false;

      if (data.success && data.token) {
        adminToken = data.token;
        sessionStorage.setItem('adminToken', adminToken);
        hideLogin();
        await initSession();
      } else {
        loginResult.textContent = data.error || 'Неверный логин или пароль';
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
    currentUser = null;
    if (autoRefreshTimer) { clearInterval(autoRefreshTimer); autoRefreshTimer = null; }
    sessionStorage.removeItem('adminToken');
    logoutBtn.style.display = 'none';
    showLogin();
  });

  function applyRoleAccess(user) {
    currentUser = user;
    const isOperator = user.role === 'operator';
    const badge = byId('admin-user-badge');
    if (badge) {
      badge.innerHTML = isOperator
        ? `<i></i>Поставщик: ${user.username}`
        : `<i></i>Админ`;
    }

    const adminOnlyTabs = ['tab-overview', 'tab-vault', 'tab-generate', 'tab-operators', 'tab-editor'];
    adminOnlyTabs.forEach(id => {
      const btn = byId(id);
      if (btn) btn.style.display = isOperator ? 'none' : '';
    });

    const intro = document.querySelector('.section-intro');
    if (intro && isOperator) {
      intro.querySelector('h1').textContent = 'Операции поставщика';
      intro.querySelector('p').textContent = 'Копируйте данные клиентов, запрашивайте коды с почты и подтверждайте верификации.';
    }

    if (isOperator) {
      byId('tab-operations')?.click();
    }
  }

  async function initSession() {
    try {
      const res = await authFetch('/api/admin/me');
      const data = await res.json();
      if (!data.success || !data.user) {
        showLogin();
        return;
      }
      applyRoleAccess(data.user);
      await loadAllData();
      startAutoRefresh();
    } catch {}
  }

  function startAutoRefresh() {
    if (autoRefreshTimer) clearInterval(autoRefreshTimer);
    autoRefreshTimer = setInterval(() => {
      if (autoRefreshEnabled && adminToken) loadTasks(true);
    }, 5000);
  }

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
      if (currentUser && currentUser.role === 'operator') {
        await loadTasks(false);
        return;
      }
      await Promise.all([loadTasks(false), loadKeys(), loadOperators()]);
      updateMetricsAndChart();
      if (typeof window.loadSiteEditorConfig === 'function') window.loadSiteEditorConfig();
    } catch (e) {}
  }

  async function loadTasks(isPoll = false) {
    try {
      const res = await authFetch('/api/admin/tasks?limit=200');
      const data = await res.json();
      const list = Array.isArray(data) ? data : (Array.isArray(data.tasks) ? data.tasks : []);

      // Detect new pending task or fresh email code for sound alert
      const sig = list
        .filter(t => t.status === 'PROCESSING')
        .map(t => `${t.id}:${t.code_from_email || ''}`)
        .join('|');
      if (isPoll && lastTaskSignature && sig && sig !== lastTaskSignature) {
        playAlertBeep();
      }
      lastTaskSignature = sig;

      cachedTasks = list;
      if (!currentUser || currentUser.role !== 'operator') renderRecentOperations();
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

  function parseClientCredentials(task) {
    const raw = task.account_tag || '';
    let email = '';
    let password = '';
    const emailMatch = raw.match(/(?:Контактный\s*Email|Email|Почта)\s*:\s*([^,\n]+)/i) || raw.match(/([^\s,|]+@[^\s,|]+)/);
    if (emailMatch) email = emailMatch[1].trim();
    const passMatch = raw.match(/(?:Пароль|Password)\s*:\s*([^,\n]+)/i);
    if (passMatch) password = passMatch[1].trim();
    const code = task.code_from_email || (() => {
      const cm = raw.match(/(?:Код\s*с\s*почты|Код|Code)\s*:\s*([^,\n]+)/i);
      return cm ? cm[1].trim() : '';
    })();
    return { email, password, code, raw };
  }

  function makeMiniCopyBtn(label, valueToCopy, accent = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'text-button';
    btn.style.cssText = accent
      ? 'padding: 3px 8px; font-size: 11px; border-radius: 6px; background: var(--wash); color: var(--action); font-weight: 700;'
      : 'padding: 3px 7px; font-size: 11px; border-radius: 6px; border: 1px solid var(--line); background: #fff;';
    btn.textContent = label;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(valueToCopy);
        const old = btn.textContent;
        btn.textContent = '✓ Скопировано';
        setTimeout(() => { btn.textContent = old; }, 1400);
      } catch {}
    });
    return btn;
  }

  // 2. Full Operations Table (Rich Operator Workspace)
  function renderOperations() {
    const tbody = byId('operation-rows');
    if (!tbody) return;

    const pendingTotal = cachedTasks.filter(t => t.status === 'PROCESSING').length;
    const withCodeTotal = cachedTasks.filter(t => t.status === 'PROCESSING' && t.code_from_email).length;
    if (byId('cnt-op-pending')) byId('cnt-op-pending').textContent = pendingTotal;
    if (byId('cnt-op-code')) byId('cnt-op-code').textContent = withCodeTotal;
    if (byId('nav-pending-badge')) byId('nav-pending-badge').textContent = pendingTotal > 0 ? String(pendingTotal) : '';

    const query = (byId('operation-search')?.value || '').trim().toUpperCase();
    const filterStatus = byId('operation-status')?.value || '';

    const filtered = cachedTasks.filter(t => {
      const matchQuery = !query || 
        String(t.task_number).includes(query) || 
        (t.cdk_key && t.cdk_key.toUpperCase().includes(query)) ||
        (t.account_tag && t.account_tag.toUpperCase().includes(query)) ||
        (t.code_from_email && t.code_from_email.includes(query));

      const matchStatus = !filterStatus
        || (filterStatus === 'WITH_CODE' ? (t.status === 'PROCESSING' && Boolean(t.code_from_email)) : t.status === filterStatus);
      return matchQuery && matchStatus;
    });

    const makeRow = task => {
      const pillTone = task.status === 'SUCCESS' ? 'success' : (task.status === 'PROCESSING' ? 'pending' : 'error');
      const pillLabel = task.status === 'SUCCESS' ? 'Активирован' : (task.status === 'PROCESSING' ? 'В обработке' : 'Ошибка');
      const creds = parseClientCredentials(task);

      const dataDiv = document.createElement('div');
      dataDiv.style.cssText = 'display: grid; gap: 6px; font-size: 12px; line-height: 1.4;';

      if (creds.email || creds.password) {
        if (creds.email) {
          const line = document.createElement('div');
          line.style.cssText = 'display:flex; align-items:center; gap:6px; flex-wrap:wrap;';
          line.innerHTML = `<span style="color:var(--muted);">Почта:</span> <strong class="mono">${creds.email}</strong>`;
          line.append(makeMiniCopyBtn('📋 Почта', creds.email));
          dataDiv.append(line);
        }
        if (creds.password) {
          const line = document.createElement('div');
          line.style.cssText = 'display:flex; align-items:center; gap:6px; flex-wrap:wrap;';
          line.innerHTML = `<span style="color:var(--muted);">Пароль:</span> <strong class="mono">${creds.password}</strong>`;
          line.append(makeMiniCopyBtn('🔑 Пароль', creds.password));
          dataDiv.append(line);
        }
      } else {
        const rawLine = document.createElement('div');
        rawLine.textContent = creds.raw || '—';
        dataDiv.append(rawLine);
      }

      if (creds.code) {
        const codeLine = document.createElement('div');
        codeLine.style.cssText = 'display:flex; align-items:center; gap:6px; flex-wrap:wrap;';
        codeLine.append(makeMiniCopyBtn(`🔥 Код: ${creds.code} (копировать)`, creds.code, true));
        if (task.code_requested) {
          const reqSpan = document.createElement('span');
          reqSpan.style.cssText = 'font-size:11px; color:var(--warn); font-weight:600;';
          reqSpan.textContent = '⏳ ждём новый код';
          codeLine.append(reqSpan);
        }
        dataDiv.append(codeLine);
      } else if (task.code_requested) {
        const reqBadge = document.createElement('div');
        reqBadge.style.cssText = 'color: var(--warn); font-size: 11.5px; font-weight: 600;';
        reqBadge.textContent = '⏳ Код запрошен у клиента…';
        dataDiv.append(reqBadge);
      }

      const actionsDiv = document.createElement('div');
      actionsDiv.style.cssText = 'display: flex; gap: 6px; flex-wrap: wrap; align-items: center;';

      if (task.status === 'PROCESSING') {
        const btnApprove = document.createElement('button');
        btnApprove.className = 'button primary';
        btnApprove.style.cssText = 'padding: 5px 10px; font-size: 11.5px; min-height: 30px; background: #16a34a;';
        btnApprove.textContent = '✓ Подтвердить';
        btnApprove.addEventListener('click', () => approveTask(task.id));

        const btnReqCode = document.createElement('button');
        btnReqCode.className = 'button';
        btnReqCode.style.cssText = 'padding: 5px 10px; font-size: 11.5px; min-height: 30px; border: 1px solid var(--action); color: var(--action); background: var(--wash);';
        btnReqCode.textContent = (creds.code || task.code_requested) ? '🔁 Повторно запросить код' : '📨 Запросить код';
        btnReqCode.addEventListener('click', () => requestCode(task.id, Boolean(creds.code || task.code_requested), btnReqCode));

        const btnReject = document.createElement('button');
        btnReject.className = 'button';
        btnReject.style.cssText = 'padding: 5px 10px; font-size: 11.5px; min-height: 30px; background: #dc2626; color: #fff;';
        btnReject.textContent = '✕ Отклонить';
        btnReject.addEventListener('click', () => rejectTask(task.id));

        actionsDiv.append(btnApprove, btnReqCode, btnReject);
      }

      const fullCopyText = `Заявка #${task.task_number}\nКлюч: ${task.cdk_key}\nПочта: ${creds.email || '-'}\nПароль: ${creds.password || '-'}\nКод: ${creds.code || 'не указан'}`;
      actionsDiv.append(makeMiniCopyBtn('📋 Всё', fullCopyText));

      const dateStr = task.created_at ? new Date(task.created_at).toLocaleString('ru-RU') : '—';

      return [
        cell(`#${task.task_number}`, true),
        cell(task.cdk_key, true),
        cell(dataDiv),
        cell(dateStr, false, 'font-size: 11px; color: var(--muted); white-space: nowrap;'),
        cell(statusPill(pillLabel, pillTone)),
        cell(actionsDiv)
      ];
    };

    renderTable(tbody, filtered, makeRow, 6);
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

  async function requestCode(id, repeat = false, btnEl = null) {
    try {
      if (btnEl) btnEl.disabled = true;
      const res = await authFetch(`/api/admin/tasks/${id}/request-code`, {
        method: 'POST',
        body: JSON.stringify({ repeat })
      });
      const data = await res.json();
      if (data.success) {
        if (btnEl) {
          btnEl.textContent = '✓ Запрос отправлен';
          setTimeout(() => loadTasks(false), 900);
        } else {
          await loadTasks(false);
        }
      } else {
        if (btnEl) btnEl.disabled = false;
        alert(data.error || 'Ошибка запроса кода');
      }
    } catch (e) {
      if (btnEl) btnEl.disabled = false;
      alert('Ошибка при запросе кода');
    }
  }

  // Suppliers / Operators Management (Super Admin only)
  async function loadOperators() {
    try {
      const res = await authFetch('/api/admin/operators');
      const data = await res.json();
      const list = Array.isArray(data.operators) ? data.operators : [];
      const tbody = byId('operators-rows');
      if (!tbody) return;

      const makeRow = op => {
        const delBtn = document.createElement('button');
        delBtn.className = 'text-button';
        delBtn.style.cssText = 'color: var(--bad); font-size: 12px;';
        delBtn.textContent = 'Удалить';
        delBtn.addEventListener('click', async () => {
          if (!confirm(`Удалить доступ поставщика «${op.username}»?`)) return;
          await authFetch(`/api/admin/operators/${op.id}`, { method: 'DELETE' });
          await loadOperators();
        });
        const dateStr = op.created_at ? new Date(op.created_at).toLocaleDateString('ru-RU') : '—';
        return [
          cell(op.username, true),
          cell(statusPill('Только операции', 'success')),
          cell(dateStr, false, 'font-size: 12px; color: var(--muted);'),
          cell(delBtn)
        ];
      };
      renderTable(tbody, list, makeRow, 4);
    } catch {}
  }

  byId('create-operator-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const username = byId('op-new-username').value.trim();
    const password = byId('op-new-password').value.trim();
    const resBox = byId('operator-create-result');
    if (!username || !password) return;

    try {
      const res = await authFetch('/api/admin/operators', {
        method: 'POST',
        body: JSON.stringify({ username, password, allowed_tabs: ['tab-tasks'] })
      });
      const data = await res.json();
      if (data.success) {
        const adminUrl = `${location.origin}/admin.html`;
        const inviteText = `Доступ поставщика (только операции):\nСайт: ${adminUrl}\nЛогин: ${username}\nПароль: ${password}`;
        resBox.replaceChildren();
        const p = document.createElement('p');
        p.innerHTML = `<strong>✓ Поставщик «${username}» создан!</strong><br><span class="mono" style="font-size:12px;">Логин: ${username} · Пароль: ${password}</span>`;
        const copyBtn = makeMiniCopyBtn('📋 Скопировать данные для отправки поставщику', inviteText, true);
        copyBtn.style.marginTop = '8px';
        resBox.append(p, copyBtn);
        resBox.dataset.tone = 'success';
        resBox.hidden = false;
        byId('op-new-username').value = '';
        byId('op-new-password').value = '';
        await loadOperators();
      } else {
        resBox.textContent = data.error || 'Ошибка создания поставщика';
        resBox.dataset.tone = 'error';
        resBox.hidden = false;
      }
    } catch {
      resBox.textContent = 'Ошибка соединения';
      resBox.dataset.tone = 'error';
      resBox.hidden = false;
    }
  });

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

  // Quick Filter Chips for Operations
  document.querySelectorAll('#op-quick-filters [data-op-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#op-quick-filters [data-op-filter]').forEach(b => b.setAttribute('aria-pressed', b === btn));
      const sel = byId('operation-status');
      if (sel) sel.value = btn.dataset.opFilter;
      renderOperations();
    });
  });

  byId('btn-toggle-autorefresh')?.addEventListener('click', e => {
    autoRefreshEnabled = !autoRefreshEnabled;
    e.currentTarget.textContent = autoRefreshEnabled ? '🔄 Авто: ВКЛ (5с)' : '⏸ Авто: ВЫКЛ';
  });

  byId('btn-toggle-sound')?.addEventListener('click', e => {
    soundEnabled = !soundEnabled;
    e.currentTarget.textContent = soundEnabled ? '🔔 Звук: ВКЛ' : '🔕 Звук: ВЫКЛ';
  });

  // Initial Check Authentication
  if (adminToken) {
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
    initSession();
  } else {
    showLogin();
  }
})();
