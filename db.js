const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Ensure data directory exists
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'database.sqlite');
const db = new DatabaseSync(dbPath);

// Enable WAL mode for performance
db.exec('PRAGMA journal_mode = WAL;');

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS cdk_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_code TEXT UNIQUE NOT NULL,
    plan_name TEXT NOT NULL DEFAULT 'Claude Pro 3.5 — 1 Месяц',
    status TEXT NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, REDEEMED, DISABLED
    max_uses INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    api_key_issued TEXT,
    activated_by TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    redeemed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_number INTEGER NOT NULL,
    cdk_key TEXT NOT NULL,
    account_tag TEXT,
    plan_name TEXT NOT NULL,
    status TEXT NOT NULL, -- SUCCESS, ERROR, PROCESSING
    message TEXT,
    api_key TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reseller_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    contact TEXT DEFAULT '',
    price_per_verif REAL NOT NULL DEFAULT 25.00,
    created_at TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER,
    username TEXT DEFAULT 'admin',
    role TEXT NOT NULL DEFAULT 'superadmin',
    allowed_tabs TEXT NOT NULL DEFAULT '["all"]',
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'operator',
    allowed_tabs TEXT NOT NULL DEFAULT '["tab-tasks"]',
    created_at TEXT NOT NULL
  );
