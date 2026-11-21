// Admin Panel Logic
let adminToken = localStorage.getItem('claude_admin_token') || '';
let currentUser = { username: 'admin', role: 'superadmin', allowed_tabs: ['all'] };
let currentInstructionList = [];

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${type === 'success' ? '✓' : '⚠️'}</span> <span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Fetch wrapper with auth header
async function adminFetch(url, options = {}) {
  options.headers = options.headers || {};
  options.headers['Authorization'] = `Bearer ${adminToken}`;
  const res = await fetch(url, options);
  if (res.status === 401) {
    logout();
    throw new Error('Unauthorized');
  }
  return res.json();
}

// Tab switcher
function switchTab(tabId) {
  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    if (btn.getAttribute('data-tab') === tabId) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  document.querySelectorAll('.admin-tab-pane').forEach(pane => {
    if (pane.id === tabId) {
      pane.classList.add('active');
    } else {
      pane.classList.remove('active');
    }
  });

  if (tabId === 'tab-overview') loadStats();
  if (tabId === 'tab-tasks') loadAdminTasks();
  if (tabId === 'tab-keys') loadKeys();
  if (tabId === 'tab-operators') loadOperators();
  if (tabId === 'tab-builder') loadBuilder();
  if (tabId === 'tab-settings') loadSettingsEditor();
  if (tabId === 'tab-resellers') loadResellers();
}

// Login
async function handleLogin() {
  const username = document.getElementById('admin-user-input').value.trim();
  const pass = document.getElementById('admin-pass-input').value;
  if (!pass) return;

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: pass })
    });
    const data = await res.json();

    if (data.success && data.token) {
      adminToken = data.token;
      currentUser = {
        username: data.username || 'admin',
        role: data.role || 'superadmin',
        allowed_tabs: data.allowed_tabs || ['all']
      };
      localStorage.setItem('claude_admin_token', adminToken);
      localStorage.setItem('claude_admin_user', JSON.stringify(currentUser));
      showDashboard();
      showToast(`Добро пожаловать, ${currentUser.username}!`, 'success');
    } else {
      showToast(data.error || 'Неверный логин или пароль', 'error');
    }
  } catch (err) {
    showToast('Ошибка авторизации', 'error');
  }
}

function logout() {
  adminToken = '';
  localStorage.removeItem('claude_admin_token');
  localStorage.removeItem('claude_admin_user');
  document.getElementById('admin-login-screen').style.display = 'block';
  document.getElementById('admin-dashboard').style.display = 'none';
  document.getElementById('btn-admin-logout').style.display = 'none';
}

async function showDashboard() {
  document.getElementById('admin-login-screen').style.display = 'none';
  document.getElementById('admin-dashboard').style.display = 'block';
  document.getElementById('btn-admin-logout').style.display = 'block';

  // Fetch current user details
  try {
    const me = await adminFetch('/api/admin/me');
    if (me.success && me.user) {
      currentUser = me.user;
      localStorage.setItem('claude_admin_user', JSON.stringify(currentUser));
    }
  } catch(e) {}

  // Update UI with user info
  const nameEl = document.getElementById('current-user-name');
  const roleBadge = document.getElementById('current-user-role-badge');
  const permNote = document.getElementById('user-permissions-note');

  if (nameEl) nameEl.textContent = currentUser.username;
  if (roleBadge) {
    if (currentUser.role === 'superadmin') {
      roleBadge.textContent = '👑 Главный Администратор';
      roleBadge.className = 'badge badge-active';
      if (permNote) permNote.textContent = 'Полный доступ ко всем разделам';
    } else {
      roleBadge.textContent = '🛡️ Оператор';
      roleBadge.className = 'badge badge-redeemed';
      if (permNote) permNote.textContent = 'Ограниченный доступ к разрешённым разделам';
    }
  }

  // Role-Based Tabs Visibility
  const isSuper = currentUser.role === 'superadmin';
  const allowed = Array.isArray(currentUser.allowed_tabs) ? currentUser.allowed_tabs : ['all'];

  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    const tabName = btn.getAttribute('data-tab');
    if (isSuper || allowed.includes('all') || allowed.includes(tabName)) {
      btn.style.display = 'inline-flex';
    } else {
      btn.style.display = 'none';
    }
  });

  // Pick first visible tab
  let firstVisibleTab = 'tab-overview';
  if (!isSuper) {
    if (allowed.includes('tab-tasks')) firstVisibleTab = 'tab-tasks';
    else if (allowed.length > 0 && allowed[0] !== 'all') firstVisibleTab = allowed[0];
  }

  switchTab(firstVisibleTab);
  loadPendingTasksBadge();
}

// Check session on load
async function checkAuth() {
  if (!adminToken) {
    logout();
    return;
  }
  try {
    const data = await adminFetch('/api/admin/me');
    if (data.success && data.user) {
      currentUser = data.user;
      showDashboard();
    } else {
      logout();
    }
  } catch {
    logout();
  }
}

// Badge for pending tasks count
async function loadPendingTasksBadge() {
  try {
    const data = await adminFetch('/api/admin/tasks?status=PROCESSING');
    const badge = document.getElementById('pending-tasks-badge');
    if (badge && data.success && data.tasks) {
      const count = data.tasks.length;
      badge.textContent = count;
      badge.style.display = count > 0 ? 'inline-block' : 'none';
    }
  } catch(e) {}
}

