(() => {
  const byId = id => document.getElementById(id);

  const DEFAULT_UI_CONFIG = {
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
    wait_banner_text: '⏳ Заявка принята в работу (5–20 минут). Если на почту пришёл код — отправьте его ниже. Если по предыдущему коду никто ничего не сделал или пришёл новый — можно отправить код повторно сюда же.',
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
  };

  const FIELD_MAP = [
    ['ed-brand-name', 'brand_name'],
    ['ed-header-badge', 'header_badge'],
    ['ed-accent-color', 'accent_color'],
    ['ed-default-prefix', 'default_key_prefix'],
    ['ed-hero-title', 'hero_title'],
    ['ed-hero-subtitle', 'hero_subtitle'],
    ['ed-guide-btn-text', 'guide_btn_text'],
    ['ed-signal-idle', 'signal_idle_text'],
    ['ed-tab-single', 'tab_single_label'],
    ['ed-tab-batch', 'tab_batch_label'],
    ['ed-tab-check', 'tab_check_label'],
    ['ed-single-title', 'single_title'],
    ['ed-single-subtitle', 'single_subtitle'],
    ['ed-key-label', 'key_label'],
    ['ed-key-placeholder', 'key_placeholder'],
    ['ed-email-label', 'email_label'],
    ['ed-email-placeholder', 'email_placeholder'],
    ['ed-password-label', 'password_label'],
    ['ed-password-placeholder', 'password_placeholder'],
    ['ed-form-hint', 'form_hint'],
    ['ed-submit-btn', 'submit_btn_text'],
    ['ed-pending-title', 'pending_title'],
    ['ed-wait-banner', 'wait_banner_text'],
    ['ed-complete-title', 'complete_title'],
    ['ed-complete-subtitle', 'complete_subtitle'],
    ['ed-batch-title', 'batch_title'],
    ['ed-batch-subtitle', 'batch_subtitle'],
    ['ed-check-title', 'check_title'],
    ['ed-check-subtitle', 'check_subtitle'],
    ['ed-history-title', 'history_title'],
    ['ed-history-subtitle', 'history_subtitle'],
    ['ed-help-title', 'help_card_title'],
    ['ed-help-subtitle', 'help_card_subtitle'],
    ['ed-footer-left', 'footer_left'],
    ['ed-footer-right', 'footer_right'],
    ['ed-guide-title', 'guide_title'],
    ['ed-g1-t', 'guide_step1_title'],
    ['ed-g1-p', 'guide_step1_text'],
    ['ed-g2-t', 'guide_step2_title'],
    ['ed-g2-p', 'guide_step2_text'],
    ['ed-g3-t', 'guide_step3_title'],
    ['ed-g3-p', 'guide_step3_text']
  ];

  const TOGGLE_KEYS = Object.keys(DEFAULT_UI_CONFIG.blocks);
  let customBlocks = [];

  function showEditorMsg(msg, tone = 'success') {
    const box = byId('editor-feedback');
    if (!box) return;
    box.textContent = msg;
    box.dataset.tone = tone;
    box.hidden = false;
    setTimeout(() => { box.hidden = true; }, 4500);
  }

  function renderCustomBlocksEditor() {
    const list = byId('custom-blocks-editor-list');
    if (!list) return;
    list.replaceChildren();

    if (!customBlocks.length) {
      const empty = document.createElement('p');
      empty.style.cssText = 'font-size: 13px; color: var(--muted);';
      empty.textContent = 'Дополнительных блоков пока нет. Нажмите «＋ Добавить блок», чтобы создать объявление, ссылку на Telegram или правила.';
      list.append(empty);
      return;
    }

    customBlocks.forEach((b, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'custom-block-item';
      wrap.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="font-size:13px;">Блок #${idx + 1}</strong>
          <button type="button" class="text-button" data-del-block="${idx}" style="color:var(--bad); font-size:12px;">✕ Удалить</button>
        </div>
        <div class="editor-grid">
          <div class="editor-field"><label>Заголовок</label><input type="text" data-cb-field="title" data-idx="${idx}" value="${(b.title || '').replace(/"/g, '&quot;')}"></div>
          <div class="editor-field"><label>Расположение</label>
            <select data-cb-field="position" data-idx="${idx}">
              <option value="sidebar" ${b.position === 'sidebar' ? 'selected' : ''}>Справа (в боковой панели)</option>
              <option value="above_form" ${b.position === 'above_form' ? 'selected' : ''}>Над формой (на всю ширину)</option>
              <option value="below_form" ${b.position === 'below_form' ? 'selected' : ''}>Под формой верификации</option>
            </select>
          </div>
          <div class="editor-field" style="grid-column: 1 / -1;"><label>Текст блока</label><textarea rows="2" data-cb-field="text" data-idx="${idx}">${b.text || ''}</textarea></div>
          <div class="editor-field"><label>Текст кнопки-ссылки (необязательно)</label><input type="text" data-cb-field="link_label" data-idx="${idx}" value="${(b.link_label || '').replace(/"/g, '&quot;')}" placeholder="Написать в Telegram"></div>
          <div class="editor-field"><label>URL ссылки (необязательно)</label><input type="url" data-cb-field="link_url" data-idx="${idx}" value="${(b.link_url || '').replace(/"/g, '&quot;')}" placeholder="https://t.me/username"></div>
          <div class="editor-field"><label>Стиль карточки</label>
            <select data-cb-field="tone" data-idx="${idx}">
              <option value="default" ${(!b.tone || b.tone === 'default') ? 'selected' : ''}>Обычная (белая)</option>
              <option value="ok" ${b.tone === 'ok' ? 'selected' : ''}>Зелёная (акцент)</option>
              <option value="warn" ${b.tone === 'warn' ? 'selected' : ''}>Жёлтая (важное)</option>
            </select>
          </div>
        </div>
      `;
      list.append(wrap);
    });

    list.querySelectorAll('[data-cb-field]').forEach(el => {
      const handler = () => {
        const idx = Number(el.dataset.idx);
        if (customBlocks[idx]) customBlocks[idx][el.dataset.cbField] = el.value;
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });

    list.querySelectorAll('[data-del-block]').forEach(btn => {
      btn.addEventListener('click', () => {
        customBlocks.splice(Number(btn.dataset.delBlock), 1);
        renderCustomBlocksEditor();
      });
    });
  }

  function populateEditor(cfg) {
    const merged = {
      ...DEFAULT_UI_CONFIG,
      ...(cfg || {}),
      blocks: { ...DEFAULT_UI_CONFIG.blocks, ...((cfg && cfg.blocks) || {}) }
    };

    FIELD_MAP.forEach(([elId, key]) => {
      const el = byId(elId);
      if (el) el.value = merged[key] ?? '';
    });

    const picker = byId('ed-accent-picker');
    if (picker && /^#[0-9a-fA-F]{6}$/.test(merged.accent_color)) {
      picker.value = merged.accent_color;
    }

    TOGGLE_KEYS.forEach(k => {
      const cb = byId('tg-' + k);
      if (cb) cb.checked = merged.blocks[k] !== false;
    });

    customBlocks = Array.isArray(merged.custom_blocks) ? merged.custom_blocks.map(b => ({ ...b })) : [];
    renderCustomBlocksEditor();

    if (merged.brand_name && byId('admin-brand-name')) {
      byId('admin-brand-name').textContent = merged.brand_name;
    }
    if (merged.default_key_prefix && byId('key-prefix')) {
      byId('key-prefix').value = merged.default_key_prefix;
    }
  }

  function collectEditorConfig() {
    const cfg = { ...DEFAULT_UI_CONFIG, blocks: {}, custom_blocks: customBlocks };
    FIELD_MAP.forEach(([elId, key]) => {
      const el = byId(elId);
      if (el) cfg[key] = el.value;
    });
    TOGGLE_KEYS.forEach(k => {
      const cb = byId('tg-' + k);
      cfg.blocks[k] = cb ? cb.checked : true;
    });
    return cfg;
  }

  async function saveEditorConfig() {
    const cfg = collectEditorConfig();
    const newPass = byId('ed-new-password')?.value.trim() || '';
    const payload = {
      site_title: cfg.brand_name,
      page_heading: cfg.hero_title,
      page_subheading: cfg.hero_subtitle,
      ui_config: cfg
    };
    if (newPass.length >= 4) payload.new_admin_password = newPass;

    try {
      const res = await window.adminAuthFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        if (byId('ed-new-password')) byId('ed-new-password').value = '';
        if (byId('admin-brand-name')) byId('admin-brand-name').textContent = cfg.brand_name;
        if (byId('key-prefix')) byId('key-prefix').value = cfg.default_key_prefix || 'VERIF-';
        showEditorMsg('✓ Все настройки и блоки сайта успешно сохранены и уже применены!', 'success');
      } else {
        showEditorMsg(data.error || 'Ошибка сохранения настроек', 'error');
      }
    } catch {
      showEditorMsg('Ошибка соединения при сохранении', 'error');
    }
  }

  window.loadSiteEditorConfig = async () => {
    try {
      const res = await window.adminAuthFetch('/api/admin/settings');
      const data = await res.json();
      if (data.success && data.settings) {
        populateEditor(data.settings.ui_config || {});
      }
    } catch {}
  };

  // Color picker <-> text input sync
  byId('ed-accent-picker')?.addEventListener('input', e => {
    const txt = byId('ed-accent-color');
    if (txt) txt.value = e.target.value;
  });
  byId('ed-accent-color')?.addEventListener('input', e => {
    const picker = byId('ed-accent-picker');
    if (picker && /^#[0-9a-fA-F]{6}$/.test(e.target.value)) picker.value = e.target.value;
  });

  byId('btn-add-custom-block')?.addEventListener('click', () => {
    customBlocks.push({
      id: 'cb_' + Date.now(),
      title: 'Важная информация',
      text: 'Напишите здесь ваш текст, контакты или условия.',
      link_label: '',
      link_url: '',
      position: 'sidebar',
      tone: 'default'
    });
    renderCustomBlocksEditor();
  });

  byId('site-editor-form')?.addEventListener('submit', e => {
    e.preventDefault();
    saveEditorConfig();
  });
  byId('btn-save-cfg-top')?.addEventListener('click', saveEditorConfig);

  byId('btn-reset-cfg')?.addEventListener('click', () => {
    if (!confirm('Сбросить все тексты и блоки сайта к стандартным настройкам Verif?')) return;
    populateEditor(DEFAULT_UI_CONFIG);
    saveEditorConfig();
  });

  byId('btn-export-cfg')?.addEventListener('click', async () => {
    const json = JSON.stringify(collectEditorConfig(), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      showEditorMsg('✓ Конфигурация сайта (JSON) скопирована в буфер обмена — можно передать партнёру или сохранить!', 'success');
    } catch {
      prompt('Скопируйте JSON настроек:', json);
    }
  });

  byId('btn-import-cfg')?.addEventListener('click', () => {
    const raw = prompt('Вставьте JSON конфигурации сайта:');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      populateEditor(parsed);
      saveEditorConfig();
    } catch {
      showEditorMsg('Неверный формат JSON', 'error');
    }
  });
})();
