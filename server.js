const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const { db, getSetting, setSetting, getAllSettings } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Helper to generate a random Claude-styled API key
function generateApiKey(prefix = 'sk-ant-api03-') {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';
  let randomPart = '';
  const bytes = crypto.randomBytes(36);
  for (let i = 0; i < 36; i++) {
    randomPart += chars[bytes[i] % chars.length];
  }
  return prefix + randomPart;
}

// Helper to generate a Verif key: e.g. VERIF-XXXX-YYYY-ZZZZ
function generateCdkCode(prefix = 'VERIF') {
  const cleanPrefix = String(prefix || 'VERIF').trim().replace(/-+$/, '').toUpperCase() || 'VERIF';
  const seg1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seg2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seg3 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${cleanPrefix}-${seg1}-${seg2}-${seg3}`;
}

// Admin Auth Middleware
function requireAdmin(req, res, next) {
  const token = req.headers['authorization']?.replace('Bearer ', '') || req.headers['x-admin-token'];
  if (!token) {
    return res.status(401).json({ success: false, error: 'Требуется авторизация администратора' });
  }

  const session = db.prepare('SELECT * FROM admin_sessions WHERE token = ? AND expires_at > ?').get(token, new Date().toISOString());
  if (!session) {
    return res.status(401).json({ success: false, error: 'Сессия истекла или недействительна' });
  }

  let allowedTabs = ['all'];
  try {
    allowedTabs = JSON.parse(session.allowed_tabs || '["all"]');
  } catch {
    allowedTabs = ['all'];
  }

  req.adminSession = {
    ...session,
    allowedTabs
  };
  next();
}

function requireSuperAdmin(req, res, next) {
  requireAdmin(req, res, () => {
    if (req.adminSession.role !== 'superadmin') {
      return res.status(403).json({ success: false, error: 'Доступ разрешён только главному администратору' });
    }
    next();
  });
}

// Role-based tab authorization middleware for operators
function requireTab(tabName) {
  return (req, res, next) => {
    requireAdmin(req, res, () => {
      if (req.adminSession.role === 'superadmin') return next();
      const tabs = req.adminSession.allowedTabs || ['tab-tasks'];
      if (tabs.includes('all') || tabs.includes(tabName)) {
        return next();
      }
      return res.status(403).json({ success: false, error: `Доступ к разделу ${tabName} запрещён для вашей роли` });
    });
  };
}

// Reseller Auth Middleware (Supports X-Reseller-Token, Bearer token, or query param)
function requireReseller(req, res, next) {
  let token = req.headers['x-reseller-token'] 
    || (req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].slice(7).trim() : null)
    || req.query.api_token;

  if (!token) {
    return res.status(401).json({ success: false, error: 'Reseller API token is missing' });
  }

  const row = db.prepare('SELECT * FROM reseller_tokens WHERE token = ? AND is_active = 1').get(token.trim());
  if (!row) {
    return res.status(403).json({ success: false, error: 'Invalid or inactive reseller token' });
  }

  req.reseller = row;
  next();
}

// ----------------------------------------------------
// PUBLIC API
// ----------------------------------------------------

// 1. Get Site Public Settings
app.get('/api/settings', (req, res) => {
  try {
    const settings = getAllSettings();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Verify CDK
app.post('/api/cdk/verify', (req, res) => {
  try {
    const { cdk } = req.body;
    if (!cdk || typeof cdk !== 'string') {
      return res.status(400).json({ success: false, error: 'Введите корректный ключ Verif' });
    }

    const cleanCdk = cdk.trim().toUpperCase();
    const row = db.prepare('SELECT key_code, plan_name, status, max_uses, used_count FROM cdk_keys WHERE key_code = ?').get(cleanCdk);

    if (!row) {
      return res.status(404).json({ success: false, error: 'Ключ Verif не найден. Проверьте правильность ввода.' });
    }

    if (row.status === 'DISABLED') {
      return res.status(400).json({ success: false, error: 'Данный ключ заблокирован администратором.' });
    }

    if (row.status === 'REDEEMED' || row.used_count >= row.max_uses) {
      return res.status(400).json({ success: false, error: 'Ключ уже был использован ранее.' });
    }

    res.json({
      success: true,
      valid: true,
      cdk: row.key_code,
      plan: row.plan_name,
      remaining: row.max_uses - row.used_count
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Activate CDK
app.post('/api/cdk/activate', (req, res) => {
  try {
    const { cdk, account_tag, extra_fields } = req.body;
    if (!cdk || typeof cdk !== 'string') {
      return res.status(400).json({ success: false, error: 'Укажите ключ Verif' });
    }

    const cleanCdk = cdk.trim().toUpperCase();
    let tag = (account_tag || 'Клиент').trim();
    let codeVal = null;

    // If extra fields provided, append summary to tag
    if (extra_fields && typeof extra_fields === 'object') {
      const fieldValues = Object.entries(extra_fields)
        .filter(([k, v]) => v && String(v).trim().length > 0)
        .map(([k, v]) => {
          if (/код|code/i.test(k)) {
            codeVal = String(v).trim();
          }
          return `${k}: ${v}`;
        })
        .join(', ');
      if (fieldValues) {
        tag = fieldValues;
      }
    }

    const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(cleanCdk);

    // Generate random task number
    const taskNumber = Math.floor(1000 + Math.random() * 9000);
    const now = new Date().toISOString();

    if (!row) {
      // Record failed task
      db.prepare(`
        INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(taskNumber, cleanCdk, tag, 'Неизвестный план', 'ERROR', 'Ключ не найден в базе', null, now);

      return res.status(404).json({
        success: false,
        error: 'Ключ Verif не найден',
        task: { task_number: taskNumber, status: 'ERROR', message: 'Ключ не найден в базе' }
      });
    }

    if (row.status === 'DISABLED') {
      db.prepare(`
        INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(taskNumber, cleanCdk, tag, row.plan_name, 'ERROR', 'Ключ заблокирован', null, now);

      return res.status(400).json({
        success: false,
        error: 'Данный ключ заблокирован',
        task: { task_number: taskNumber, status: 'ERROR', message: 'Ключ заблокирован' }
      });
    }

    if (row.status === 'REDEEMED' || row.used_count >= row.max_uses) {
      db.prepare(`
        INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(taskNumber, cleanCdk, tag, row.plan_name, 'ERROR', 'Ключ уже активирован', null, now);

      return res.status(400).json({
        success: false,
        error: 'Ключ уже был активирован ранее',
        task: { task_number: taskNumber, status: 'ERROR', message: 'Ключ уже активирован' }
      });
    }

    // Check if there is already an active task in PROCESSING state for this CDK
    const pendingTask = db.prepare("SELECT * FROM tasks WHERE cdk_key = ? AND status = 'PROCESSING' ORDER BY id DESC LIMIT 1").get(cleanCdk);
    const waitTime = getSetting('processing_wait_time') || '5–20 минут';

    if (pendingTask) {
      // If client provided fresh code, update existing task
      if (codeVal && (!pendingTask.code_from_email || pendingTask.code_from_email !== codeVal)) {
        let newTag = pendingTask.account_tag || '';
        if (/Код с почты:[^,]*/i.test(newTag)) {
          newTag = newTag.replace(/Код с почты:[^,]*/i, `Код с почты: ${codeVal}`);
        } else {
          newTag = newTag ? `${newTag}, Код с почты: ${codeVal}` : `Код с почты: ${codeVal}`;
        }
        db.prepare('UPDATE tasks SET code_from_email = ?, account_tag = ?, code_requested = 0 WHERE id = ?')
          .run(codeVal, newTag, pendingTask.id);
        pendingTask.code_from_email = codeVal;
        pendingTask.account_tag = newTag;
      }

      return res.json({
        success: true,
        already_processing: true,
        manual_pending: true,
        task: {
          id: pendingTask.id,
          task_number: pendingTask.task_number,
          cdk_key: pendingTask.cdk_key,
          account_tag: pendingTask.account_tag,
          plan_name: 'Верификация',
          status: 'PROCESSING',
          message: 'Заявка по этому ключу уже находится в обработке. Ожидайте подтверждения оператором.',
          api_key: null,
          created_at: pendingTask.created_at,
          code_from_email: pendingTask.code_from_email,
          code_requested: pendingTask.code_requested
        },
        estimated_time: waitTime,
        message: 'Заявка по этому ключу уже находится в обработке. Ожидайте подтверждения оператора.'
      });
    }

    // Check if Manual Activation Mode is ON (Operator approves activations manually)
    const isManual = getSetting('manual_activation_mode') !== 'false';

    if (isManual) {
      // Record task in PROCESSING state - waiting for manual operator approval!
      const planToSet = 'Верификация';
      const taskInsert = db.prepare(`
        INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at, code_from_email, code_requested)
        VALUES (?, ?, ?, ?, 'PROCESSING', 'Заявка принята. Ожидает ручного подтверждения оператором.', NULL, ?, ?, 0)
      `).run(taskNumber, cleanCdk, tag, planToSet, now, codeVal);

      return res.json({
        success: true,
        manual_pending: true,
        task: {
          id: Number(taskInsert.lastInsertRowid),
          task_number: taskNumber,
          cdk_key: cleanCdk,
          account_tag: tag,
          plan_name: planToSet,
          status: 'PROCESSING',
          message: 'Заявка принята. Ожидает ручного подтверждения оператором.',
          api_key: null,
          created_at: now,
          code_from_email: codeVal,
          code_requested: 0
        },
        estimated_time: waitTime,
        message: `Ваша заявка принята в обработку. Пожалуйста, ожидайте подтверждения оператора (примерное время: ${waitTime}).`
      });
    }

    // Auto-Activation Mode: Generate API key immediately
    const apiPrefix = getSetting('api_prefix') || 'sk-ant-api03-';
    const newApiKey = generateApiKey(apiPrefix);

    const newUsedCount = row.used_count + 1;
    const newStatus = newUsedCount >= row.max_uses ? 'REDEEMED' : 'ACTIVE';

    // Update CDK
    db.prepare(`
      UPDATE cdk_keys 
      SET status = ?, used_count = ?, api_key_issued = ?, activated_by = ?, redeemed_at = ?
      WHERE id = ?
    `).run(newStatus, newUsedCount, newApiKey, tag, now, row.id);

    // Record success task
    const taskInsert = db.prepare(`
      INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(taskNumber, cleanCdk, tag, row.plan_name, 'SUCCESS', 'Верификация прошла успешно', newApiKey, now);

    res.json({
      success: true,
      task: {
        id: Number(taskInsert.lastInsertRowid),
        task_number: taskNumber,
        cdk_key: cleanCdk,
        account_tag: tag,
        plan_name: row.plan_name,
        status: 'SUCCESS',
        message: 'План успешно активирован',
        created_at: now
      },
      plan: row.plan_name
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Single Task Status Polling (for customer waiting screen - no api_key exposed)
app.get('/api/tasks/status/:task_number', (req, res) => {
  try {
    const { task_number } = req.params;
    const task = db.prepare('SELECT id, task_number, cdk_key, account_tag, plan_name, status, message, created_at, code_from_email, code_requested FROM tasks WHERE task_number = ? ORDER BY id DESC LIMIT 1').get(task_number);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Задача не найдена' });
    }
    res.json({ success: true, task });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Customer submits / updates code from email during processing
app.post('/api/tasks/:task_number/code', (req, res) => {
  try {
    const { task_number } = req.params;
    const { code } = req.body;

    if (!code || !String(code).trim()) {
      return res.status(400).json({ success: false, error: 'Введите код подтверждения' });
    }

    const cleanCode = String(code).trim();
    const task = db.prepare('SELECT * FROM tasks WHERE task_number = ? ORDER BY id DESC LIMIT 1').get(task_number);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Задача не найдена' });
    }

    if (task.status !== 'PROCESSING') {
      return res.status(400).json({ success: false, error: 'Задача уже не находится в обработке' });
    }

    // Update account_tag: if it already has 'Код с почты: ...', replace it, otherwise append
    let newTag = task.account_tag || '';
    if (/Код с почты:[^,]*/i.test(newTag)) {
      newTag = newTag.replace(/Код с почты:[^,]*/i, `Код с почты: ${cleanCode}`);
    } else {
      newTag = newTag ? `${newTag}, Код с почты: ${cleanCode}` : `Код с почты: ${cleanCode}`;
    }

    db.prepare('UPDATE tasks SET code_from_email = ?, account_tag = ?, code_requested = 0 WHERE id = ?')
      .run(cleanCode, newTag, task.id);

    res.json({
      success: true,
      message: 'Код подтверждения успешно передан оператору'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Get Tracked Tasks (recent activations - public list, no api_key exposed)
app.get('/api/tasks', (req, res) => {
  try {
    const tasks = db.prepare('SELECT id, task_number, cdk_key, account_tag, plan_name, status, message, created_at FROM tasks ORDER BY id DESC LIMIT 20').all();
    res.json({ success: true, tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. Delete / Dismiss a task from tracking
app.delete('/api/tasks/:id', (req, res) => {
  try {
    const { id } = req.params;
    db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Batch verify keys (for batch mode tab)
app.post('/api/cdk/batch-verify', (req, res) => {
  try {
    const { cdks } = req.body;
    if (!Array.isArray(cdks)) {
      return res.status(400).json({ success: false, error: 'Ожидается массив ключей' });
    }

    const results = cdks.map(c => {
      const code = String(c).trim().toUpperCase();
      if (!code) return null;
      const row = db.prepare('SELECT key_code, plan_name, status, max_uses, used_count FROM cdk_keys WHERE key_code = ?').get(code);
      if (!row) {
        return { cdk: code, valid: false, status: 'NOT_FOUND', reason: 'Не найден' };
      }
      if (row.status === 'DISABLED') {
        return { cdk: code, valid: false, status: 'DISABLED', reason: 'Заблокирован' };
      }
      if (row.status === 'REDEEMED' || row.used_count >= row.max_uses) {
        return { cdk: code, valid: false, status: 'REDEEMED', reason: 'Уже активирован' };
      }
      const pendingTask = db.prepare("SELECT id FROM tasks WHERE cdk_key = ? AND status = 'PROCESSING' LIMIT 1").get(code);
      if (pendingTask) {
        return { cdk: code, valid: true, status: 'PROCESSING', plan: row.plan_name, remaining: row.max_uses - row.used_count };
      }
      return { cdk: code, valid: true, status: 'ACTIVE', plan: row.plan_name, remaining: row.max_uses - row.used_count };
    }).filter(Boolean);

    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Batch Activate CDK
app.post('/api/cdk/batch-activate', (req, res) => {
  try {
    const { cdks, tags } = req.body;
    if (!Array.isArray(cdks)) {
      return res.status(400).json({ success: false, error: 'Ожидается список ключей' });
    }

    const apiPrefix = getSetting('api_prefix') || 'sk-ant-api03-';
    const now = new Date().toISOString();
    const results = [];

    for (let i = 0; i < cdks.length; i++) {
      const code = String(cdks[i]).trim().toUpperCase();
      if (!code) continue;
      const tag = (Array.isArray(tags) && tags[i] ? String(tags[i]).trim() : 'Пакетный клиент');
      const taskNumber = Math.floor(1000 + Math.random() * 9000);

      const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(code);

      if (!row || row.status === 'DISABLED' || row.status === 'REDEEMED' || row.used_count >= row.max_uses) {
        const errMsg = !row ? 'Ключ не найден' : row.status === 'DISABLED' ? 'Заблокирован' : 'Уже активирован';
        db.prepare(`
          INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(taskNumber, code, tag, row ? row.plan_name : 'Неизвестно', 'ERROR', errMsg, null, now);

        results.push({ cdk: code, success: false, error: errMsg });
        continue;
      }

      const pendingTask = db.prepare("SELECT * FROM tasks WHERE cdk_key = ? AND status = 'PROCESSING' LIMIT 1").get(code);
      if (pendingTask) {
        results.push({ cdk: code, success: true, status: 'PROCESSING', already_processing: true, plan: 'Верификация' });
        continue;
      }

      const isManual = getSetting('manual_activation_mode') !== 'false';
      if (isManual) {
        db.prepare(`
          INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at, code_from_email, code_requested)
          VALUES (?, ?, ?, 'Верификация', 'PROCESSING', 'Пакетная заявка принята. Ожидает подтверждения оператором.', NULL, ?, NULL, 0)
        `).run(taskNumber, code, tag, now);
        results.push({ cdk: code, success: true, status: 'PROCESSING', task_number: taskNumber, plan: 'Верификация' });
        continue;
      }

      const newApiKey = generateApiKey(apiPrefix);
      const newUsedCount = row.used_count + 1;
      const newStatus = newUsedCount >= row.max_uses ? 'REDEEMED' : 'ACTIVE';

      db.prepare(`
        UPDATE cdk_keys 
        SET status = ?, used_count = ?, api_key_issued = ?, activated_by = ?, redeemed_at = ?
        WHERE id = ?
      `).run(newStatus, newUsedCount, newApiKey, tag, now, row.id);

      db.prepare(`
        INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(taskNumber, code, tag, 'Верификация', 'SUCCESS', 'Пакетная верификация завершена', newApiKey, now);

      results.push({ cdk: code, success: true, status: 'SUCCESS', plan: 'Верификация' });
    }

    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Replace CDK (Замена)
app.post('/api/cdk/replace', (req, res) => {
  try {
    const { cdk } = req.body;
    if (!cdk) return res.status(400).json({ success: false, error: 'Введите CDK для замены' });

    const cleanCdk = cdk.trim().toUpperCase();
    const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(cleanCdk);

    if (!row) {
      return res.status(404).json({ success: false, error: 'Ключ CDK не найден' });
    }
    if (row.status === 'DISABLED') {
      return res.status(400).json({ success: false, error: 'Данный ключ заблокирован и не может быть заменён' });
    }

    const remainingUses = row.max_uses - row.used_count;
    if (remainingUses <= 0) {
      return res.status(400).json({ success: false, error: 'У этого ключа не осталось доступных использований' });
    }

    const now = new Date().toISOString();
    const newKey = generateCdkCode('CLAUDE');

    // Create replacement key
    db.prepare(`
      INSERT INTO cdk_keys (key_code, plan_name, status, max_uses, used_count, notes, created_at)
      VALUES (?, ?, 'ACTIVE', ?, 0, ?, ?)
    `).run(newKey, row.plan_name, remainingUses, `Замена ключа ${cleanCdk}`, now);

    // Disable old key
    db.prepare("UPDATE cdk_keys SET status = 'DISABLED', notes = ? WHERE id = ?").run(`Заменён на ${newKey}`, row.id);

    res.json({
      success: true,
      old_cdk: cleanCdk,
      new_cdk: newKey,
      plan: row.plan_name,
      remaining_uses: remainingUses
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9. Merge CDKs (Объединение)
app.post('/api/cdk/merge', (req, res) => {
  try {
    const { cdks } = req.body;
    if (!Array.isArray(cdks) || cdks.length < 2) {
      return res.status(400).json({ success: false, error: 'Укажите минимум 2 ключа для объединения' });
    }

    let totalRemaining = 0;
    let commonPlan = '';
    const validRows = [];

    for (const rawCode of cdks) {
      const code = String(rawCode).trim().toUpperCase();
      if (!code) continue;
      const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(code);
      if (!row || row.status === 'DISABLED' || row.status === 'REDEEMED' || row.used_count >= row.max_uses) {
        return res.status(400).json({ success: false, error: `Ключ ${code} недействителен или исчерпан` });
      }
      validRows.push(row);
      totalRemaining += (row.max_uses - row.used_count);
      if (!commonPlan) commonPlan = row.plan_name;
    }

    const now = new Date().toISOString();
    const newMergedKey = generateCdkCode('CLAUDE-MERGED');

    // Create merged key
    db.prepare(`
      INSERT INTO cdk_keys (key_code, plan_name, status, max_uses, used_count, notes, created_at)
      VALUES (?, ?, 'ACTIVE', ?, 0, ?, ?)
    `).run(newMergedKey, commonPlan || 'Claude Combined Access', totalRemaining, `Объединение ${validRows.map(r => r.key_code).join(', ')}`, now);

    // Disable old keys
    for (const r of validRows) {
      db.prepare("UPDATE cdk_keys SET status = 'DISABLED', notes = ? WHERE id = ?").run(`Объединён в ${newMergedKey}`, r.id);
    }

    res.json({
      success: true,
      merged_cdk: newMergedKey,
      total_uses: totalRemaining,
      merged_count: validRows.length
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 10. Split CDK (Разделение)
app.post('/api/cdk/split', (req, res) => {
  try {
    const { cdk, parts = 2 } = req.body;
    const numParts = Math.min(Math.max(parseInt(parts) || 2, 2), 20);

    if (!cdk) return res.status(400).json({ success: false, error: 'Укажите ключ для разделения' });

    const cleanCdk = cdk.trim().toUpperCase();
    const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(cleanCdk);

    if (!row || row.status === 'DISABLED' || row.status === 'REDEEMED') {
      return res.status(400).json({ success: false, error: 'Ключ не найден или неактивен' });
    }

    const remainingUses = row.max_uses - row.used_count;
    if (remainingUses < numParts) {
      return res.status(400).json({
        success: false,
        error: `Недостаточно использований для разделения на ${numParts}. Осталось: ${remainingUses}`
      });
    }

    const usesPerPart = Math.floor(remainingUses / numParts);
    const remainder = remainingUses % numParts;
    const now = new Date().toISOString();
    const createdKeys = [];

    for (let i = 0; i < numParts; i++) {
      const partUses = usesPerPart + (i === 0 ? remainder : 0);
      const newKey = generateCdkCode('CLAUDE-PART');
      db.prepare(`
        INSERT INTO cdk_keys (key_code, plan_name, status, max_uses, used_count, notes, created_at)
        VALUES (?, ?, 'ACTIVE', ?, 0, ?, ?)
      `).run(newKey, row.plan_name, partUses, `Часть ${i + 1} от ${cleanCdk}`, now);
      createdKeys.push({ cdk: newKey, uses: partUses });
    }

    // Disable old key
    db.prepare("UPDATE cdk_keys SET status = 'DISABLED', notes = ? WHERE id = ?").run(`Разделён на ${numParts} частей`, row.id);

    res.json({
      success: true,
      original_cdk: cleanCdk,
      parts: createdKeys
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ----------------------------------------------------
// RESELLER API v1 (for partner bots and stores)
// ----------------------------------------------------

// CDK Client Auth Middleware (CDK as Bearer or X-CDK-Key or Reseller Token)
function requireCdkAuth(req, res, next) {
  let cdk = req.headers['authorization']?.replace('Bearer ', '') || req.headers['x-cdk-key'] || req.query.cdk;
  if (!cdk) {
    return res.status(401).json({ success: false, error_code: 'missing_cdk', message: 'Missing or invalid CDK or API key.' });
  }
  cdk = String(cdk).trim();

  // Check if credentials match a reseller token
  const resellerRow = db.prepare('SELECT * FROM reseller_tokens WHERE token = ? AND is_active = 1').get(cdk);
  if (resellerRow) {
    req.reseller = resellerRow;
    req.isResellerToken = true;
    return next();
  }

  const upperCdk = cdk.toUpperCase();
  const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(upperCdk);
  if (!row) {
    return res.status(401).json({ success: false, error_code: 'invalid_cdk', message: 'CDK or API key not found.' });
  }
  if (row.status === 'DISABLED') {
    return res.status(403).json({ success: false, error_code: 'disabled_cdk', message: 'Disabled CDK.' });
  }
  req.cdkRow = row;
  next();
}

// ----------------------------------------------------
// RESELLER API v1 (Clean CDK & API Key Distribution)
// ----------------------------------------------------

// 1. GET /balance
app.get('/api/v1/balance', requireCdkAuth, (req, res) => {
  try {
    if (req.isResellerToken) {
      return res.json({
        success: true,
        product: 'claude_cdk',
        partner_name: req.reseller.name,
        price_per_verification: req.reseller.price_per_verif || 25.00,
        total_uses: 9999,
        used_uses: 0,
        remaining_uses: 9999
      });
    }
    const row = req.cdkRow;
    const remaining = Math.max(row.max_uses - row.used_count, 0);
    res.json({
      success: true,
      product: 'claude_cdk',
      price_per_verification: 25.00,
      total_uses: row.max_uses,
      used_uses: row.used_count,
      remaining_uses: remaining
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. POST /tasks (Activate 1 task / generate Claude API key - NO 2FA, NO password)
app.post('/api/v1/tasks', requireCdkAuth, (req, res) => {
  try {
    const { client_id, note } = req.body;
    const tag = (client_id || note || 'API_Client').trim();
    const taskNumber = Math.floor(1000 + Math.random() * 9000);
    const now = new Date().toISOString();
    const apiPrefix = getSetting('api_prefix') || 'sk-ant-api03-';
    const newApiKey = generateApiKey(apiPrefix);

    if (req.isResellerToken) {
      db.prepare(`
        INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
        VALUES (?, ?, ?, 'Верификация', 'SUCCESS', ?, ?, ?)
      `).run(taskNumber, req.reseller.token, tag, `Партнёр: ${req.reseller.name} ($${req.reseller.price_per_verif})`, newApiKey, now);

      return res.status(201).json({
        success: true,
        task: {
          task_id: taskNumber,
          client_id: tag,
          status: 'success',
          api_key: newApiKey,
          plan: 'Верификация',
          price_per_verification: req.reseller.price_per_verif || 25.00,
          remaining_uses: 9999,
          created_at: now
        }
      });
    }

    const row = req.cdkRow;
    const remaining = row.max_uses - row.used_count;
    if (remaining <= 0 || row.status === 'REDEEMED') {
      return res.status(409).json({ success: false, error_code: 'no_remaining_uses', message: 'No remaining uses for this CDK.' });
    }

    const newUsed = row.used_count + 1;
    const newStatus = newUsed >= row.max_uses ? 'REDEEMED' : 'ACTIVE';
    db.prepare('UPDATE cdk_keys SET status = ?, used_count = ?, api_key_issued = ?, activated_by = ?, redeemed_at = ? WHERE id = ?')
      .run(newStatus, newUsed, newApiKey, tag, now, row.id);

    db.prepare(`
      INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
      VALUES (?, ?, ?, ?, 'SUCCESS', 'Активировано через Reseller API', ?, ?)
    `).run(taskNumber, row.key_code, tag, row.plan_name, newApiKey, now);

    res.status(201).json({
      success: true,
      task: {
        task_id: taskNumber,
        client_id: tag,
        status: 'success',
        api_key: newApiKey,
        plan: row.plan_name,
        price_per_verification: 25.00,
        remaining_uses: row.max_uses - newUsed,
        created_at: now
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. GET /tasks/:task_id
app.get('/api/v1/tasks/:task_id', requireCdkAuth, (req, res) => {
  try {
    const row = req.cdkRow;
    const task = db.prepare('SELECT * FROM tasks WHERE task_number = ? AND cdk_key = ?').get(req.params.task_id, row.key_code);
    if (!task) {
      return res.status(404).json({ success: false, error_code: 'task_not_found', message: 'Task does not belong to this CDK.' });
    }
    const remaining = Math.max(row.max_uses - row.used_count, 0);
    res.json({
      success: true,
      task: {
        task_id: task.task_number,
        client_id: task.account_tag,
        status: task.status === 'SUCCESS' ? 'success' : 'failed',
        message: task.message,
        api_key: task.api_key,
        remaining_uses: remaining
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. GET /tasks?limit=50
app.get('/api/v1/tasks', requireCdkAuth, (req, res) => {
  try {
    const row = req.cdkRow;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const tasks = db.prepare('SELECT * FROM tasks WHERE cdk_key = ? ORDER BY id DESC LIMIT ?').all(row.key_code, limit);
    res.json({ success: true, tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. POST /batch/check
app.post('/api/v1/batch/check', (req, res) => {
  try {
    const { cdks } = req.body;
    if (!Array.isArray(cdks)) {
      return res.status(400).json({ success: false, error: 'cdks array expected' });
    }

    const results = cdks.map(c => {
      const code = String(c).trim().toUpperCase();
      if (!code) return null;
      const row = db.prepare('SELECT key_code, plan_name, status, max_uses, used_count FROM cdk_keys WHERE key_code = ?').get(code);
      if (!row) {
        return { cdk: code, valid: false, reason: 'Not found' };
      }
      if (row.status === 'DISABLED') {
        return { cdk: code, valid: false, reason: 'Disabled' };
      }
      return {
        cdk: code,
        valid: row.status === 'ACTIVE' && row.used_count < row.max_uses,
        total_uses: row.max_uses,
        used_uses: row.used_count,
        remaining_uses: Math.max(row.max_uses - row.used_count, 0)
      };
    }).filter(Boolean);

    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. POST /batch/tasks
app.post('/api/v1/batch/tasks', (req, res) => {
  try {
    const { entries } = req.body;
    if (!Array.isArray(entries)) {
      return res.status(400).json({ success: false, error: 'entries array expected' });
    }

    const apiPrefix = getSetting('api_prefix') || 'sk-ant-api03-';
    const now = new Date().toISOString();
    const tasks = [];

    for (const item of entries) {
      const code = String(item.cdk || '').trim().toUpperCase();
      const tag = String(item.client_id || 'Batch_Client').trim();
      if (!code) continue;

      const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(code);
      const taskNumber = Math.floor(1000 + Math.random() * 9000);

      if (!row || row.status === 'DISABLED' || row.status === 'REDEEMED' || row.used_count >= row.max_uses) {
        tasks.push({ cdk: code, success: false, error: !row ? 'Not found' : 'No remaining uses' });
        continue;
      }

      const newApiKey = generateApiKey(apiPrefix);
      const newUsed = row.used_count + 1;
      const newStatus = newUsed >= row.max_uses ? 'REDEEMED' : 'ACTIVE';

      db.prepare('UPDATE cdk_keys SET status = ?, used_count = ?, api_key_issued = ?, activated_by = ?, redeemed_at = ? WHERE id = ?')
        .run(newStatus, newUsed, newApiKey, tag, now, row.id);

      db.prepare(`
        INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
        VALUES (?, ?, ?, ?, 'SUCCESS', 'Пакетная активация API', ?, ?)
      `).run(taskNumber, code, tag, row.plan_name, newApiKey, now);

      tasks.push({
        task_id: taskNumber,
        cdk: code,
        success: true,
        api_key: newApiKey,
        remaining_uses: row.max_uses - newUsed
      });
    }

    res.json({
      success: true,
      accepted: tasks.filter(t => t.success).length,
      rejected: tasks.filter(t => !t.success).length,
      total: entries.length,
      tasks
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. POST /batch/status (Track multiple tasks)
app.post('/api/v1/batch/status', (req, res) => {
  try {
    const { tasks } = req.body;
    if (!Array.isArray(tasks)) {
      return res.status(400).json({ success: false, error: 'tasks array expected' });
    }

    const results = tasks.map(t => {
      const code = String(t.cdk || '').trim().toUpperCase();
      const taskId = t.task_id;
      const row = db.prepare('SELECT * FROM tasks WHERE task_number = ? AND cdk_key = ?').get(taskId, code);
      if (!row) {
        return { cdk: code, task_id: taskId, status: 'not_found' };
      }
      return {
        cdk: code,
        task_id: row.task_number,
        status: row.status === 'SUCCESS' ? 'success' : 'failed',
        api_key: row.api_key,
        client_id: row.account_tag,
        created_at: row.created_at
      };
    });

    res.json({ success: true, tasks: results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Reseller: Create single CDK key for retail buyer (Telegram bot / FunPay)
app.post('/api/v1/reseller/create-key', requireReseller, (req, res) => {
  try {
    const { client_id = '', plan_name, note = '' } = req.body;
    const cleanClient = String(client_id).trim();
    const cleanNote = String(note).trim();
    const plan = (plan_name && plan_name.trim()) ? plan_name.trim() : (getSetting('default_plan_name') || 'Верификация');

    const newKey = generateCdkCode('CLAUDE');
    const now = new Date().toISOString();
    const noteText = `Реселлер: ${req.reseller.name}` + (cleanClient ? ` | Покупатель: ${cleanClient}` : '') + (cleanNote ? ` | ${cleanNote}` : '');

    db.prepare(`
      INSERT INTO cdk_keys (key_code, plan_name, status, max_uses, used_count, notes, created_at)
      VALUES (?, ?, 'ACTIVE', 1, 0, ?, ?)
    `).run(newKey, plan, noteText, now);

    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const activationUrl = `${protocol}://${host}`;

    res.status(201).json({
      success: true,
      cdk: newKey,
      activation_url: activationUrl,
      plan: plan,
      max_uses: 1,
      reseller: req.reseller.name,
      price: req.reseller.price_per_verif || 25.00,
      created_at: now
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Reseller: Batch create keys for FunPay bulk auto-delivery
app.post('/api/v1/reseller/create-batch', requireReseller, (req, res) => {
  try {
    const { count = 5, plan_name, note = '' } = req.body;
    const num = Math.min(Math.max(parseInt(count) || 1, 1), 100);
    const plan = (plan_name && plan_name.trim()) ? plan_name.trim() : (getSetting('default_plan_name') || 'Верификация');
    const cleanNote = String(note).trim();

    const now = new Date().toISOString();
    const keys = [];

    const insertStmt = db.prepare(`
      INSERT INTO cdk_keys (key_code, plan_name, status, max_uses, used_count, notes, created_at)
      VALUES (?, ?, 'ACTIVE', 1, 0, ?, ?)
    `);

    for (let i = 0; i < num; i++) {
      const code = generateCdkCode('CLAUDE');
      const noteText = `Реселлер (пакет): ${req.reseller.name}` + (cleanNote ? ` | ${cleanNote}` : '');
      insertStmt.run(code, plan, noteText, now);
      keys.push(code);
    }

    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const activationUrl = `${protocol}://${host}`;

    res.status(201).json({
      success: true,
      count: keys.length,
      keys,
      activation_url: activationUrl,
      plan: plan,
      reseller: req.reseller.name,
      price_per_key: req.reseller.price_per_verif || 25.00,
      created_at: now
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Reseller: Get current reseller profile & statistics
app.get('/api/v1/reseller/me', requireReseller, (req, res) => {
  try {
    const rName = req.reseller.name;
    const totalCreated = db.prepare("SELECT COUNT(*) as cnt FROM cdk_keys WHERE notes LIKE ?").get(`%${rName}%`).cnt;
    const totalRedeemed = db.prepare("SELECT COUNT(*) as cnt FROM cdk_keys WHERE notes LIKE ? AND status = 'REDEEMED'").get(`%${rName}%`).cnt;
    const totalActive = db.prepare("SELECT COUNT(*) as cnt FROM cdk_keys WHERE notes LIKE ? AND status = 'ACTIVE'").get(`%${rName}%`).cnt;

    res.json({
      success: true,
      reseller: {
        id: req.reseller.id,
        name: req.reseller.name,
        contact: req.reseller.contact,
        price_per_verif: req.reseller.price_per_verif,
        created_at: req.reseller.created_at,
        stats: {
          total_keys_created: totalCreated,
          total_keys_redeemed: totalRedeemed,
          total_keys_active: totalActive
        }
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Reseller: List keys generated by this reseller
app.get('/api/v1/reseller/keys', requireReseller, (req, res) => {
  try {
    const { status = '', limit = 100 } = req.query;
    const rName = req.reseller.name;
    let sql = "SELECT id, key_code, plan_name, status, max_uses, used_count, notes, created_at, redeemed_at FROM cdk_keys WHERE notes LIKE ?";
    const params = [`%${rName}%`];

    if (status) {
      sql += " AND status = ?";
      params.push(status.toUpperCase());
    }

    sql += " ORDER BY id DESC LIMIT ?";
    params.push(Math.min(parseInt(limit) || 100, 200));

    const keys = db.prepare(sql).all(...params);
    res.json({ success: true, keys });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/v1/reseller/activate', requireReseller, (req, res) => {
  try {
    const { cdk, client_id } = req.body;
    if (!cdk) {
      return res.status(400).json({ error: 'cdk is required' });
    }

    const cleanCdk = cdk.trim().toUpperCase();
    const tag = (client_id || `Reseller_${req.reseller.name}`).trim();
    const row = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(cleanCdk);

    const now = new Date().toISOString();
    const taskNumber = Math.floor(1000 + Math.random() * 9000);

    if (!row || row.status === 'DISABLED' || row.status === 'REDEEMED' || row.used_count >= row.max_uses) {
      return res.status(400).json({
        success: false,
        error: !row ? 'CDK not found' : row.status === 'DISABLED' ? 'CDK disabled' : 'CDK already redeemed'
      });
    }

    const apiPrefix = getSetting('api_prefix') || 'sk-ant-api03-';
    const newApiKey = generateApiKey(apiPrefix);
    const newUsedCount = row.used_count + 1;
    const newStatus = newUsedCount >= row.max_uses ? 'REDEEMED' : 'ACTIVE';

    db.prepare(`
      UPDATE cdk_keys 
      SET status = ?, used_count = ?, api_key_issued = ?, activated_by = ?, redeemed_at = ?
      WHERE id = ?
    `).run(newStatus, newUsedCount, newApiKey, tag, now, row.id);

    db.prepare(`
      INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(taskNumber, cleanCdk, tag, row.plan_name, 'SUCCESS', 'Активировано через Reseller API', newApiKey, now);

    res.json({
      success: true,
      api_key: newApiKey,
      plan: row.plan_name,
      activated_at: now
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/v1/reseller/check/:cdk', requireReseller, (req, res) => {
  try {
    const cleanCdk = req.params.cdk.trim().toUpperCase();
    const row = db.prepare('SELECT key_code, plan_name, status, max_uses, used_count, redeemed_at FROM cdk_keys WHERE key_code = ?').get(cleanCdk);

    if (!row) {
      return res.status(404).json({ success: false, error: 'CDK not found' });
    }

    // Check if task exists for this key
    const task = db.prepare('SELECT task_number, status, message, created_at FROM tasks WHERE cdk_key = ? ORDER BY id DESC LIMIT 1').get(cleanCdk);

    res.json({
      success: true,
      cdk: row.key_code,
      status: row.status,
      plan: row.plan_name,
      is_available: row.status === 'ACTIVE' && row.used_count < row.max_uses,
      verification_status: task ? task.status : (row.status === 'REDEEMED' ? 'SUCCESS' : 'WAITING_INPUT'),
      task_number: task ? task.task_number : null,
      verification_message: task ? task.message : null
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Self-service registration for partners wanting to take an API key and set their own price
app.post('/api/v1/reseller/register', (req, res) => {
  try {
    const { name, contact, price_per_verif } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Укажите название вашего сервиса или магазина' });
    }
    const cleanName = name.trim();
    const cleanContact = (contact || '').trim();
    let parsedPrice = parseFloat(price_per_verif);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      parsedPrice = 25.00;
    }

    const token = 'reseller_' + crypto.randomBytes(20).toString('hex');
    const now = new Date().toISOString();

    db.prepare('INSERT INTO reseller_tokens (token, name, contact, price_per_verif, created_at, is_active) VALUES (?, ?, ?, ?, ?, 1)')
      .run(token, cleanName, cleanContact, parsedPrice, now);

    res.status(201).json({
      success: true,
      token,
      name: cleanName,
      contact: cleanContact,
      price_per_verif: parsedPrice,
      message: 'API ключ успешно сгенерирован'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update resale price via API
app.post('/api/v1/reseller/set-price', requireReseller, (req, res) => {
  try {
    const { price } = req.body;
    const parsedPrice = parseFloat(price);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      return res.status(400).json({ success: false, error: 'Valid positive price is required' });
    }
    db.prepare('UPDATE reseller_tokens SET price_per_verif = ? WHERE id = ?')
      .run(parsedPrice, req.reseller.id);
    res.json({ success: true, price_per_verif: parsedPrice });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ----------------------------------------------------
// ADMIN API
// ----------------------------------------------------

// Admin Login (Supports Super Admin and Operators)
app.post('/api/admin/login', (req, res) => {
  try {
    const { username = '', password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, error: 'Введите пароль для входа' });
    }

    const inputHash = crypto.createHash('sha256').update(password).digest('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days
    const token = crypto.randomBytes(32).toString('hex');
    const cleanUsername = String(username).trim();

    // 1. Check if Super Admin login
    const storedAdminHash = getSetting('admin_password_hash');
    if ((!cleanUsername || cleanUsername.toLowerCase() === 'admin') && storedAdminHash === inputHash) {
      db.prepare(`
        INSERT INTO admin_sessions (token, user_id, username, role, allowed_tabs, created_at, expires_at)
        VALUES (?, NULL, 'admin', 'superadmin', '["all"]', ?, ?)
      `).run(token, now.toISOString(), expiresAt);

      return res.json({
        success: true,
        token,
        role: 'superadmin',
        username: 'admin',
        allowed_tabs: ['all'],
        expiresAt
      });
    }

    // 2. Check if Operator user from admin_users table
    if (cleanUsername) {
      const user = db.prepare('SELECT * FROM admin_users WHERE username = ?').get(cleanUsername);
      if (user && user.password_hash === inputHash) {
        let allowedTabs = ['tab-tasks'];
        try {
          allowedTabs = JSON.parse(user.allowed_tabs || '["tab-tasks"]');
        } catch {
          allowedTabs = ['tab-tasks'];
        }

        db.prepare(`
          INSERT INTO admin_sessions (token, user_id, username, role, allowed_tabs, created_at, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(token, user.id, user.username, user.role || 'operator', JSON.stringify(allowedTabs), now.toISOString(), expiresAt);

        return res.json({
          success: true,
          token,
          role: user.role || 'operator',
          username: user.username,
          allowed_tabs: allowedTabs,
          expiresAt
        });
      }
    }

    return res.status(401).json({ success: false, error: 'Неверный логин или пароль' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Current User Profile
app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({
    success: true,
    user: {
      username: req.adminSession.username,
      role: req.adminSession.role,
      allowed_tabs: req.adminSession.allowedTabs
    }
  });
});

// Admin Tasks Queue (Allowed for Super Admin and Operators with tab-tasks)
app.get('/api/admin/tasks', requireTab('tab-tasks'), (req, res) => {
  try {
    const { status = '', search = '', limit = 100 } = req.query;
    let query = 'SELECT * FROM tasks WHERE 1=1';
    const params = [];

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }
    if (search) {
      query += ' AND (cdk_key LIKE ? OR account_tag LIKE ? OR task_number LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    query += ' ORDER BY id DESC LIMIT ?';
    params.push(Number(limit) || 100);

    const tasks = db.prepare(query).all(...params);
    res.json({ success: true, tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Approve Task (Manual Approval + custom/auto API key)
app.post('/api/admin/tasks/:id/approve', requireTab('tab-tasks'), (req, res) => {
  try {
    const { id } = req.params;
    const { custom_api_key } = req.body;

    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Задача не найдена' });
    }

    const cdkRow = db.prepare('SELECT * FROM cdk_keys WHERE key_code = ?').get(task.cdk_key);
    const now = new Date().toISOString();
    const apiPrefix = getSetting('api_prefix') || 'sk-ant-api03-';

    const finalApiKey = (custom_api_key && custom_api_key.trim()) 
      ? custom_api_key.trim() 
      : generateApiKey(apiPrefix);

    if (cdkRow) {
      const newUsed = cdkRow.used_count + 1;
      const newStatus = newUsed >= cdkRow.max_uses ? 'REDEEMED' : 'ACTIVE';
      db.prepare(`
        UPDATE cdk_keys 
        SET status = ?, used_count = ?, api_key_issued = ?, activated_by = ?, redeemed_at = ?
        WHERE id = ?
      `).run(newStatus, newUsed, finalApiKey, task.account_tag, now, cdkRow.id);
    }

    db.prepare(`
      UPDATE tasks 
      SET status = 'SUCCESS', message = 'Верификация прошла успешно', api_key = ?
      WHERE id = ?
    `).run(finalApiKey, id);

    res.json({
      success: true,
      message: 'Заявка успешно подтверждена'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Reject Task
app.post('/api/admin/tasks/:id/reject', requireTab('tab-tasks'), (req, res) => {
  try {
    const { id } = req.params;
    const { reason = 'Заявка отклонена оператором' } = req.body;

    db.prepare(`
      UPDATE tasks 
      SET status = 'ERROR', message = ?
      WHERE id = ?
    `).run(reason, id);

    res.json({ success: true, message: 'Заявка отклонена' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Request Code from Customer (supports initial & repeat request)
app.post('/api/admin/tasks/:id/request-code', requireTab('tab-tasks'), (req, res) => {
  try {
    const { id } = req.params;
    const { repeat = false, note = '' } = req.body || {};
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Задача не найдена' });
    }

    const msg = note && String(note).trim()
      ? String(note).trim()
      : (repeat || task.code_from_email
        ? 'Поставщик повторно запросил новый код с почты. Пожалуйста, введите актуальный код.'
        : 'Поставщик запросил код с почты. Пожалуйста, введите код.');

    db.prepare('UPDATE tasks SET code_requested = 1, message = ? WHERE id = ?').run(msg, id);

    res.json({ success: true, message: 'Запрос кода отправлен клиенту' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Operators Management (Super Admin only)
app.get('/api/admin/operators', requireSuperAdmin, (req, res) => {
  try {
    const users = db.prepare('SELECT id, username, role, allowed_tabs, created_at FROM admin_users ORDER BY id DESC').all();
    const formatted = users.map(u => ({
      ...u,
      allowed_tabs: (() => {
        try { return JSON.parse(u.allowed_tabs); } catch { return ['tab-tasks']; }
      })()
    }));
    res.json({ success: true, operators: formatted });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/operators', requireSuperAdmin, (req, res) => {
  try {
    const { username, password, allowed_tabs = ['tab-tasks'] } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Укажите логин и пароль оператора' });
    }

    const cleanUsername = String(username).trim();
    if (cleanUsername.length < 3) {
      return res.status(400).json({ success: false, error: 'Логин должен содержать минимум 3 символа' });
    }

    const exists = db.prepare('SELECT id FROM admin_users WHERE username = ?').get(cleanUsername);
    if (exists || cleanUsername.toLowerCase() === 'admin') {
      return res.status(400).json({ success: false, error: 'Пользователь с таким логином уже существует' });
    }

    const hash = crypto.createHash('sha256').update(password).digest('hex');
    const tabsJson = Array.isArray(allowed_tabs) ? JSON.stringify(allowed_tabs) : JSON.stringify(['tab-tasks']);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO admin_users (username, password_hash, role, allowed_tabs, created_at)
      VALUES (?, ?, 'operator', ?, ?)
    `).run(cleanUsername, hash, tabsJson, now);

    res.json({ success: true, message: `Оператор «${cleanUsername}» успешно создан` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/admin/operators/:id', requireSuperAdmin, (req, res) => {
  try {
    const { id } = req.params;
    db.prepare('DELETE FROM admin_users WHERE id = ?').run(id);
    res.json({ success: true, message: 'Оператор удалён' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Stats
app.get('/api/admin/stats', requireTab('tab-overview'), (req, res) => {
  try {
    const totalKeys = db.prepare('SELECT COUNT(*) as cnt FROM cdk_keys').get().cnt;
    const activeKeys = db.prepare("SELECT COUNT(*) as cnt FROM cdk_keys WHERE status = 'ACTIVE'").get().cnt;
    const redeemedKeys = db.prepare("SELECT COUNT(*) as cnt FROM cdk_keys WHERE status = 'REDEEMED'").get().cnt;
    const totalTasks = db.prepare('SELECT COUNT(*) as cnt FROM tasks').get().cnt;
    const successfulTasks = db.prepare("SELECT COUNT(*) as cnt FROM tasks WHERE status = 'SUCCESS'").get().cnt;

    res.json({
      success: true,
      stats: {
        totalKeys,
        activeKeys,
        redeemedKeys,
        totalTasks,
        successfulTasks
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Keys List (with search, filter, pagination)
app.get('/api/admin/keys', requireTab('tab-keys'), (req, res) => {
  try {
    const { search = '', status = '', limit = 50, offset = 0 } = req.query;

    let query = 'SELECT * FROM cdk_keys WHERE 1=1';
    const params = [];

    if (search) {
      query += ' AND (key_code LIKE ? OR plan_name LIKE ? OR activated_by LIKE ? OR api_key_issued LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY id DESC LIMIT ? OFFSET ?';
    params.push(Number(limit), Number(offset));

    const keys = db.prepare(query).all(...params);

    // Total count for pagination
    let countQuery = 'SELECT COUNT(*) as total FROM cdk_keys WHERE 1=1';
    const countParams = [];
    if (search) {
      countQuery += ' AND (key_code LIKE ? OR plan_name LIKE ? OR activated_by LIKE ? OR api_key_issued LIKE ?)';
      const s = `%${search}%`;
      countParams.push(s, s, s, s);
    }
    if (status) {
      countQuery += ' AND status = ?';
      countParams.push(status);
    }
    const total = db.prepare(countQuery).get(...countParams).total;

    res.json({ success: true, keys, total });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Generate Keys (Batch)
app.post('/api/admin/generate-keys', requireTab('tab-generator'), (req, res) => {
  try {
    const { count = 1, prefix = 'CLAUDE', planName, maxUses = 1, notes = '' } = req.body;
    const num = Math.min(Math.max(parseInt(count) || 1, 1), 500);
    const plan = planName || getSetting('default_plan_name') || 'Верификация';

    const insertStmt = db.prepare(`
      INSERT INTO cdk_keys (key_code, plan_name, status, max_uses, used_count, notes, created_at)
      VALUES (?, ?, 'ACTIVE', ?, 0, ?, ?)
    `);

    const generated = [];
    const now = new Date().toISOString();

    for (let i = 0; i < num; i++) {
      let code;
      let attempts = 0;
      while (attempts < 10) {
        code = generateCdkCode(prefix || 'CLAUDE');
        try {
          insertStmt.run(code, plan, maxUses, notes, now);
          generated.push(code);
          break;
        } catch (e) {
          attempts++;
        }
      }
    }

    res.json({ success: true, count: generated.length, keys: generated, plan });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Delete Key
app.delete('/api/admin/keys/:id', requireTab('tab-keys'), (req, res) => {
  try {
    const { id } = req.params;
    db.prepare('DELETE FROM cdk_keys WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Toggle Key Status
app.put('/api/admin/keys/:id/status', requireTab('tab-keys'), (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!['ACTIVE', 'DISABLED', 'REDEEMED'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Неверный статус' });
    }
    db.prepare('UPDATE cdk_keys SET status = ? WHERE id = ?').run(status, id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Get Full Settings (Super Admin Only)
app.get('/api/admin/settings', requireSuperAdmin, (req, res) => {
  try {
    const settings = getAllSettings();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Save Settings (Super Admin Only)
app.post('/api/admin/settings', requireSuperAdmin, (req, res) => {
  try {
    const {
      site_title,
      page_heading,
      page_subheading,
      instructions_header,
      instructions_list,
      banner_alert,
      warning_text,
      support_link,
      docs_link,
      api_prefix,
      default_plan_name,
      new_admin_password,
      show_plan_badge,
      manual_activation_mode,
      processing_wait_time,
      cdk_price,
      buy_cdk_link,
      custom_form_fields,
      enabled_sections,
      custom_blocks,
      ui_config
    } = req.body;

    if (site_title !== undefined) setSetting('site_title', site_title);
    if (page_heading !== undefined) setSetting('page_heading', page_heading);
    if (page_subheading !== undefined) setSetting('page_subheading', page_subheading);
    if (instructions_header !== undefined) setSetting('instructions_header', instructions_header);
    if (banner_alert !== undefined) setSetting('banner_alert', banner_alert);
    if (warning_text !== undefined) setSetting('warning_text', warning_text);
    if (support_link !== undefined) setSetting('support_link', support_link);
    if (docs_link !== undefined) setSetting('docs_link', docs_link);
    if (api_prefix !== undefined) setSetting('api_prefix', api_prefix);
    if (default_plan_name !== undefined) setSetting('default_plan_name', default_plan_name);
    if (show_plan_badge !== undefined) setSetting('show_plan_badge', String(show_plan_badge));
    if (manual_activation_mode !== undefined) setSetting('manual_activation_mode', String(manual_activation_mode));
    if (processing_wait_time !== undefined) setSetting('processing_wait_time', String(processing_wait_time));
    if (cdk_price !== undefined) setSetting('cdk_price', String(cdk_price));
    if (buy_cdk_link !== undefined) setSetting('buy_cdk_link', String(buy_cdk_link));

    if (custom_form_fields !== undefined) {
      setSetting('custom_form_fields', typeof custom_form_fields === 'string' ? custom_form_fields : JSON.stringify(custom_form_fields));
    }
    if (enabled_sections !== undefined) {
      setSetting('enabled_sections', typeof enabled_sections === 'string' ? enabled_sections : JSON.stringify(enabled_sections));
    }
    if (custom_blocks !== undefined) {
      setSetting('custom_blocks', typeof custom_blocks === 'string' ? custom_blocks : JSON.stringify(custom_blocks));
    }
    if (ui_config !== undefined) {
      setSetting('ui_config', typeof ui_config === 'string' ? ui_config : JSON.stringify(ui_config));
    }

    if (instructions_list) {
      const listData = Array.isArray(instructions_list) ? JSON.stringify(instructions_list) : instructions_list;
      setSetting('instructions_list', listData);
    }

    if (new_admin_password && new_admin_password.trim().length >= 4) {
      const newHash = crypto.createHash('sha256').update(new_admin_password.trim()).digest('hex');
      setSetting('admin_password_hash', newHash);
    }

    res.json({ success: true, message: 'Настройки успешно сохранены' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Resellers Management
app.get('/api/admin/resellers', requireTab('tab-resellers'), (req, res) => {
  try {
    const resellers = db.prepare('SELECT * FROM reseller_tokens ORDER BY id DESC').all();
    res.json({ success: true, resellers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/resellers', requireTab('tab-resellers'), (req, res) => {
  try {
    const { name, contact, price_per_verif } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ success: false, error: 'Укажите имя партнёра' });

    const cleanName = name.trim();
    const cleanContact = (contact || '').trim();
    let parsedPrice = parseFloat(price_per_verif);
    if (isNaN(parsedPrice) || parsedPrice <= 0) parsedPrice = 25.00;

    const token = 'reseller_' + crypto.randomBytes(24).toString('hex');
    const now = new Date().toISOString();

    db.prepare('INSERT INTO reseller_tokens (token, name, contact, price_per_verif, created_at, is_active) VALUES (?, ?, ?, ?, ?, 1)')
      .run(token, cleanName, cleanContact, parsedPrice, now);

    res.json({ success: true, token, name: cleanName, contact: cleanContact, price_per_verif: parsedPrice });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/resellers/:id/price', requireTab('tab-resellers'), (req, res) => {
  try {
    const { price } = req.body;
    const parsedPrice = parseFloat(price);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      return res.status(400).json({ success: false, error: 'Некорректная цена' });
    }
    db.prepare('UPDATE reseller_tokens SET price_per_verif = ? WHERE id = ?').run(parsedPrice, req.params.id);
    res.json({ success: true, price_per_verif: parsedPrice });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/admin/resellers/:id', requireTab('tab-resellers'), (req, res) => {
  try {
    db.prepare('DELETE FROM reseller_tokens WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(` CLAUDE CDK GATEWAY RUNNING ON PORT ${PORT}`);
  console.log(` Client URL: http://localhost:${PORT}`);
  console.log(` Admin URL:  http://localhost:${PORT}/admin.html`);
  console.log(` Default Admin Password: admin123`);
  console.log(`===============================================`);
});