`);

// Add columns if table already existed without them
try { db.exec("ALTER TABLE admin_sessions ADD COLUMN user_id INTEGER;"); } catch(e) {}
try { db.exec("ALTER TABLE admin_sessions ADD COLUMN username TEXT DEFAULT 'admin';"); } catch(e) {}
try { db.exec("ALTER TABLE admin_sessions ADD COLUMN role TEXT DEFAULT 'superadmin';"); } catch(e) {}
try { db.exec("ALTER TABLE admin_sessions ADD COLUMN allowed_tabs TEXT DEFAULT '[\"all\"]';"); } catch(e) {}
try { db.exec("ALTER TABLE reseller_tokens ADD COLUMN contact TEXT DEFAULT '';"); } catch(e) {}
try { db.exec("ALTER TABLE reseller_tokens ADD COLUMN price_per_verif REAL DEFAULT 25.00;"); } catch(e) {}
try { db.exec("ALTER TABLE tasks ADD COLUMN code_from_email TEXT;"); } catch(e) {}
try { db.exec("ALTER TABLE tasks ADD COLUMN code_requested INTEGER DEFAULT 0;"); } catch(e) {}

// Default settings helper
function initDefaultSettings() {
  const defaults = {
    site_title: 'Claude Verif',
    page_heading: 'Верификация ключей Verif',
    page_subheading: 'Активируйте ключ Verif и пройдите верификацию аккаунта',
    instructions_header: 'ИНСТРУКЦИЯ И ТРЕБОВАНИЯ',
    instructions_list: JSON.stringify([
      'Введите ваш ключ Verif в поле активации.',
      'Укажите Email и Пароль. Код с почты можно ввести позже, когда оператор начнёт вход.',
      'Нажмите кнопку «Отправить на верификацию». Заявка передаётся оператору (ожидание 5–20 минут).',
      'Как только оператор запросит или проверит код, верификация будет завершена.',
      'Статус обновится на «Верификация прошла успешно». История отображается справа.'
    ]),
    banner_alert: 'Инструкция всегда видна — прочитайте перед верификацией',
    warning_text: 'Обратите внимание: каждый ключ Verif может быть использован строго один раз. В случае ошибки проверьте правильность ввода символов.',
    support_link: 'https://t.me/support',
    docs_link: 'https://docs.anthropic.com',
    admin_password_hash: crypto.createHash('sha256').update('admin123').digest('hex'),
    api_prefix: 'sk-ant-api03-',
    default_plan_name: 'Верификация',
    show_plan_badge: 'false',
    manual_activation_mode: 'true',
    processing_wait_time: '5–20 минут',
    cdk_price: '$25',
    buy_cdk_link: 'https://t.me/support',
    custom_form_fields: JSON.stringify([
      { id: 'field_0', label: 'Контактный Email', placeholder: 'client@gmail.com', required: true },
      { id: 'field_1', label: 'Пароль', placeholder: 'Введите пароль от аккаунта...', required: true },
      { id: 'field_2', label: 'Код с почты', placeholder: 'Если ещё не пришёл — оставьте пустым (можно ввести позже)', required: false }
    ]),
    enabled_sections: JSON.stringify({
      banner_alert: true,
      nav_pills: true,
      left_column: true,
      instructions_box: true,
      warning_box: true,
      quick_links: true,
      right_column: true,
      show_plan_badge: false
    }),
    custom_blocks: JSON.stringify([]),
    ui_config: JSON.stringify({
      brand_name: 'Claude Verif',
      header_badge: 'Верификация активна',
      accent_color: '#5730ad',
      hero_title: 'Верификация\nключей Verif',
      hero_subtitle: 'Активируйте ключ Verif, отправьте данные на верификацию или проверьте статус ключей.',
      guide_btn_text: 'Как это работает',
      signal_idle_text: 'Ожидает заявку',
      tab_single_label: 'Один ключ',
      tab_batch_label: 'Пакетный режим',
      tab_check_label: 'Проверка',
      single_title: 'Пройти верификацию',
      single_subtitle: 'Укажите ключ Verif и данные для верификации. Код с почты можно ввести позже.',
      step1_label: 'Заявка',
      step2_label: 'Обработка и код',
      step3_label: 'Готово',
      key_label: 'Ключ Verif',
      key_placeholder: 'VERIF-XXXX-XXXX',
      email_label: 'Электронная почта',
      email_placeholder: 'client@example.com',
      password_label: 'Пароль от аккаунта',
      password_placeholder: 'Пароль от аккаунта',
      form_hint: 'Укажите контактную почту и пароль аккаунта для проведения верификации оператором.',
      submit_btn_text: 'Отправить на верификацию',
      pending_title: 'Заявка на верификацию в обработке',
      wait_banner_text: '⏳ Заявка принята в работу: подтверждение оператором занимает от 5 до 20 минут. Если потребуется код подтверждения — введите его в поле ниже.',
      code_label: 'Код из письма (если поступил)',
      code_placeholder: 'Код с почты',
      code_btn_text: 'Отправить код',
      complete_title: 'Верификация пройдена успешно',
      complete_subtitle: 'Ключ Verif подтверждён оператором и активирован в системе.',
      batch_title: 'Пакетный режим Verif',
      batch_subtitle: 'Вставьте ключи Verif списком (по одному в строке) для пакетной проверки.',
      batch_btn_text: 'Проверить список',
      check_title: 'Проверить статус Verif',
      check_subtitle: 'Посмотрите, доступен ли ключ Verif, находится в обработке, активирован или заблокирован.',
      check_btn_text: 'Проверить статус',
      history_title: 'История верификаций',
      history_subtitle: 'Отслеживание ваших заявок',
      help_card_title: 'Первый раз здесь?',
      help_card_subtitle: 'Инструкция по верификации',
      guide_title: 'Как пройти верификацию',
      guide_step1_title: 'Отправьте заявку',
      guide_step1_text: 'Укажите ваш ключ Verif, почту и пароль от аккаунта для входа.',
      guide_step2_title: 'Ожидайте подтверждения',
      guide_step2_text: 'Оператор обрабатывает заявку (5–20 минут). Если на почту поступит код, введите его в форме.',
      guide_step3_title: 'Получите результат',
      guide_step3_text: 'После проверки статус ключа Verif в истории сменится на «Активирован».',
      footer_left: 'Claude Verif',
      footer_right: 'Официальная платформа верификации Verif',
      default_key_prefix: 'VERIF-',
      blocks: {
        show_header_badge: true,
        show_nav_docs: true,
        show_nav_admin: true,
        show_hero: true,
        show_signal: true,
        show_guide_link: true,
        show_stepper: true,
        show_password_field: true,
        show_example_btn: true,
        show_tab_batch: true,
        show_tab_check: true,
        show_history: true,
        show_help_card: true,
        show_footer: true
      },
      custom_blocks: []
    })
  };

  const getStmt = db.prepare('SELECT value FROM site_settings WHERE key = ?');
  const setStmt = db.prepare('INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)');

  for (const [k, v] of Object.entries(defaults)) {
    setStmt.run(k, v);
  }

  // Create demo tasks and CDK keys if empty
  const countKeys = db.prepare('SELECT COUNT(*) as cnt FROM cdk_keys').get();
  if (countKeys.cnt === 0) {
    const insertKey = db.prepare(`
      INSERT INTO cdk_keys (key_code, plan_name, status, max_uses, used_count, api_key_issued, activated_by, created_at, redeemed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date().toISOString();
    // Demo ready-to-use keys
    insertKey.run('CLAUDE-DEMO-2026-KEY1', 'Claude 3.5 Sonnet — Полный', 'ACTIVE', 1, 0, null, null, now, null);
    insertKey.run('CLAUDE-DEMO-2026-KEY2', 'Claude 3.5 Sonnet — Полный', 'ACTIVE', 1, 0, null, null, now, null);
    insertKey.run('CLAUDE-PREMIUM-88X4-99A1', 'Claude Opus 3 — VIP 30 дней', 'ACTIVE', 1, 0, null, null, now, null);
    // Demo already redeemed key
    insertKey.run('CLAUDE-USED-4645-SUCCESS', 'Claude 3.5 Sonnet — Полный', 'REDEEMED', 1, 1, 'sk-ant-api03-demo99a18fa8b21c', 'client_alex@gmail.com', now, now);

    // Demo tasks matching the screenshot look
    const insertTask = db.prepare(`
      INSERT INTO tasks (task_number, cdk_key, account_tag, plan_name, status, message, api_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertTask.run(4645, 'CLAUDE-USED-4645-SUCCESS', 'client_alex@gmail.com', 'CLAUDE 3.5 — ПОЛНЫЙ', 'SUCCESS', 'План успешно активирован', 'sk-ant-api03-demo99a18fa8b21c', now);
    insertTask.run(4611, 'CLAUDE-ERR-SAMPLE-0001', 'sample_user@mail.ru', 'CLAUDE 3.5 — ПОЛНЫЙ', 'ERROR', 'Неверный CDK или ключ уже использован', null, now);
  }
}

initDefaultSettings();

module.exports = {
  db,
  getSetting(key) {
    const row = db.prepare('SELECT value FROM site_settings WHERE key = ?').get(key);
    return row ? row.value : null;
  },
  setSetting(key, value) {
    db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?').run(key, value, value);
  },
  getAllSettings() {
    const rows = db.prepare('SELECT key, value FROM site_settings').all();
    const result = {};
    for (const r of rows) {
      if (r.key === 'admin_password_hash') continue; // Don't expose hash
      try {
        result[r.key] = JSON.parse(r.value);
      } catch {
        result[r.key] = r.value;
      }
    }
    return result;
  }
};