// ----------------------------------------------------
// TAB: TASKS QUEUE (Очередь активаций)
// ----------------------------------------------------
async function loadAdminTasks() {
  const status = document.getElementById('tasks-filter-status')?.value || '';
  const search = document.getElementById('tasks-search')?.value.trim() || '';
  const tbody = document.getElementById('tasks-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 24px; color: var(--text-dim);">Загрузка очереди...</td></tr>`;

  try {
    const url = `/api/admin/tasks?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`;
    const data = await adminFetch(url);

    if (data.success && data.tasks) {
      renderAdminTasksTable(data.tasks);
      loadPendingTasksBadge();
    } else {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: #ef4444; padding: 20px;">Ошибка загрузки задач</td></tr>`;
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: #ef4444; padding: 20px;">Ошибка связи с сервером</td></tr>`;
  }
}

function copyDecodedText(encodedStr) {
  try {
    const text = decodeURIComponent(encodedStr);
    copyText(text);
  } catch {
    copyText(encodedStr);
  }
}

function formatAdminAccountData(raw, task = null) {
  if (!raw && (!task || !task.code_from_email)) return '<span style="color: var(--text-dim);">—</span>';
  
  const hasCodeInTask = task && task.code_from_email;
  const isCodeRequested = task && task.code_requested;

  if (raw && raw.includes(':')) {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
    let codeFieldRendered = false;

    const rowsHtml = parts.map(p => {
      const idx = p.indexOf(':');
      if (idx !== -1) {
        const k = p.substring(0, idx).trim();
        const v = p.substring(idx + 1).trim();
        const isCodeField = /код|code/i.test(k);

        if (isCodeField) {
          codeFieldRendered = true;
          const codeVal = (task && task.code_from_email) ? task.code_from_email : v;
          if (codeVal && codeVal !== '—') {
            const escapedVal = encodeURIComponent(codeVal);
            return `
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(34, 197, 94, 0.15); border: 1px solid rgba(34, 197, 94, 0.4); border-radius: 4px; padding: 4px 8px; margin-bottom: 4px;">
                <span style="font-size: 0.74rem; color: #34d399; font-weight: 700; white-space: nowrap;">🔥 ${k}:</span>
                <span style="font-family: monospace; font-size: 0.92rem; color: #fff; font-weight: 800; word-break: break-all; margin: 0 6px;">${codeVal}</span>
                <button class="btn-task-del" style="padding: 2px 7px; font-size: 0.68rem; color: #34d399; border-color: rgba(52, 211, 153, 0.4);" onclick="copyDecodedText('${escapedVal}')" title="Скопировать код">Копия</button>
              </div>
            `;
          } else {
            return `
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(251, 191, 36, 0.08); border: 1px solid rgba(251, 191, 36, 0.3); border-radius: 4px; padding: 4px 8px; margin-bottom: 4px;">
                <span style="font-size: 0.74rem; color: #fbbf24;">⏳ ${k}: не введён</span>
                ${isCodeRequested 
                  ? '<span style="font-size: 0.72rem; color: #60a5fa; font-weight: 700;">📨 Запрос отправлен</span>' 
                  : `<button class="btn-task-del" style="padding: 2px 8px; font-size: 0.68rem; color: #fbbf24; border-color: rgba(251, 191, 36, 0.4);" onclick="requestCodeFromClient(${task ? task.id : 0})">📨 Запросить код</button>`}
              </div>
            `;
          }
        }

        const escapedVal = encodeURIComponent(v);
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 4px; padding: 4px 8px; margin-bottom: 4px;">
            <span style="font-size: 0.74rem; color: #94a3b8; font-weight: 600; white-space: nowrap;">${k}:</span>
            <span style="font-family: monospace; font-size: 0.82rem; color: #38bdf8; font-weight: 700; word-break: break-all; margin: 0 6px;">${v}</span>
            <button class="btn-task-del" style="padding: 2px 7px; font-size: 0.68rem; color: #34d399; border-color: rgba(52, 211, 153, 0.4);" onclick="copyDecodedText('${escapedVal}')" title="Скопировать поле">Копия</button>
          </div>
        `;
      }
      return `<div style="font-size: 0.78rem; color: #fff;">${p}</div>`;
    }).join('');

    // If code was not present in raw string, but task has code status
    let extraCodeBlock = '';
    if (!codeFieldRendered && task) {
      if (task.code_from_email) {
        const escC = encodeURIComponent(task.code_from_email);
        extraCodeBlock = `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(34, 197, 94, 0.15); border: 1px solid rgba(34, 197, 94, 0.4); border-radius: 4px; padding: 4px 8px; margin-bottom: 4px;">
            <span style="font-size: 0.74rem; color: #34d399; font-weight: 700; white-space: nowrap;">🔥 Код с почты:</span>
            <span style="font-family: monospace; font-size: 0.92rem; color: #fff; font-weight: 800; word-break: break-all; margin: 0 6px;">${task.code_from_email}</span>
            <button class="btn-task-del" style="padding: 2px 7px; font-size: 0.68rem; color: #34d399; border-color: rgba(52, 211, 153, 0.4);" onclick="copyDecodedText('${escC}')" title="Скопировать код">Копия</button>
          </div>
        `;
      } else {
        extraCodeBlock = `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(251, 191, 36, 0.08); border: 1px solid rgba(251, 191, 36, 0.3); border-radius: 4px; padding: 4px 8px; margin-bottom: 4px;">
            <span style="font-size: 0.74rem; color: #fbbf24;">⏳ Код: не введён</span>
            ${task.code_requested 
              ? '<span style="font-size: 0.72rem; color: #60a5fa; font-weight: 700;">📨 Запрос отправлен</span>' 
              : `<button class="btn-task-del" style="padding: 2px 8px; font-size: 0.68rem; color: #fbbf24; border-color: rgba(251, 191, 36, 0.4);" onclick="requestCodeFromClient(${task.id})">📨 Запросить код</button>`}
          </div>
        `;
      }
    }

    const fullCopyText = (task && task.code_from_email) ? `${raw}, Код с почты: ${task.code_from_email}` : raw;
    const escapedFull = encodeURIComponent(fullCopyText);
    return `
      <div style="min-width: 270px; max-width: 420px;">
        ${rowsHtml}
        ${extraCodeBlock}
        <button class="btn-task-del" style="width: 100%; font-size: 0.72rem; padding: 3px 6px; margin-top: 4px; color: #60a5fa; border-color: rgba(96, 165, 250, 0.4);" onclick="copyDecodedText('${escapedFull}')">📋 Скопировать все данные</button>
      </div>
    `;
  }

  const escapedRaw = encodeURIComponent(raw || '');
  return `
    <div style="display: flex; align-items: center; gap: 6px;">
      <span style="color: #fff; font-size: 0.82rem;">${raw || '—'}</span>
      <button class="btn-task-del" style="padding: 2px 7px; font-size: 0.68rem; color: #34d399;" onclick="copyDecodedText('${escapedRaw}')">Копия</button>
    </div>
  `;
}

async function requestCodeFromClient(id) {
  try {
    const data = await adminFetch(`/api/admin/tasks/${id}/request-code`, {
      method: 'POST'
    });
    if (data.success) {
      showToast('Запрос кода отправлен клиенту на экран!', 'success');
      loadAdminTasks();
    } else {
      showToast(data.error || 'Ошибка запроса кода', 'error');
    }
  } catch {
    showToast('Ошибка связи с сервером', 'error');
  }
}

function renderAdminTasksTable(tasks) {
  const tbody = document.getElementById('tasks-table-body');
  tbody.innerHTML = '';

  if (tasks.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 30px; color: var(--text-dim);">
          Заявок не найдено
        </td>
      </tr>
    `;
    return;
  }

  tasks.forEach(t => {
    const isProcessing = t.status === 'PROCESSING';
    const isSuccess = t.status === 'SUCCESS';
    const tr = document.createElement('tr');
    if (isProcessing) {
      tr.style.background = 'rgba(251, 191, 36, 0.04)';
    }

    let statusBadge = '';
    if (isProcessing) {
      statusBadge = `<span class="badge" style="background: rgba(251, 191, 36, 0.15); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.4);">⏳ В ОБРАБОТКЕ</span>`;
    } else if (isSuccess) {
      statusBadge = `<span class="badge badge-active">✓ АКТИВИРОВАН</span>`;
    } else {
      statusBadge = `<span class="badge badge-disabled">✕ ОТКЛОНЁН</span>`;
    }

    const shortCdk = t.cdk_key;
    const formattedDate = new Date(t.created_at).toLocaleString('ru-RU');

    tr.innerHTML = `
      <td><strong>#${t.task_number}</strong></td>
      <td><code style="color: #60a5fa; font-weight: 700;">${shortCdk}</code></td>
      <td>${formatAdminAccountData(t.account_tag, t)}</td>
      <td><span style="font-size: 0.82rem; color: #cbd5e1; font-weight: 600;">Верификация</span></td>
      <td>${statusBadge}</td>
      <td style="font-size: 0.74rem; color: #8493ad;">${formattedDate}</td>
      <td style="text-align: right;">
        ${isProcessing ? `
          <div style="display: flex; gap: 6px; justify-content: flex-end; align-items: center;">
            <button class="btn-task-del" style="background: rgba(34, 197, 94, 0.2); color: #34d399; border-color: rgba(34, 197, 94, 0.4); padding: 5px 14px; font-weight: 700;" onclick="approveTask(${t.id})">✓ Подтвердить активацию</button>
            <button class="btn-task-del" style="background: rgba(239, 68, 68, 0.2); color: #f87171; border-color: rgba(239, 68, 68, 0.4); padding: 5px 10px;" onclick="rejectTask(${t.id})">✕ Отклонить</button>
          </div>
        ` : `
          <span class="status-pill ${t.status === 'SUCCESS' ? 'success' : 'error'}">${t.status === 'SUCCESS' ? 'ПОДТВЕРЖДЕНО' : 'ОТКЛОНЕНО'}</span>
        `}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Approve Task manually
async function approveTask(id) {
  try {
    const data = await adminFetch(`/api/admin/tasks/${id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });

    if (data.success) {
      showToast('Активация успешно подтверждена!', 'success');
      loadAdminTasks();
    } else {
      showToast(data.error || 'Ошибка при подтверждении', 'error');
    }
  } catch (err) {
    showToast('Ошибка подтверждения заявки', 'error');
  }
}

// Reject Task
async function rejectTask(id) {
  if (!confirm('Отклонить эту заявку на активацию?')) return;

  try {
    const data = await adminFetch(`/api/admin/tasks/${id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Заявка отклонена оператором' })
    });

    if (data.success) {
      showToast('Заявка отклонена', 'success');
      loadAdminTasks();
    } else {
      showToast(data.error || 'Ошибка при отклонении', 'error');
    }
  } catch (err) {
    showToast('Ошибка отклонения заявки', 'error');
  }
}

// ----------------------------------------------------
// TAB: OPERATORS MANAGEMENT (Super Admin Only)
// ----------------------------------------------------
async function loadOperators() {
  const tbody = document.getElementById('operators-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 20px; color: var(--text-dim);">Загрузка операторов...</td></tr>`;

  try {
    const data = await adminFetch('/api/admin/operators');
    if (data.success && data.operators) {
      renderOperatorsTable(data.operators);
    } else {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #ef4444; padding: 20px;">Ошибка загрузки операторов</td></tr>`;
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #ef4444; padding: 20px;">Ошибка связи</td></tr>`;
  }
}

function renderOperatorsTable(operators) {
  const tbody = document.getElementById('operators-table-body');
  tbody.innerHTML = '';

  if (operators.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 24px; color: var(--text-dim);">
          Дополнительных операторов пока нет. Вы можете добавить сотрудника через форму выше.
        </td>
      </tr>
    `;
    return;
  }

  const tabNamesMap = {
    'tab-tasks': 'Очередь активаций',
    'tab-overview': 'Дашборд',
    'tab-keys': 'База ключей',
    'tab-generator': 'Генератор',
    'tab-builder': 'Конструктор',
    'tab-settings': 'Настройки',
    'tab-resellers': 'Партнёры'
  };

  operators.forEach(op => {
    const tr = document.createElement('tr');
    const tabsList = (op.allowed_tabs || []).map(t => tabNamesMap[t] || t).join(', ') || 'Очередь активаций';
    const formattedDate = new Date(op.created_at).toLocaleString('ru-RU');

    tr.innerHTML = `
      <td>${op.id}</td>
      <td><strong style="color: #fff;">${op.username}</strong></td>
      <td><span class="badge badge-redeemed">Оператор</span></td>
      <td><span style="font-size: 0.78rem; color: #cbd5e1;">${tabsList}</span></td>
      <td style="font-size: 0.74rem; color: #8493ad;">${formattedDate}</td>
      <td style="text-align: right;">
        <button class="btn-task-del" style="color: #f87171;" onclick="deleteOperator(${op.id}, '${op.username}')">Удалить</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function handleCreateOperator() {
  const username = document.getElementById('op-username').value.trim();
  const password = document.getElementById('op-password').value;

  if (!username || !password) {
    showToast('Заполните логин и пароль оператора', 'error');
    return;
  }

  const allowedTabs = [];
  document.querySelectorAll('.op-tab-check:checked').forEach(cb => {
    allowedTabs.push(cb.value);
  });

  if (allowedTabs.length === 0) {
    allowedTabs.push('tab-tasks');
  }

  try {
    const data = await adminFetch('/api/admin/operators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, allowed_tabs: allowedTabs })
    });

    if (data.success) {
      showToast(data.message || 'Оператор успешно создан', 'success');
      document.getElementById('op-username').value = '';
      document.getElementById('op-password').value = '';
      loadOperators();
    } else {
      showToast(data.error || 'Ошибка при создании оператора', 'error');
    }
  } catch (err) {
    showToast('Ошибка соединения', 'error');
  }
}

async function deleteOperator(id, username) {
  if (!confirm(`Удалить оператора «${username}»?`)) return;

  try {
    const data = await adminFetch(`/api/admin/operators/${id}`, { method: 'DELETE' });
    if (data.success) {
      showToast('Оператор удалён', 'success');
      loadOperators();
    } else {
      showToast(data.error || 'Ошибка при удалении', 'error');
    }
  } catch {
    showToast('Ошибка удаления оператора', 'error');
  }
}

// ----------------------------------------------------
// TAB: STATS & OVERVIEW
// ----------------------------------------------------
async function loadStats() {
  try {
    const data = await adminFetch('/api/admin/stats');
    if (data.success && data.stats) {
      document.getElementById('stat-total-keys').textContent = data.stats.totalKeys;
      document.getElementById('stat-active-keys').textContent = data.stats.activeKeys;
      document.getElementById('stat-redeemed-keys').textContent = data.stats.redeemedKeys;
      document.getElementById('stat-total-tasks').textContent = data.stats.totalTasks;
    }
  } catch (err) {
    console.error(err);
  }
}

// ----------------------------------------------------
// TAB: GENERATOR
// ----------------------------------------------------
async function handleGenerateKeys() {
  const count = document.getElementById('gen-count').value;
  const prefix = document.getElementById('gen-prefix').value.trim();
  const planName = document.getElementById('gen-plan').value.trim();
  const maxUses = document.getElementById('gen-uses').value;
  const notes = document.getElementById('gen-notes').value.trim();

  const btn = document.getElementById('btn-submit-generate');
  btn.disabled = true;
  btn.innerHTML = '<span>⏳ Генерация...</span>';

  try {
    const data = await adminFetch('/api/admin/generate-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count, prefix, planName, maxUses, notes })
    });

    if (data.success && data.keys) {
      document.getElementById('gen-output-box').style.display = 'block';
      document.getElementById('gen-result-count').textContent = data.keys.length;
      document.getElementById('gen-textarea').value = data.keys.join('\n');
      showToast(`Сгенерировано ключей: ${data.keys.length}`, 'success');
    } else {
      showToast(data.error || 'Ошибка при генерации', 'error');
    }
  } catch (err) {
    showToast('Ошибка генерации ключей', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>⚡ Сгенерировать ключи</span>';
  }
}

// ----------------------------------------------------
// TAB: KEYS DATABASE
// ----------------------------------------------------
async function loadKeys() {
  const search = document.getElementById('keys-search').value.trim();
  const status = document.getElementById('keys-filter-status').value;
  const tbody = document.getElementById('keys-table-body');

  tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 24px; color: var(--text-dim);">Загрузка...</td></tr>`;

  try {
    const url = `/api/admin/keys?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&limit=100`;
    const data = await adminFetch(url);

    if (data.success && data.keys) {
      renderKeysTable(data.keys);
    } else {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: #ef4444; padding: 20px;">Ошибка загрузки данных</td></tr>`;
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: #ef4444; padding: 20px;">Ошибка связи с сервером</td></tr>`;
  }
}

function renderKeysTable(keys) {
  const tbody = document.getElementById('keys-table-body');
  tbody.innerHTML = '';

  if (keys.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align: center; padding: 30px; color: var(--text-dim);">
          Ключей не найдено
        </td>
      </tr>
    `;
    return;
  }

  keys.forEach(k => {
    const tr = document.createElement('tr');
    let statusBadge = '';
    if (k.status === 'ACTIVE') {
      statusBadge = `<span class="badge badge-active">АКТИВЕН</span>`;
    } else if (k.status === 'REDEEMED') {
      statusBadge = `<span class="badge badge-redeemed">ИСПОЛЬЗОВАН</span>`;
    } else {
      statusBadge = `<span class="badge badge-disabled">ЗАБЛОКИРОВАН</span>`;
    }

    const shortKey = k.key_code;
    const formattedDate = new Date(k.created_at).toLocaleString('ru-RU');

    tr.innerHTML = `
      <td>${k.id}</td>
      <td><strong style="color: #fff; font-family: monospace;">${shortKey}</strong></td>
      <td><span style="font-size: 0.78rem;">${k.plan_name === 'Claude 3.5 Sonnet — Полный доступ' ? 'Верификация' : (k.plan_name || 'Верификация')}</span></td>
      <td>${statusBadge}</td>
      <td>${k.used_count} / ${k.max_uses}</td>
      <td><span title="${k.activated_by || ''}">${k.activated_by || '—'}</span></td>
      <td>
        ${k.api_key_issued ? `<code style="font-size: 0.72rem; color: #34d399;">${k.api_key_issued.substring(0, 16)}...</code>` : '—'}
      </td>
      <td style="font-size: 0.75rem; color: #8493ad;">${formattedDate}</td>
      <td>
        <div style="display: flex; gap: 6px;">
          <button class="btn-task-del" onclick="copyText('${k.key_code}')">Копия</button>
          <button class="btn-task-del" style="color: ${k.status === 'DISABLED' ? '#34d399' : '#f87171'};" onclick="toggleKeyStatus(${k.id}, '${k.status}')">
            ${k.status === 'DISABLED' ? 'Вкл' : 'Блок'}
          </button>
          <button class="btn-task-del" style="color: #ef4444;" onclick="deleteKey(${k.id})">×</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function toggleKeyStatus(id, currentStatus) {
  const newStatus = currentStatus === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
  try {
    const data = await adminFetch(`/api/admin/keys/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    if (data.success) {
      loadKeys();
      showToast('Статус ключа обновлён', 'success');
    }
  } catch {
    showToast('Ошибка при изменении статуса', 'error');
  }
}

async function deleteKey(id) {
  if (!confirm('Удалить этот ключ из базы?')) return;
  try {
    const data = await adminFetch(`/api/admin/keys/${id}`, { method: 'DELETE' });
    if (data.success) {
      loadKeys();
      showToast('Ключ удалён', 'success');
    }
  } catch {
    showToast('Ошибка удаления ключа', 'error');
  }
}

// ----------------------------------------------------
// TAB: SETTINGS & CONTENT
// ----------------------------------------------------
async function loadSettingsEditor() {
  try {
    const data = await adminFetch('/api/admin/settings');
    if (data.success && data.settings) {
      const s = data.settings;
      document.getElementById('set-site-title').value = s.site_title || '';
      document.getElementById('set-page-heading').value = s.page_heading || '';
      document.getElementById('set-page-subheading').value = s.page_subheading || '';
      document.getElementById('set-banner-alert').value = s.banner_alert || '';
      document.getElementById('set-instructions-header').value = s.instructions_header || '';
      document.getElementById('set-warning-text').value = s.warning_text || '';
      document.getElementById('set-docs-link').value = s.docs_link || '';
      document.getElementById('set-support-link').value = s.support_link || '';
      document.getElementById('set-api-prefix').value = s.api_prefix || '';

      // Manual Activation & Pricing
      const manualModeCb = document.getElementById('set-manual-mode');
      if (manualModeCb) manualModeCb.checked = s.manual_activation_mode !== 'false';
      const waitTimeInp = document.getElementById('set-wait-time');
      if (waitTimeInp) waitTimeInp.value = s.processing_wait_time || '5–20 минут';
      const priceInp = document.getElementById('set-cdk-price');
      if (priceInp) priceInp.value = s.cdk_price || '25$';
      const buyLinkInp = document.getElementById('set-buy-link');
      if (buyLinkInp) buyLinkInp.value = s.buy_cdk_link || 'https://t.me/admin';

      // Instructions list
      try {
        currentInstructionList = typeof s.instructions_list === 'string' ? JSON.parse(s.instructions_list) : s.instructions_list;
      } catch {
        currentInstructionList = [];
      }
      if (!Array.isArray(currentInstructionList)) currentInstructionList = [];
      renderInstructionInputs();
    }
  } catch (err) {
    showToast('Ошибка загрузки настроек', 'error');
  }
}

function renderInstructionInputs() {
  const container = document.getElementById('instructions-edit-list');
  container.innerHTML = '';

  currentInstructionList.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = 'instruction-edit-item';
    div.innerHTML = `
      <span style="font-weight: 700; color: #8493ad; width: 24px;">${idx + 1}.</span>
      <input type="text" class="form-control inst-input-item" value="${item}" style="flex: 1;">
      <button type="button" class="btn-task-del" style="color: #ef4444;" onclick="removeInstruction(${idx})">×</button>
    `;
    container.appendChild(div);
  });
}

function removeInstruction(idx) {
  currentInstructionList.splice(idx, 1);
  renderInstructionInputs();
}

function addInstruction() {
  currentInstructionList.push('Новый пункт инструкции...');
  renderInstructionInputs();
}

async function saveSettings() {
  const instInputs = document.querySelectorAll('.inst-input-item');
  const instructions = Array.from(instInputs).map(i => i.value.trim()).filter(Boolean);

  const payload = {
    site_title: document.getElementById('set-site-title').value.trim(),
    page_heading: document.getElementById('set-page-heading').value.trim(),
    page_subheading: document.getElementById('set-page-subheading').value.trim(),
    banner_alert: document.getElementById('set-banner-alert').value.trim(),
    instructions_header: document.getElementById('set-instructions-header').value.trim(),
    instructions_list: instructions,
    warning_text: document.getElementById('set-warning-text').value.trim(),
    docs_link: document.getElementById('set-docs-link').value.trim(),
    support_link: document.getElementById('set-support-link').value.trim(),
    api_prefix: document.getElementById('set-api-prefix').value.trim(),
    new_admin_password: document.getElementById('set-new-password').value.trim(),
    manual_activation_mode: document.getElementById('set-manual-mode')?.checked ? 'true' : 'false',
    processing_wait_time: document.getElementById('set-wait-time')?.value.trim() || '5–20 минут',
    cdk_price: document.getElementById('set-cdk-price')?.value.trim() || '25$',
    buy_cdk_link: document.getElementById('set-buy-link')?.value.trim() || 'https://t.me/admin'
  };

  try {
    const data = await adminFetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (data.success) {
      showToast('Все настройки и цены успешно сохранены!', 'success');
      document.getElementById('set-new-password').value = '';
    } else {
      showToast(data.error || 'Ошибка при сохранении', 'error');
    }
  } catch (err) {
    showToast('Ошибка сохранения настроек', 'error');
  }
}

// ----------------------------------------------------
// TAB: BUILDER (Blocks and Custom Fields)
// ----------------------------------------------------
let currentCustomFields = [];
let currentCustomBlocks = [];

async function loadBuilder() {
  try {
    const data = await adminFetch('/api/admin/settings');
    if (data.success && data.settings) {
      const s = data.settings;

      let sections = {};
      try {
        sections = typeof s.enabled_sections === 'string' ? JSON.parse(s.enabled_sections) : (s.enabled_sections || {});
      } catch {
        sections = {};
      }

      document.getElementById('toggle-nav-pills').checked = sections.nav_pills !== false;
      document.getElementById('toggle-banner-alert').checked = sections.banner_alert !== false;
      document.getElementById('toggle-left-column').checked = sections.left_column !== false;
      document.getElementById('toggle-warning-box').checked = sections.warning_box !== false;
      document.getElementById('toggle-quick-links').checked = sections.quick_links !== false;
      document.getElementById('toggle-right-column').checked = sections.right_column !== false;
      document.getElementById('toggle-form-notice').checked = sections.form_notice !== false;
      document.getElementById('toggle-plan-badge').checked = sections.show_plan_badge === true;

      try {
        currentCustomFields = typeof s.custom_form_fields === 'string' ? JSON.parse(s.custom_form_fields) : (s.custom_form_fields || []);
      } catch {
        currentCustomFields = [];
      }
      if (!Array.isArray(currentCustomFields)) currentCustomFields = [];
      renderCustomFieldsBuilder();

      try {
        currentCustomBlocks = typeof s.custom_blocks === 'string' ? JSON.parse(s.custom_blocks) : (s.custom_blocks || []);
      } catch {
        currentCustomBlocks = [];
      }
      if (!Array.isArray(currentCustomBlocks)) currentCustomBlocks = [];
      renderCustomBlocksBuilder();
    }
  } catch (err) {
    showToast('Ошибка загрузки конструктора', 'error');
  }
}

function renderCustomFieldsBuilder() {
  const container = document.getElementById('custom-fields-list-builder');
  container.innerHTML = '';

  if (currentCustomFields.length === 0) {
    container.innerHTML = `
      <div style="color: var(--text-dim); font-size: 0.82rem; padding: 12px; background: #080d1a; border-radius: 4px; text-align: center;">
        Нет дополнительных полей. Пользователю будет отображаться только ввод ключа CDK.
      </div>
    `;
    return;
  }

  currentCustomFields.forEach((f, idx) => {
    const div = document.createElement('div');
    div.style.display = 'grid';
    div.style.gridTemplateColumns = '1fr 1fr auto auto';
    div.style.gap = '10px';
    div.style.alignItems = 'center';
    div.style.background = '#080d1a';
    div.style.padding = '10px 14px';
    div.style.borderRadius = '6px';
    div.style.border = '1px solid var(--border-color)';

    div.innerHTML = `
      <input type="text" class="form-control field-lbl" value="${f.label}" placeholder="Название поля" style="padding: 6px 10px; font-size: 0.82rem;">
      <input type="text" class="form-control field-ph" value="${f.placeholder || ''}" placeholder="Плейсхолдер (подсказка)" style="padding: 6px 10px; font-size: 0.82rem;">
      <label style="display: flex; align-items: center; gap: 4px; font-size: 0.78rem; color: #8493ad; cursor: pointer;">
        <input type="checkbox" class="field-req" ${f.required ? 'checked' : ''}> Обязательно
      </label>
      <button type="button" class="btn-task-del" style="color: #ef4444;" onclick="removeCustomField(${idx})">Удалить</button>
    `;
    container.appendChild(div);
  });
}

function addCustomField() {
  currentCustomFields.push({
    id: 'field_' + Date.now(),
    label: 'Контактные данные (Email / Telegram)',
    placeholder: 'Укажите ваш контакт...',
    required: false
  });
  renderCustomFieldsBuilder();
}

function removeCustomField(idx) {
  currentCustomFields.splice(idx, 1);
  renderCustomFieldsBuilder();
}

function renderCustomBlocksBuilder() {
  const container = document.getElementById('custom-blocks-list-builder');
  container.innerHTML = '';

  if (currentCustomBlocks.length === 0) {
    container.innerHTML = `
      <div style="color: var(--text-dim); font-size: 0.82rem; padding: 12px; background: #080d1a; border-radius: 4px; text-align: center;">
        Нет созданных блоков. Нажмите «+ Создать блок» для добавления.
      </div>
    `;
    return;
  }

  currentCustomBlocks.forEach((b, idx) => {
    const div = document.createElement('div');
    div.style.background = '#080d1a';
    div.style.padding = '12px 14px';
    div.style.borderRadius = '6px';
    div.style.border = '1px solid var(--border-color)';

    div.innerHTML = `
      <div style="display: grid; grid-template-columns: 1fr 180px auto; gap: 10px; margin-bottom: 8px;">
        <input type="text" class="form-control block-title" value="${b.title || ''}" placeholder="Заголовок блока" style="padding: 6px 10px; font-size: 0.82rem;">
        <select class="form-control block-pos" style="padding: 6px 10px; font-size: 0.82rem;">
          <option value="left" ${b.position === 'left' ? 'selected' : ''}>В левой колонке</option>
          <option value="center" ${b.position === 'center' ? 'selected' : ''}>В центре (под формой)</option>
          <option value="right" ${b.position === 'right' ? 'selected' : ''}>В правой колонке</option>
        </select>
        <button type="button" class="btn-task-del" style="color: #ef4444;" onclick="removeCustomBlock(${idx})">Удалить</button>
      </div>
      <textarea class="form-control block-content" rows="2" placeholder="Текст или HTML содержимое блока..." style="font-size: 0.8rem;">${b.content || ''}</textarea>
    `;
    container.appendChild(div);
  });
}

function addCustomBlock() {
  currentCustomBlocks.push({
    id: 'block_' + Date.now(),
    title: 'Полезная информация',
    content: 'Здесь может быть ваш произвольный текст, ссылки или условия акции.',
    position: 'center'
  });
  renderCustomBlocksBuilder();
}

function removeCustomBlock(idx) {
  currentCustomBlocks.splice(idx, 1);
  renderCustomBlocksBuilder();
}

async function saveBuilder() {
  const fieldRows = document.querySelectorAll('#custom-fields-list-builder > div');
  const updatedFields = [];
  fieldRows.forEach((row, i) => {
    const lbl = row.querySelector('.field-lbl')?.value.trim();
    const ph = row.querySelector('.field-ph')?.value.trim();
    const req = row.querySelector('.field-req')?.checked || false;
    if (lbl) {
      updatedFields.push({
        id: (currentCustomFields[i] && currentCustomFields[i].id) || ('field_' + i),
        label: lbl,
        placeholder: ph,
        required: req
      });
    }
  });

  const blockRows = document.querySelectorAll('#custom-blocks-list-builder > div');
  const updatedBlocks = [];
  blockRows.forEach((row, i) => {
    const title = row.querySelector('.block-title')?.value.trim();
    const pos = row.querySelector('.block-pos')?.value || 'center';
    const content = row.querySelector('.block-content')?.value.trim();
    if (title || content) {
      updatedBlocks.push({
        id: (currentCustomBlocks[i] && currentCustomBlocks[i].id) || ('block_' + i),
        title,
        position: pos,
        content
      });
    }
  });

  const enabled_sections = {
    nav_pills: document.getElementById('toggle-nav-pills').checked,
    banner_alert: document.getElementById('toggle-banner-alert').checked,
    left_column: document.getElementById('toggle-left-column').checked,
    warning_box: document.getElementById('toggle-warning-box').checked,
    quick_links: document.getElementById('toggle-quick-links').checked,
    right_column: document.getElementById('toggle-right-column').checked,
    form_notice: document.getElementById('toggle-form-notice').checked,
    show_plan_badge: document.getElementById('toggle-plan-badge').checked
  };

  try {
    const data = await adminFetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        custom_form_fields: updatedFields,
        custom_blocks: updatedBlocks,
        enabled_sections,
        show_plan_badge: enabled_sections.show_plan_badge
      })
    });

    if (data.success) {
      showToast('Структура сайта и поля успешно сохранены!', 'success');
      currentCustomFields = updatedFields;
      currentCustomBlocks = updatedBlocks;
    } else {
      showToast(data.error || 'Ошибка при сохранении', 'error');
    }
  } catch (err) {
    showToast('Ошибка соединения', 'error');
  }
}

// ----------------------------------------------------
// TAB: RESELLERS
// ----------------------------------------------------
async function loadResellers() {
  const tbody = document.getElementById('resellers-table-body');
  try {
    const data = await adminFetch('/api/admin/resellers');
    if (data.success && data.resellers) {
      tbody.innerHTML = '';
      if (data.resellers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dim); padding: 20px;">Нет активных токенов</td></tr>`;
        return;
      }
      data.resellers.forEach(r => {
        const price = (r.price_per_verif !== undefined && r.price_per_verif !== null) ? Number(r.price_per_verif).toFixed(2) : '25.00';
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${r.id}</td>
          <td><strong>${r.name}</strong></td>
          <td style="font-size: 0.78rem; color: #cbd5e1;">${r.contact || '<span style="color:var(--text-dim);">-</span>'}</td>
          <td>
            <span style="font-weight: 800; color: #22c55e;">$${price}</span>
            <button class="btn-task-del" style="font-size: 0.7rem; padding: 2px 6px; margin-left: 6px;" onclick="editResellerPrice(${r.id}, ${price})">✏️</button>
          </td>
          <td><code style="color: #60a5fa; font-size: 0.76rem;">${r.token}</code></td>
          <td style="font-size: 0.76rem; color: #8493ad;">${new Date(r.created_at).toLocaleDateString('ru-RU')}</td>
          <td>
            <button class="btn-task-del" onclick="copyText('${r.token}')">Копия</button>
            <button class="btn-task-del" style="color: #ef4444;" onclick="deleteReseller(${r.id})">Отозвать</button>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  } catch {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #ef4444;">Ошибка загрузки</td></tr>`;
  }
}

async function editResellerPrice(id, currentPrice) {
  const newPrice = prompt('Укажите новую цену за продажу верификации для этого партнёра ($):', currentPrice);
  if (!newPrice) return;
  const parsed = parseFloat(newPrice);
  if (isNaN(parsed) || parsed <= 0) {
    showToast('Некорректная сумма', 'error');
    return;
  }
  try {
    const data = await adminFetch(`/api/admin/resellers/${id}/price`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ price: parsed })
    });
    if (data.success) {
      loadResellers();
      showToast('Цена успешно обновлена', 'success');
    }
  } catch {
    showToast('Ошибка обновления цены', 'error');
  }
}

async function addReseller() {
  const nameInput = document.getElementById('reseller-name-input');
  const contactInput = document.getElementById('reseller-contact-input');
  const priceInput = document.getElementById('reseller-price-input');

  const name = nameInput.value.trim();
  const contact = contactInput ? contactInput.value.trim() : '';
  const price = priceInput ? (parseFloat(priceInput.value) || 25.00) : 25.00;

  if (!name) return;

  try {
    const data = await adminFetch('/api/admin/resellers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, contact, price_per_verif: price })
    });
    if (data.success) {
      nameInput.value = '';
      if (contactInput) contactInput.value = '';
      if (priceInput) priceInput.value = '25.00';
      loadResellers();
      showToast('Токен партнёра создан', 'success');
    }
  } catch {
    showToast('Ошибка создания токена', 'error');
  }
}

async function deleteReseller(id) {
  if (!confirm('Отозвать этот токен доступа?')) return;
  try {
    const data = await adminFetch(`/api/admin/resellers/${id}`, { method: 'DELETE' });
    if (data.success) {
      loadResellers();
      showToast('Токен отозван', 'success');
    }
  } catch {
    showToast('Ошибка при отзыве', 'error');
  }
}

function copyText(txt) {
  navigator.clipboard.writeText(txt).then(() => {
    showToast('Скопировано в буфер!', 'success');
  });
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();

  // Tab buttons
  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.getAttribute('data-tab'));
    });
  });

  // Login form
  document.getElementById('admin-login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handleLogin();
  });

  // Logout button
  document.getElementById('btn-admin-logout').addEventListener('click', logout);

  // Generator form
  document.getElementById('key-gen-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handleGenerateKeys();
  });

  // Copy all generated keys
  document.getElementById('btn-copy-generated').addEventListener('click', () => {
    const text = document.getElementById('gen-textarea').value;
    copyText(text);
  });

  // Download generated keys as .txt
  document.getElementById('btn-download-generated').addEventListener('click', () => {
    const text = document.getElementById('gen-textarea').value;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `claude_cdk_keys_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Файл .txt сохранён', 'success');
  });

  // Keys search and filter
  document.getElementById('keys-search').addEventListener('input', () => {
    loadKeys();
  });
  document.getElementById('keys-filter-status').addEventListener('change', () => {
    loadKeys();
  });
  document.getElementById('btn-refresh-keys').addEventListener('click', () => {
    loadKeys();
  });

  // Tasks search and filter
  document.getElementById('tasks-search')?.addEventListener('input', () => {
    loadAdminTasks();
  });
  document.getElementById('tasks-filter-status')?.addEventListener('change', () => {
    loadAdminTasks();
  });
  document.getElementById('btn-refresh-tasks')?.addEventListener('click', () => {
    loadAdminTasks();
  });

  // Operators form
  document.getElementById('operator-create-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    handleCreateOperator();
  });

  // Settings
  document.getElementById('btn-add-instruction').addEventListener('click', addInstruction);
  document.getElementById('settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettings();
  });

  // Resellers
  document.getElementById('reseller-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    addReseller();
  });

  // Builder events
  document.getElementById('btn-add-custom-field').addEventListener('click', addCustomField);
  document.getElementById('btn-add-custom-block').addEventListener('click', addCustomBlock);
  document.getElementById('btn-save-builder').addEventListener('click', saveBuilder);

  // Auto-refresh tasks queue every 4 seconds for supplier/operators
  setInterval(() => {
    if (adminToken) {
      if (currentTab === 'tab-tasks') {
        loadAdminTasks();
      } else {
        loadPendingTasksBadge();
      }
    }
  }, 4000);
});
