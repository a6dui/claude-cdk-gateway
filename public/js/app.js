// State and UI management for Claude CDK Gateway
let currentSettings = null;
let currentLanguage = localStorage.getItem('claude_gateway_lang') || 'ru';
let activeView = 'view-single';

// Complete i18n Dictionary
const i18n = {
  ru: {
    flag_btn: '<span>🇷🇺 RU ▾</span>',
    admin_btn: '<span>⚙️ АДМИН</span>',
    tab_single: 'Один ключ',
    tab_batch: 'Пакетный режим',
    tab_check: 'Проверить CDK',
    tab_tools: 'Замена • Объединение • Разделение',
    page_heading: 'Активация Claude CDK — Верификация',
    page_subheading: 'Активируйте доступ по вашему ключу CDK',
    heading_batch: 'Пакетная активация Claude CDK',
    heading_check: 'Проверка статуса Claude CDK',
    heading_manage: 'Управление ключами Claude CDK',
    banner_alert: 'Инструкция всегда видна — прочитайте перед активацией',
    inst_header: 'ИНСТРУКЦИЯ И ТРЕБОВАНИЯ',
    inst_sub: 'Внимательно ознакомьтесь с правилами активации ключа.',
    instructions_list: [
      'Введите ваш ключ CDK в поле активации и нажмите «Проверить».',
      'Укажите ваш контактный идентификатор (Email, Telegram @username или ID покупателя).',
      'Нажмите кнопку «НАЧАТЬ АКТИВАЦИЮ». Заявка отправится в обработку.',
      'После подтверждения оператором статус активации сменится на «УСПЕШНО».',
      'Верификация будет завершена. История недавних активаций отображается справа.'
    ],
    warning_title: '▲ Внимание:',
    warning_text: 'Каждый ключ CDK можно активировать только один раз. Внимательно проверяйте введённые символы.',
    docs_title: 'Документация',
    support_title: 'Поддержка',
    step_1: 'Проверка CDK',
    step_2: 'Обработка',
    step_3: 'Готово',
    form_title: 'ДАННЫЕ АКТИВАЦИИ CLAUDE',
    form_sub: 'Введите данные ниже. Проверка и верификация оператором занимает 5–20 минут.',
    cdk_label: 'CLAUDE CDK (КЛЮЧ АКТИВАЦИИ)',
    cdk_placeholder: 'Например: CLAUDE-DEMO-2026-KEY1',
    cdk_verify_btn: 'Проверить',
    notice_title: '▲ Проверьте ключ CDK',
    notice_desc: 'Убедитесь, что ключ введён без пробелов и лишних символов.',
    notice_btn: '📄 Инструкция',
    activate_btn: 'НАЧАТЬ АКТИВАЦИЮ',
    tasks_header: 'ОТСЛЕЖИВАЕМЫЕ ЗАДАЧИ',
    tasks_sub: 'История недавних активаций',
    another_key_btn: '+ ДРУГОЙ КЛЮЧ',
    no_tasks: 'Нет активных или недавних задач',
    status_success: 'УСПЕШНО',
    status_error: 'ОШИБКА',
    status_active: 'АКТИВЕН',
    status_invalid: 'НЕДЕЙСТВИТЕЛЕН',
    task_del_btn: 'Удалить',
    task_copy_btn: 'Копия',
    remaining_text: 'Осталось:',
    price_label: 'Стоимость ключа CDK:',
    buy_cdk_btn: 'Купить CDK ↗',
    batch_card_title: 'ПАКЕТНАЯ АКТИВАЦИЯ',
    batch_card_sub: 'Каждый CDK слева сопоставляется с аккаунтом в той же строке справа.',
    batch_cdk_label: '■ СПИСОК CDK',
    batch_cdk_ph: 'Один CDK на строку',
    batch_tags_label: '■ СПИСОК АККАУНТОВ',
    batch_tags_ph: 'gmail---pass---2fa или gmail | pass | 2fa',
    batch_help_note: '— Введите CDK и аккаунты в одинаковом порядке строк.',
    batch_btn_text: 'ОТПРАВИТЬ ПАКЕТ',
    batch_results_header: 'Результаты пакетной обработки:',
    check_card_title: 'ПРОВЕРКА CLAUDE CDK — 3 МЕСЯЦА',
    check_card_sub: 'Проверка типа CDK, лимита, хода и результатов отправленных задач.',
    check_sub_single: '⚡ ПРОВЕРИТЬ 1 CDK',
    check_sub_batch: '📦 ПАКЕТНАЯ ПРОВЕРКА',
    check_single_label: 'CLAUDE CDK — 3 МЕСЯЦА',
    check_single_ph: 'CLAUDE-FvVbBLivYVbCJvMEFvf1rxgu',
    check_single_btn_text: 'ПРОВЕРИТЬ CDK',
    check_batch_label: '■ СПИСОК CDK • ОДИН КЛЮЧ В СТРОКЕ',
    check_batch_ph: 'До 200 CDK, по одному в строке',
    check_batch_btn_text: 'ПРОВЕРИТЬ СПИСОК',
    back_to_main_btn: '← НАЗАД К REDEEM',
    modal_res_title: 'Активация завершена успешно!',
    modal_res_desc: 'Ваш ключ CDK успешно подтверждён. Верификация пройдена.',
    modal_res_status_title: 'Верификация пройдена успешно',
    modal_res_status_desc: 'Ваш ключ CDK активирован, статус зафиксирован в системе.',
    modal_res_close_btn: 'Закрыть',
    footer: 'CLAUDE GATEWAY © 2026 • Официальная интеграция API и валидация CDK'
  },
  en: {
    flag_btn: '<span>🇺🇸 EN ▾</span>',
    admin_btn: '<span>⚙️ ADMIN</span>',
    tab_single: 'Single Key',
    tab_batch: 'Batch Mode',
    tab_check: 'Check CDK',
    tab_tools: 'Replace • Merge • Split',
    page_heading: 'Claude CDK Activation — Verification',
    page_subheading: 'Activate access with your CDK key',
    heading_batch: 'Claude CDK Batch Activation',
    heading_check: 'Claude CDK Status Check',
    heading_manage: 'Claude CDK Key Management',
    banner_alert: 'Instructions are always visible — read before activating',
    inst_header: 'INSTRUCTIONS & REQUIREMENTS',
    inst_sub: 'Carefully review the key activation requirements.',
    instructions_list: [
      'Enter your CDK key in the activation field and click "Check".',
      'Specify your contact identifier (Email, Telegram @username, or customer ID).',
      'Click "START ACTIVATION". Your request will be queued for processing.',
      'Once verified by operator, the activation status will update to "SUCCESS".',
      'Verification is complete. Recent activations history is tracked on the right.'
    ],
    warning_title: '▲ Warning:',
    warning_text: 'Each CDK key can only be activated once. Please check the entered characters carefully.',
    docs_title: 'Documentation',
    support_title: 'Support',
    step_1: 'Check CDK',
    step_2: 'Processing',
    step_3: 'Done',
    form_title: 'CLAUDE ACTIVATION DATA',
    form_sub: 'Enter your data below. Operator verification usually takes 5–20 minutes.',
    cdk_label: 'CLAUDE CDK (ACTIVATION KEY)',
    cdk_placeholder: 'Example: CLAUDE-DEMO-2026-KEY1',
    cdk_verify_btn: 'Check',
    notice_title: '▲ Verify your CDK key',
    notice_desc: 'Make sure the key is entered without spaces or extra characters.',
    notice_btn: '📄 Instructions',
    activate_btn: 'START ACTIVATION',
    tasks_header: 'TRACKED TASKS',
    tasks_sub: 'Recent activations history',
    another_key_btn: '+ ANOTHER KEY',
    no_tasks: 'No active or recent tasks',
    status_success: 'SUCCESS',
    status_error: 'ERROR',
    status_active: 'ACTIVE',
    status_invalid: 'INVALID',
    task_del_btn: 'Delete',
    task_copy_btn: 'Copy',
    remaining_text: 'Remaining:',
    price_label: 'CDK key price:',
    buy_cdk_btn: 'Buy CDK ↗',
    batch_card_title: 'BATCH ACTIVATION',
    batch_card_sub: 'Each CDK on the left is matched with the account on the same line on the right.',
    batch_cdk_label: '■ CDK LIST',
    batch_cdk_ph: 'One CDK per line',
    batch_tags_label: '■ ACCOUNT LIST',
    batch_tags_ph: 'gmail---pass---2fa or gmail | pass | 2fa',
    batch_help_note: '— Enter CDKs and accounts in the same order of lines.',
    batch_btn_text: 'SUBMIT BATCH',
    batch_results_header: 'Batch processing results:',
    check_card_title: 'CHECK CLAUDE CDK — 3 MONTHS',
    check_card_sub: 'Check CDK type, limits, progress, and task results.',
    check_sub_single: '⚡ CHECK 1 CDK',
    check_sub_batch: '📦 BATCH CHECK',
    check_single_label: 'CLAUDE CDK — 3 MONTHS',
    check_single_ph: 'CLAUDE-FvVbBLivYVbCJvMEFvf1rxgu',
    check_single_btn_text: 'CHECK CDK',
    check_batch_label: '■ CDK LIST • ONE KEY PER LINE',
    check_batch_ph: 'Up to 200 CDKs, one per line',
    check_batch_btn_text: 'CHECK LIST',
    back_to_main_btn: '← BACK TO REDEEM',
    modal_res_title: 'Activation completed successfully!',
    modal_res_desc: 'Your CDK key has been confirmed. Verification complete.',
    modal_res_status_title: 'Verification Successful',
    modal_res_status_desc: 'Your CDK key is redeemed and verified in the system.',
    modal_res_close_btn: 'Close',
    footer: 'CLAUDE GATEWAY © 2026 • Official API integration and CDK validation'
  }
};

function renderInstructions(list) {
  const container = document.getElementById('instructions-container');
  if (!container) return;
  container.innerHTML = '';
  if (Array.isArray(list)) {
    list.forEach((item, idx) => {
      const div = document.createElement('div');
      div.className = 'instruction-item';
      div.innerHTML = `<span class="inst-num">${idx + 1}.</span> <span>${item}</span>`;
      container.appendChild(div);
    });
  }
}

function updateHeroTitle() {
  const t = i18n[currentLanguage] || i18n.ru;
  const headingEl = document.getElementById('page-heading');
  const subEl = document.getElementById('page-subheading');
  if (!headingEl) return;

  if (activeView === 'view-batch') {
    headingEl.textContent = t.heading_batch;
    if (subEl) subEl.textContent = t.batch_card_sub;
  } else if (activeView === 'view-check') {
    headingEl.textContent = t.heading_check;
    if (subEl) subEl.textContent = t.check_card_sub;
  } else {
    if (currentLanguage === 'ru' && currentSettings && currentSettings.page_heading) {
      headingEl.textContent = currentSettings.page_heading;
    } else {
      headingEl.textContent = t.page_heading;
    }
    if (subEl) {
      if (currentLanguage === 'ru' && currentSettings && currentSettings.page_subheading) {
        subEl.textContent = currentSettings.page_subheading;
      } else {
        subEl.textContent = t.page_subheading;
      }
    }
  }
}

function applyLanguage(lang) {
  currentLanguage = lang;
  localStorage.setItem('claude_gateway_lang', lang);
  document.documentElement.lang = lang;
  const t = i18n[lang] || i18n.ru;

  // Header & Price
  const priceLbl = document.getElementById('label-price-title');
  if (priceLbl) priceLbl.textContent = t.price_label;
  const buyBtn = document.getElementById('link-buy-cdk');
  if (buyBtn) buyBtn.textContent = t.buy_cdk_btn;

  const langBtn = document.getElementById('lang-switch-btn');
  if (langBtn) langBtn.innerHTML = t.flag_btn;

  const adminLink = document.getElementById('btn-admin-nav');
  if (adminLink) adminLink.innerHTML = t.admin_btn;

  // Nav pills
  const pSingle = document.querySelector('#tab-single span:last-child');
  if (pSingle) pSingle.textContent = t.tab_single;
  const pBatch = document.querySelector('#btn-open-batch span:last-child');
  if (pBatch) pBatch.textContent = t.tab_batch;
  const pCheck = document.querySelector('#btn-open-check span:last-child');
  if (pCheck) pCheck.textContent = t.tab_check;

  // Hero
  updateHeroTitle();

  // Left card
  const bannerAlert = document.getElementById('banner-alert-text');
  if (bannerAlert) {
    if (lang === 'ru' && currentSettings && currentSettings.banner_alert) {
      bannerAlert.textContent = currentSettings.banner_alert;
    } else {
      bannerAlert.textContent = t.banner_alert;
    }
  }

  const instHeading = document.getElementById('instructions-heading');
  if (instHeading) {
    if (lang === 'ru' && currentSettings && currentSettings.instructions_header) {
      instHeading.textContent = currentSettings.instructions_header;
    } else {
      instHeading.textContent = t.inst_header;
    }
  }

  const instSub = document.querySelector('#sec-instructions-box .card-subheading');
  if (instSub) instSub.textContent = t.inst_sub;

  const warningBox = document.getElementById('sec-warning-box');
  if (warningBox) {
    const wTitle = warningBox.querySelector('strong');
    const wText = document.getElementById('warning-text');
    if (wTitle) wTitle.textContent = t.warning_title;
    if (wText) {
      if (lang === 'ru' && currentSettings && currentSettings.warning_text) {
        wText.textContent = currentSettings.warning_text;
      } else {
        wText.textContent = t.warning_text;
      }
    }
  }

  const linkDocs = document.querySelector('#link-docs .quick-tile-title');
  if (linkDocs) linkDocs.textContent = t.docs_title;
  const linkSupp = document.querySelector('#link-support .quick-tile-title');
  if (linkSupp) linkSupp.textContent = t.support_title;

  // Stepper
  const s1 = document.querySelector('#step-ind-1 span:last-child');
  if (s1) s1.textContent = t.step_1;
  const s2 = document.querySelector('#step-ind-2 span:last-child');
  if (s2) s2.textContent = t.step_2;
  const s3 = document.querySelector('#step-ind-3 span:last-child');
  if (s3) s3.textContent = t.step_3;

  // Form
  const fTitle = document.getElementById('form-heading-title');
  if (fTitle) fTitle.textContent = t.form_title;
  const fSub = document.getElementById('form-subheading-text');
  if (fSub) fSub.textContent = t.form_sub;
  const cdkLabel = document.getElementById('label-cdk-input');
  if (cdkLabel) cdkLabel.textContent = t.cdk_label;
  const cdkInp = document.getElementById('input-cdk');
  if (cdkInp) cdkInp.placeholder = t.cdk_placeholder;
  const cdkVerifyBtn = document.getElementById('btn-quick-verify');
  if (cdkVerifyBtn) cdkVerifyBtn.textContent = t.cdk_verify_btn;

  const noticeText = document.querySelector('#sec-form-notice .notice-text');
  if (noticeText) {
    noticeText.innerHTML = `<strong>${t.notice_title}</strong><br>${t.notice_desc}`;
  }
  const noticeBtn = document.getElementById('btn-show-guide');
  if (noticeBtn) noticeBtn.textContent = t.notice_btn;

  const actBtn = document.getElementById('btn-activate-text');
  if (actBtn) actBtn.textContent = t.activate_btn;

  // Tasks column
  const tHeader = document.querySelector('#col-right .card-heading-box span:last-child');
  if (tHeader) tHeader.textContent = t.tasks_header;
  const tSub = document.querySelector('#col-right .card-subheading');
  if (tSub) tSub.textContent = t.tasks_sub;
  const tAnother = document.getElementById('btn-task-another');
  if (tAnother) tAnother.textContent = t.another_key_btn;

  // Batch view
  const bTitle = document.getElementById('batch-card-title');
  if (bTitle) bTitle.textContent = t.batch_card_title;
  const bSub = document.getElementById('batch-card-sub');
  if (bSub) bSub.textContent = t.batch_card_sub;
  const bCdkL = document.getElementById('batch-cdk-label');
  if (bCdkL) bCdkL.textContent = t.batch_cdk_label;
  const bCdkInp = document.getElementById('batch-input-cdks');
  if (bCdkInp) bCdkInp.placeholder = t.batch_cdk_ph;
  const bTagsL = document.getElementById('batch-tags-label');
  if (bTagsL) bTagsL.textContent = t.batch_tags_label;
  const bTagsInp = document.getElementById('batch-input-tags');
  if (bTagsInp) bTagsInp.placeholder = t.batch_tags_ph;
  const bHelp = document.getElementById('batch-help-note');
  if (bHelp) bHelp.textContent = t.batch_help_note;
  const bBtn = document.getElementById('batch-btn-text');
  if (bBtn) bBtn.textContent = t.batch_btn_text;
  const bResH = document.getElementById('batch-results-header');
  if (bResH) bResH.textContent = t.batch_results_header;

  // Check view
  const cTitle = document.getElementById('check-card-title');
  if (cTitle) cTitle.textContent = t.check_card_title;
  const cSub = document.getElementById('check-card-sub');
  if (cSub) cSub.textContent = t.check_card_sub;
  const sCheck1 = document.querySelector('#subtab-check-single span');
  if (sCheck1) sCheck1.textContent = t.check_sub_single;
  const sCheck2 = document.querySelector('#subtab-check-batch span');
  if (sCheck2) sCheck2.textContent = t.check_sub_batch;
  const cSingleL = document.getElementById('check-single-label');
  if (cSingleL) cSingleL.textContent = t.check_single_label;
  const cSingleInp = document.getElementById('input-check-single');
  if (cSingleInp) cSingleInp.placeholder = t.check_single_ph;
  const cSingleBtn = document.getElementById('check-single-btn-text');
  if (cSingleBtn) cSingleBtn.textContent = t.check_single_btn_text;
  const cBatchL = document.getElementById('check-batch-label');
  if (cBatchL) cBatchL.textContent = t.check_batch_label;
  const cBatchInp = document.getElementById('input-check-batch');
  if (cBatchInp) cBatchInp.placeholder = t.check_batch_ph;
  const cBatchBtn = document.getElementById('check-batch-btn-text');
  if (cBatchBtn) cBatchBtn.textContent = t.check_batch_btn_text;
  document.querySelectorAll('.btn-back-to-main').forEach(b => b.textContent = t.back_to_main_btn);

  // Modal Result
  const mResTitle = document.getElementById('modal-res-title');
  if (mResTitle) mResTitle.textContent = t.modal_res_title;
  const mResStatusTitle = document.getElementById('modal-res-status-title');
  if (mResStatusTitle) mResStatusTitle.textContent = t.modal_res_status_title;
  const mResStatusDesc = document.getElementById('modal-res-status-desc');
  if (mResStatusDesc) mResStatusDesc.textContent = t.modal_res_status_desc;
  const mResClose = document.getElementById('modal-res-close-btn');
  if (mResClose) mResClose.textContent = t.modal_res_close_btn;

  // Footer
  const footerEl = document.getElementById('footer-text');
  if (footerEl) footerEl.textContent = t.footer;

  // Instructions list
  if (lang === 'en') {
    renderInstructions(t.instructions_list);
  } else if (currentSettings) {
    let ruList = currentSettings.instructions_list;
    try {
      ruList = typeof ruList === 'string' ? JSON.parse(ruList) : ruList;
    } catch {
      ruList = t.instructions_list;
    }
    renderInstructions(ruList);
  } else {
    renderInstructions(t.instructions_list);
  }

  loadTasks();
}

// Toast notification helper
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

// Modal helper
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

// Close modals when clicking outside
window.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
  }
});

// Load and apply settings from server
async function loadSettings() {
  try {
    const res = await fetch('/api/settings');
    const data = await res.json();
    if (data.success && data.settings) {
      currentSettings = data.settings;
      renderSettings(data.settings);
      applyLanguage(currentLanguage);
    }
  } catch (err) {
    console.error('Failed to load settings', err);
  }
}

function renderSettings(settings) {
  if (settings.site_title) {
    document.getElementById('site-logo-title').textContent = settings.site_title;
    document.title = `${settings.site_title} — Активация CDK и API`;
  }
  if (settings.docs_link) {
    document.getElementById('link-docs').href = settings.docs_link;
  }
  if (settings.support_link) {
    document.getElementById('link-support').href = settings.support_link;
  }
  if (settings.cdk_price) {
    const pVal = document.getElementById('price-display-val');
    if (pVal) pVal.textContent = settings.cdk_price;
  }
  if (settings.buy_cdk_link) {
    const bLink = document.getElementById('link-buy-cdk');
    if (bLink) bLink.href = settings.buy_cdk_link;
  }

  // Parse enabled sections
  let sections = {};
  try {
    sections = typeof settings.enabled_sections === 'string' ? JSON.parse(settings.enabled_sections) : (settings.enabled_sections || {});
  } catch {
    sections = {};
  }

  // Toggle sections
  const toggleEl = (id, show) => {
    const el = document.getElementById(id);
    if (el) el.style.display = show !== false ? '' : 'none';
  };

  toggleEl('sec-nav-pills', sections.nav_pills);
  toggleEl('sec-banner-alert', sections.banner_alert);
  toggleEl('col-left', sections.left_column);
  toggleEl('sec-instructions-box', sections.instructions_box);
  toggleEl('sec-warning-box', sections.warning_box);
  toggleEl('sec-quick-links', sections.quick_links);
  toggleEl('sec-form-notice', sections.form_notice);
  toggleEl('col-right', sections.right_column);

  // Plan badge visibility (Disabled by default / empty)
  const showPlan = sections.show_plan_badge === true || settings.show_plan_badge === 'true';
  const planContainer = document.getElementById('plan-badge-container');
  if (planContainer) {
    planContainer.style.display = showPlan ? 'block' : 'none';
  }

  // Adjust Grid Layout depending on visible columns
  const grid = document.getElementById('main-grid-container');
  if (grid) {
    const leftVisible = sections.left_column !== false;
    const rightVisible = sections.right_column !== false;
    if (!leftVisible && !rightVisible) {
      grid.style.display = 'block';
      grid.style.maxWidth = '680px';
      grid.style.margin = '0 auto 50px';
    } else if (!leftVisible && rightVisible) {
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = '1fr 340px';
      grid.style.maxWidth = '1100px';
    } else if (leftVisible && !rightVisible) {
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = '340px 1fr';
      grid.style.maxWidth = '1100px';
    } else {
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = '330px 1fr 340px';
      grid.style.maxWidth = '1440px';
    }
  }

  // Render Dynamic Custom Form Fields
  const dynamicFieldsBox = document.getElementById('dynamic-form-fields');
  if (dynamicFieldsBox) {
    dynamicFieldsBox.innerHTML = '';
    let fields = [];
    try {
      fields = typeof settings.custom_form_fields === 'string' ? JSON.parse(settings.custom_form_fields) : (settings.custom_form_fields || []);
    } catch {
      fields = [];
    }

    if (Array.isArray(fields) && fields.length > 0) {
      fields.forEach(f => {
        const div = document.createElement('div');
        div.className = 'form-group';
        div.innerHTML = `
          <label class="form-label" for="${f.id}">
            <span>📝</span> <span>${f.label}</span> ${f.required ? '<span style="color:#ef4444;">*</span>' : ''}
          </label>
          <input 
            type="text" 
            id="${f.id}" 
            class="form-control dynamic-field-input" 
            data-label="${f.label}"
            placeholder="${f.placeholder || ''}" 
            ${f.required ? 'required' : ''}
            autocomplete="off"
          >
        `;
        dynamicFieldsBox.appendChild(div);
      });
    }
  }

  // Render Custom Blocks
  let customBlocks = [];
  try {
    customBlocks = typeof settings.custom_blocks === 'string' ? JSON.parse(settings.custom_blocks) : (settings.custom_blocks || []);
  } catch {
    customBlocks = [];
  }

  const leftBox = document.getElementById('custom-blocks-left');
  const centerBox = document.getElementById('custom-blocks-center');
  const rightBox = document.getElementById('custom-blocks-right');
  if (leftBox) leftBox.innerHTML = '';
  if (centerBox) centerBox.innerHTML = '';
  if (rightBox) rightBox.innerHTML = '';

  if (Array.isArray(customBlocks)) {
    customBlocks.forEach(b => {
      const card = document.createElement('div');
      card.style.background = '#080d19';
      card.style.border = '1px solid var(--border-color)';
      card.style.borderRadius = 'var(--radius-sm)';
      card.style.padding = '14px';
      card.style.marginBottom = '12px';

      card.innerHTML = `
        ${b.title ? `<div style="font-weight: 700; color: #fff; margin-bottom: 6px; font-size: 0.88rem;">${b.title}</div>` : ''}
        <div style="font-size: 0.82rem; color: #c7d2e5; line-height: 1.5;">${b.content}</div>
      `;

      if (b.position === 'left' && leftBox) leftBox.appendChild(card);
      else if (b.position === 'right' && rightBox) rightBox.appendChild(card);
      else if (centerBox) centerBox.appendChild(card);
    });
  }
}

// Load and render tasks list
async function loadTasks() {
  try {
    const res = await fetch('/api/tasks');
    const data = await res.json();
    if (data.success && data.tasks) {
      renderTasks(data.tasks);
    }
  } catch (err) {
    console.error('Failed to load tasks', err);
  }
}

function renderTasks(tasks) {
  const container = document.getElementById('tasks-list-container');
  if (!container) return;
  container.innerHTML = '';
  const t = i18n[currentLanguage] || i18n.ru;

  if (tasks.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 30px 10px; font-size: 0.84rem;">
        ${t.no_tasks}
      </div>
    `;
    return;
  }

  tasks.forEach(task => {
    const isSuccess = task.status === 'SUCCESS';
    const isProcessing = task.status === 'PROCESSING';
    const card = document.createElement('div');
    card.className = `task-item-card ${isSuccess ? 'border-success' : isProcessing ? 'border-processing' : 'border-error'}`;

    const shortCdk = task.cdk_key.length > 18 
      ? task.cdk_key.substring(0, 8) + '..' + task.cdk_key.substring(task.cdk_key.length - 6)
      : task.cdk_key;

    let statusPill = '';
    if (isProcessing) {
      statusPill = `<div class="status-pill" style="background: rgba(251, 191, 36, 0.15); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.4);">${currentLanguage === 'en' ? 'PROCESSING' : 'В ОБРАБОТКЕ'}</div>`;
    } else if (isSuccess) {
      statusPill = `<div class="status-pill success">${t.status_success}</div>`;
    } else {
      statusPill = `<div class="status-pill error">${t.status_error}</div>`;
    }

    card.innerHTML = `
      <div class="task-top-row">
        <div class="task-id-tag" title="${task.account_tag || ''}">
          #${task.task_number} • ${task.account_tag || (currentLanguage === 'en' ? 'Client' : 'Клиент')}
        </div>
        ${statusPill}
      </div>

      <div class="task-message">
        ${isSuccess 
          ? (currentLanguage === 'en' ? 'Verification passed successfully' : 'Верификация прошла успешно') 
          : isProcessing 
            ? (currentLanguage === 'en' ? 'Awaiting manual operator verification...' : 'Ожидает ручного подтверждения оператором...') 
            : (task.message || (currentLanguage === 'en' ? 'Activation error' : 'Ошибка активации'))
        }
      </div>

      ${!isSuccess ? `
        <div style="font-size: 0.72rem; color: #64748b; margin-bottom: 6px;">
          <code>${shortCdk}</code>
        </div>
      ` : ''}

      <div class="task-meta-row">
        <span>${t.remaining_text} ${isSuccess ? '0' : '1'}</span>
        <button class="btn-task-del" onclick="deleteTask(${task.id})">${t.task_del_btn}</button>
      </div>
    `;

    container.appendChild(card);
  });
}

// Delete task
async function deleteTask(id) {
  try {
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      loadTasks();
    }
  } catch (err) {
    showToast(currentLanguage === 'en' ? 'Error deleting task' : 'Ошибка при удалении задачи', 'error');
  }
}

// Set step progress
function setStep(step) {
  const steps = [1, 2, 3];
  steps.forEach(s => {
    const el = document.getElementById(`step-ind-${s}`);
    if (el) {
      if (s <= step) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    }
  });
}

// Verify CDK
async function verifyCdk(cdk) {
  if (!cdk) {
    showToast(currentLanguage === 'en' ? 'Please enter a CDK key' : 'Введите ключ CDK для проверки', 'error');
    return null;
  }
  try {
    const res = await fetch('/api/cdk/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cdk })
    });
    const data = await res.json();
    const planText = document.getElementById('detected-plan-text');
    const planBadge = document.getElementById('detected-plan-badge');

    if (data.success) {
      if (planText) planText.textContent = currentLanguage === 'en' ? 'Key is valid' : 'Ключ действителен';
      if (planBadge) planBadge.style.color = '#22c55e';
      showToast(currentLanguage === 'en' ? 'Key is valid' : 'Ключ действителен', 'success');
      return data;
    } else {
      if (planText) planText.textContent = currentLanguage === 'en' ? 'Invalid key' : 'Недействительный ключ';
      if (planBadge) planBadge.style.color = '#ef4444';
      showToast(data.error || (currentLanguage === 'en' ? 'Key not found or expired' : 'Ключ не найден или уже активирован'), 'error');
      return null;
    }
  } catch (err) {
    showToast(currentLanguage === 'en' ? 'Network error checking key' : 'Сетевая ошибка при проверке ключа', 'error');
    return null;
  }
}

// Copy to clipboard helper
function copyToClipboard(text, msg) {
  const defaultMsg = currentLanguage === 'en' ? 'Copied to clipboard!' : 'Скопировано в буфер!';
  const message = msg || defaultMsg;
  navigator.clipboard.writeText(text).then(() => {
    showToast(message, 'success');
  }).catch(() => {
    // Fallback
    const input = document.createElement('textarea');
    input.value = text;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    input.remove();
    showToast(message, 'success');
  });
}

// View Switching (Tabs)
function switchView(viewId) {
  activeView = viewId;
  const views = ['view-single', 'view-batch', 'view-check'];
  views.forEach(v => {
    const el = document.getElementById(v);
    if (el) {
      if (v === viewId) {
        el.style.display = (v === 'view-single') ? 'grid' : 'block';
      } else {
        el.style.display = 'none';
      }
    }
  });

  const pills = {
    'view-single': 'tab-single',
    'view-batch': 'btn-open-batch',
    'view-check': 'btn-open-check'
  };

  Object.entries(pills).forEach(([v, pillId]) => {
    const p = document.getElementById(pillId);
    if (p) {
      if (v === viewId) p.classList.add('active');
      else p.classList.remove('active');
    }
  });

  updateHeroTitle();
}

// Event Listeners on DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => {
  // Apply saved language FIRST
  applyLanguage(currentLanguage);

  // Load server settings & tasks
  loadSettings();
  loadTasks();

  // Language Switch Button
  const langBtn = document.getElementById('lang-switch-btn');
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      const nextLang = currentLanguage === 'ru' ? 'en' : 'ru';
      applyLanguage(nextLang);
      showToast(nextLang === 'en' ? 'Switched to English' : 'Переключено на русский', 'success');
    });
  }

  const cdkInput = document.getElementById('input-cdk');
  const verifyBtn = document.getElementById('btn-quick-verify');
  const submitBtn = document.getElementById('btn-submit-activate');
  const form = document.getElementById('activation-form');

  // Quick verify button
  if (verifyBtn) {
    verifyBtn.addEventListener('click', () => {
      if (cdkInput) verifyCdk(cdkInput.value.trim());
    });
  }

  // Automatically check on paste or change
  if (cdkInput) {
    cdkInput.addEventListener('change', () => {
      if (cdkInput.value.trim().length > 6) {
        verifyCdk(cdkInput.value.trim());
      }
    });
  }

  // Form Submit (Activation)
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cdk = cdkInput.value.trim();

      // Gather dynamic custom fields
      const extraFields = {};
      const dynamicInputs = document.querySelectorAll('.dynamic-field-input');
      dynamicInputs.forEach(inp => {
        const label = inp.getAttribute('data-label') || inp.id;
        extraFields[label] = inp.value.trim();
      });

      if (!cdk) {
        showToast(currentLanguage === 'en' ? 'Please enter your CDK key' : 'Пожалуйста, введите ваш ключ CDK', 'error');
        cdkInput.focus();
        return;
      }

      // Step 2: Processing
      setStep(2);
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span>⏳</span> <span>${currentLanguage === 'en' ? 'VERIFICATION IN PROGRESS...' : 'ОБРАБОТКА ВЕРИФИКАЦИИ...'}</span>`;

      try {
        const res = await fetch('/api/cdk/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cdk, extra_fields: extraFields })
        });

        const data = await res.json();

        if (data.manual_pending && data.task) {
          // Manual Approval Mode (Waiting for Operator)
          setStep(2);
          if (data.already_processing) {
            showToast(currentLanguage === 'en' 
              ? 'This key is already in processing! Please wait.' 
              : 'Заявка по этому ключу уже находится в обработке! Ожидайте.', 'info');
          } else {
            showToast(currentLanguage === 'en' 
              ? 'Request accepted! Waiting for operator verification.' 
              : 'Заявка принята в обработку! Ожидайте подтверждения оператора.', 'success');
          }

          const statusBox = document.getElementById('manual-activation-status-box');
          const estTime = data.estimated_time || '5–20 минут';
          if (statusBox) {
            statusBox.style.display = 'block';
            statusBox.innerHTML = `
              <div style="background: rgba(251, 191, 36, 0.08); border: 1px solid rgba(251, 191, 36, 0.4); border-radius: 8px; padding: 20px; text-align: center;">
                <div style="font-size: 2rem; margin-bottom: 8px;">⏳</div>
                <div style="font-size: 1.05rem; font-weight: 800; color: #fbbf24; margin-bottom: 6px;">
                  ${currentLanguage === 'en' ? `Request #${data.task.task_number} in processing` : `Заявка #${data.task.task_number} принята в обработку!`}
                </div>
                <div style="font-size: 0.86rem; color: #cbd5e1; margin-bottom: 14px;">
                  ${currentLanguage === 'en' ? 'Awaiting manual operator verification. Estimated time:' : 'Ожидайте ручного подтверждения оператором. Примерное время:'}
                  <strong style="color: #fff;">${estTime}</strong>.
                </div>

                <!-- Live Code Transfer Block -->
                <div id="live-code-box" style="background: rgba(0,0,0,0.4); border: 1px solid var(--border-color); border-radius: 8px; padding: 14px; text-align: left; margin-bottom: 14px;">
                  <div id="live-code-request-banner" style="${data.task.code_requested ? 'display: block;' : 'display: none;'} background: rgba(239, 68, 68, 0.2); border: 1px solid #ef4444; border-radius: 6px; padding: 10px; margin-bottom: 10px; text-align: center;">
                    <div style="font-size: 1.2rem; margin-bottom: 2px;">🔔</div>
                    <strong style="color: #fca5a5; font-size: 0.88rem;">${currentLanguage === 'en' ? 'Operator started login! Check your email now.' : 'Оператор начал вход! Проверьте вашу почту прямо сейчас.'}</strong>
                    <div style="font-size: 0.78rem; color: #e2e8f0; margin-top: 2px;">${currentLanguage === 'en' ? 'Enter the 6-digit confirmation code below:' : 'Введите полученный 6-значный код подтверждения:'}</div>
                  </div>

                  <div style="font-size: 0.84rem; font-weight: 700; color: #fff; margin-bottom: 4px;">
                    📩 ${currentLanguage === 'en' ? 'Email Confirmation Code' : 'Код подтверждения с почты'}
                  </div>
                  <div style="font-size: 0.76rem; color: #94a3b8; margin-bottom: 8px;">
                    ${currentLanguage === 'en' 
                      ? 'If the code has not arrived yet, wait until operator starts login. As soon as you receive it, enter here and click send:' 
                      : 'Если код ещё не пришёл — ожидайте. Как только он поступит на почту, введите его сюда и нажмите «Отправить»:'}
                  </div>
                  <div style="display: flex; gap: 8px;">
                    <input type="text" id="live-email-code-input" class="form-control" placeholder="${currentLanguage === 'en' ? 'Enter code from email' : 'Введите код из письма'}" style="font-family: monospace; font-size: 0.95rem; font-weight: 700; text-align: center;" value="${data.task.code_from_email || ''}">
                    <button type="button" id="btn-send-live-code" class="btn-input-action" style="position: static; padding: 8px 16px; font-weight: 700; white-space: nowrap;">
                      📤 ${currentLanguage === 'en' ? 'Send Code' : 'Отправить код'}
                    </button>
                  </div>
                  <div id="live-code-sent-success" style="display: none; color: #34d399; font-size: 0.78rem; font-weight: 600; margin-top: 6px; text-align: center;">
                    ✓ ${currentLanguage === 'en' ? 'Code sent to operator! Awaiting verification.' : 'Код передан оператору! Ожидайте подтверждения.'}
                  </div>
                </div>

                <div style="font-size: 0.78rem; color: #94a3b8;">
                  ${currentLanguage === 'en' ? 'The status will update automatically once verified.' : 'Статус верификации обновится автоматически сразу после подтверждения.'}
                </div>
              </div>
            `;

            // Bind click for Send Live Code
            const sendBtn = document.getElementById('btn-send-live-code');
            if (sendBtn) {
              sendBtn.addEventListener('click', async () => {
                const codeInp = document.getElementById('live-email-code-input');
                const val = codeInp ? codeInp.value.trim() : '';
                if (!val) {
                  showToast(currentLanguage === 'en' ? 'Please enter the confirmation code' : 'Пожалуйста, введите код подтверждения', 'error');
                  return;
                }
                try {
                  sendBtn.disabled = true;
                  sendBtn.textContent = '...';
                  const cRes = await fetch(`/api/tasks/${data.task.task_number}/code`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: val })
                  });
                  const cData = await cRes.json();
                  if (cData.success) {
                    showToast(currentLanguage === 'en' ? 'Code sent to operator!' : 'Код успешно передан оператору!', 'success');
                    const succEl = document.getElementById('live-code-sent-success');
                    if (succEl) succEl.style.display = 'block';
                    const reqBanner = document.getElementById('live-code-request-banner');
                    if (reqBanner) reqBanner.style.display = 'none';
                    loadTasks();
                  } else {
                    showToast(cData.error || 'Error sending code', 'error');
                  }
                } catch {
                  showToast('Error sending code', 'error');
                } finally {
                  sendBtn.disabled = false;
                  sendBtn.innerHTML = `📤 ${currentLanguage === 'en' ? 'Send Code' : 'Отправить код'}`;
                }
              });
            }
          }

          loadTasks();

          // Poll for task approval every 3 seconds
          const taskNum = data.task.task_number;
          const pollInterval = setInterval(async () => {
            try {
              const checkRes = await fetch(`/api/tasks/status/${taskNum}`);
              const checkData = await checkRes.json();
              if (checkData.success && checkData.task) {
                // If operator requested code from customer
                const reqBanner = document.getElementById('live-code-request-banner');
                if (reqBanner) {
                  if (checkData.task.code_requested === 1) {
                    reqBanner.style.display = 'block';
                    const codeInp = document.getElementById('live-email-code-input');
                    if (codeInp && !codeInp.value) codeInp.focus();
                  } else {
                    reqBanner.style.display = 'none';
                  }
                }

                if (checkData.task.status === 'SUCCESS') {
                  clearInterval(pollInterval);
                  setStep(3);
                  if (statusBox) {
                    statusBox.innerHTML = `
                      <div style="background: rgba(34, 197, 94, 0.1); border: 1px solid var(--accent-green); padding: 16px; border-radius: 8px; text-align: center;">
                        <div style="color: #22c55e; font-weight: 800; font-size: 1.05rem; margin-bottom: 6px;">✓ ${currentLanguage === 'en' ? 'VERIFICATION SUCCESSFUL' : 'ВЕРИФИКАЦИЯ ПРОШЛА УСПЕШНО'}</div>
                        <div style="font-size: 0.84rem; color: #cbd5e1;">${currentLanguage === 'en' ? 'Verification passed successfully.' : 'Верификация прошла успешно.'}</div>
                      </div>
                    `;
                  }

                  openModal('modal-result');
                  cdkInput.value = '';
                  dynamicInputs.forEach(inp => inp.value = '');
                  loadTasks();
                  showToast(currentLanguage === 'en' ? 'Verification passed successfully' : 'Верификация прошла успешно', 'success');
                } else if (checkData.task.status === 'ERROR') {
                  clearInterval(pollInterval);
                  setStep(1);
                  if (statusBox) statusBox.style.display = 'none';
                  showToast(checkData.task.message || (currentLanguage === 'en' ? 'Request was rejected' : 'Заявка отклонена оператором'), 'error');
                  loadTasks();
                }
              }
            } catch (pollErr) {
              // Retry on next tick
            }
          }, 3000);

        } else if (data.success) {
          // Instant Auto-Issuance Mode
          setStep(3);
          showToast(currentLanguage === 'en' ? 'Key successfully activated!' : 'Ключ успешно активирован!', 'success');

          openModal('modal-result');

          // Reset inputs
          cdkInput.value = '';
          dynamicInputs.forEach(inp => inp.value = '');
          const planText = document.getElementById('detected-plan-text');
          if (planText) planText.textContent = '-';

          // Refresh tasks
          loadTasks();
        } else {
          setStep(1);
          showToast(data.error || (currentLanguage === 'en' ? 'Activation error' : 'Ошибка активации'), 'error');
          loadTasks();
        }
      } catch (err) {
        setStep(1);
        showToast(currentLanguage === 'en' ? 'Server connection error' : 'Ошибка связи с сервером', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>⚡</span> <span>${i18n[currentLanguage].activate_btn}</span>`;
      }
    });
  }

  // Copy API key button in result modal
  const btnCopyModalKey = document.getElementById('btn-copy-api-key');
  if (btnCopyModalKey) {
    btnCopyModalKey.addEventListener('click', () => {
      const key = document.getElementById('res-api-key').textContent;
      copyToClipboard(key, currentLanguage === 'en' ? 'Claude API key copied!' : 'Ключ Claude API скопирован в буфер обмена!');
    });
  }

  // Top Pills Click Handlers
  document.getElementById('tab-single')?.addEventListener('click', () => switchView('view-single'));
  document.getElementById('btn-open-batch')?.addEventListener('click', () => switchView('view-batch'));
  document.getElementById('btn-open-check')?.addEventListener('click', () => switchView('view-check'));

  // Back to main buttons
  document.querySelectorAll('.btn-back-to-main').forEach(b => {
    b.addEventListener('click', () => switchView('view-single'));
  });

  // ----------------------------------------------------
  // BATCH MODE TAB
  // ----------------------------------------------------
  const batchCdksInput = document.getElementById('batch-input-cdks');
  const batchTagsInput = document.getElementById('batch-input-tags');
  const batchCdkCount = document.getElementById('batch-cdk-count');
  const batchTagsCount = document.getElementById('batch-tags-count');

  const updateBatchCounts = () => {
    if (!batchCdksInput || !batchTagsInput) return;
    const cLines = batchCdksInput.value.split('\n').filter(l => l.trim().length > 0);
    const tLines = batchTagsInput.value.split('\n').filter(l => l.trim().length > 0);
    if (batchCdkCount) batchCdkCount.textContent = `${cLines.length}/200 CDK`;
    if (batchTagsCount) batchTagsCount.textContent = `${tLines.length}/200 ${currentLanguage === 'en' ? 'accounts' : 'аккаунтов'}`;
  };

  if (batchCdksInput) batchCdksInput.addEventListener('input', updateBatchCounts);
  if (batchTagsInput) batchTagsInput.addEventListener('input', updateBatchCounts);

  const btnSubmitBatch = document.getElementById('btn-submit-batch');
  if (btnSubmitBatch) {
    btnSubmitBatch.addEventListener('click', async () => {
      const cdks = batchCdksInput.value.split('\n').map(l => l.trim()).filter(Boolean);
      const tags = batchTagsInput.value.split('\n').map(l => l.trim()).filter(Boolean);

      if (cdks.length === 0) {
        showToast(currentLanguage === 'en' ? 'Enter at least one CDK key in the left field' : 'Введите хотя бы один ключ CDK в левое поле', 'error');
        return;
      }

      btnSubmitBatch.disabled = true;
      btnSubmitBatch.innerHTML = `<span>⏳</span> <span>${currentLanguage === 'en' ? 'PROCESSING BATCH...' : 'ОБРАБОТКА ПАКЕТА...'}</span>`;

      try {
        const res = await fetch('/api/cdk/batch-activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cdks, tags })
        });
        const data = await res.json();

        if (data.success && data.results) {
          showToast(currentLanguage === 'en' ? `Keys processed: ${data.results.length}` : `Обработано ключей: ${data.results.length}`, 'success');
          const resBox = document.getElementById('batch-execution-results');
          const itemsBox = document.getElementById('batch-results-items');
          if (resBox) resBox.style.display = 'block';
          if (itemsBox) {
            itemsBox.innerHTML = '';
            data.results.forEach(r => {
              const div = document.createElement('div');
              div.style.padding = '10px 12px';
              div.style.borderRadius = '6px';
              div.style.background = '#080e1c';
              div.style.border = '1px solid ' + (r.success ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)');
              div.style.display = 'flex';
              div.style.justifyContent = 'space-between';
              div.style.alignItems = 'center';
              div.style.fontSize = '0.82rem';

              div.innerHTML = `
                <div>
                  <strong style="font-family: monospace; color: #fff;">${r.cdk}</strong>
                  <div style="font-size: 0.72rem; color: ${r.success ? '#34d399' : '#f87171'};">
                    ${r.success ? (currentLanguage === 'en' ? 'Activation confirmed' : 'Успешно активирован') : r.error}
                  </div>
                </div>
                <div>
                  <span class="status-pill ${r.success ? 'success' : 'error'}">${r.success ? i18n[currentLanguage].status_success : i18n[currentLanguage].status_error}</span>
                </div>
              `;
              itemsBox.appendChild(div);
            });
          }

          loadTasks();
        } else {
          showToast(data.error || (currentLanguage === 'en' ? 'Batch error' : 'Ошибка пакетной обработки'), 'error');
        }
      } catch (err) {
        showToast(currentLanguage === 'en' ? 'Server connection error' : 'Ошибка связи с сервером', 'error');
      } finally {
        btnSubmitBatch.disabled = false;
        btnSubmitBatch.innerHTML = `<span>⚡</span> <span>${i18n[currentLanguage].batch_btn_text}</span>`;
      }
    });
  }

  // ----------------------------------------------------
  // CHECK CDK TAB
  // ----------------------------------------------------
  const subCheckSingle = document.getElementById('subtab-check-single');
  const subCheckBatch = document.getElementById('subtab-check-batch');
  const panelCheckSingle = document.getElementById('check-panel-single');
  const panelCheckBatch = document.getElementById('check-panel-batch');

  if (subCheckSingle && subCheckBatch && panelCheckSingle && panelCheckBatch) {
    subCheckSingle.addEventListener('click', () => {
      subCheckSingle.classList.add('active');
      subCheckBatch.classList.remove('active');
      panelCheckSingle.style.display = 'block';
      panelCheckBatch.style.display = 'none';
    });

    subCheckBatch.addEventListener('click', () => {
      subCheckBatch.classList.add('active');
      subCheckSingle.classList.remove('active');
      panelCheckSingle.style.display = 'none';
      panelCheckBatch.style.display = 'block';
    });
  }

  // Check 1 CDK
  const btnRunCheckSingle = document.getElementById('btn-run-check-single');
  if (btnRunCheckSingle) {
    btnRunCheckSingle.addEventListener('click', async () => {
      const val = document.getElementById('input-check-single').value.trim();
      const resBox = document.getElementById('single-check-status-box');
      if (!val) {
        showToast(currentLanguage === 'en' ? 'Enter CDK key to check' : 'Введите ключ CDK для проверки', 'error');
        return;
      }

      resBox.style.display = 'block';
      resBox.innerHTML = `<div style="color: #60a5fa; text-align: center; padding: 10px;">${currentLanguage === 'en' ? 'Checking key...' : 'Проверка ключа...'}</div>`;

      const data = await verifyCdk(val);
      if (data && data.valid) {
        resBox.innerHTML = `
          <div style="background: rgba(34, 197, 94, 0.08); border: 1px solid var(--accent-green); padding: 16px; border-radius: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span style="font-weight: 800; color: #fff; font-family: monospace;">${data.cdk}</span>
              <span class="status-pill success">${i18n[currentLanguage].status_active}</span>
            </div>
            <div style="font-size: 0.82rem; color: #cbd5e1; margin-bottom: 4px;">${currentLanguage === 'en' ? 'Status:' : 'Статус:'} <strong style="color: #22c55e;">${currentLanguage === 'en' ? 'Key is valid' : 'Ключ действителен'}</strong></div>
            <div style="font-size: 0.78rem; color: #94a3b8;">${currentLanguage === 'en' ? 'Remaining uses:' : 'Осталось использований:'} <strong>${data.remaining}</strong></div>
          </div>
        `;
      } else {
        resBox.innerHTML = `
          <div style="background: rgba(239, 68, 68, 0.08); border: 1px solid var(--accent-red); padding: 16px; border-radius: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span style="font-weight: 800; color: #fff; font-family: monospace;">${val}</span>
              <span class="status-pill error">${i18n[currentLanguage].status_invalid}</span>
            </div>
            <div style="font-size: 0.8rem; color: #fca5a5; margin-top: 6px;">${currentLanguage === 'en' ? 'Key not found, expired, or fully used.' : 'Ключ не найден, заблокирован или уже был полностью использован.'}</div>
          </div>
        `;
      }
    });
  }

  // Batch Check List
  const inputCheckBatch = document.getElementById('input-check-batch');
  const batchCheckCounter = document.getElementById('batch-check-counter');
  if (inputCheckBatch && batchCheckCounter) {
    inputCheckBatch.addEventListener('input', () => {
      const cnt = inputCheckBatch.value.split('\n').filter(l => l.trim().length > 0).length;
      batchCheckCounter.textContent = `${cnt}/200 CDK`;
    });
  }

  const btnRunCheckBatch = document.getElementById('btn-run-check-batch');
  if (btnRunCheckBatch) {
    btnRunCheckBatch.addEventListener('click', async () => {
      const text = inputCheckBatch.value;
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const resBox = document.getElementById('batch-check-status-box');

      if (lines.length === 0) {
        showToast(currentLanguage === 'en' ? 'Enter at least one key in the list' : 'Введите хотя бы один ключ в список', 'error');
        return;
      }

      resBox.style.display = 'block';
      resBox.innerHTML = `<div style="color: #60a5fa; text-align: center; padding: 12px;">${currentLanguage === 'en' ? 'Checking batch of keys...' : 'Проверка пачки ключей...'}</div>`;

      try {
        const res = await fetch('/api/cdk/batch-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cdks: lines })
        });
        const data = await res.json();
        if (data.success && data.results) {
          resBox.innerHTML = '';
          data.results.forEach(r => {
            const item = document.createElement('div');
            item.style.padding = '8px 12px';
            item.style.marginBottom = '6px';
            item.style.borderRadius = '6px';
            item.style.fontSize = '0.82rem';
            item.style.display = 'flex';
            item.style.justifyContent = 'space-between';
            item.style.alignItems = 'center';
            item.style.background = '#080d1c';
            item.style.border = '1px solid ' + (r.valid ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)');

            item.innerHTML = `
              <div>
                <strong style="color: #fff; font-family: monospace;">${r.cdk}</strong>
                <div style="color: #8493ad; font-size: 0.72rem;">${r.plan || r.reason}</div>
              </div>
              <div style="color: ${r.valid ? '#22c55e' : '#ef4444'}; font-weight: 700;">
                ${r.valid ? `${i18n[currentLanguage].status_active} (${r.remaining || 1})` : i18n[currentLanguage].status_invalid}
              </div>
            `;
            resBox.appendChild(item);
          });
        }
      } catch {
        resBox.innerHTML = `<div style="color: #ef4444;">${currentLanguage === 'en' ? 'Request error' : 'Ошибка запроса'}</div>`;
      }
    });
  }





  // "+ ANOTHER KEY" Button
  const btnAnotherKey = document.getElementById('btn-task-another');
  if (btnAnotherKey) {
    btnAnotherKey.addEventListener('click', () => {
      if (cdkInput) {
        cdkInput.value = '';
        setStep(1);
        cdkInput.focus();
        showToast(currentLanguage === 'en' ? 'Form is ready for a new key' : 'Форма готова для ввода нового ключа', 'success');
      }
    });
  }

  // Guide Button
  const btnShowGuide = document.getElementById('btn-show-guide');
  if (btnShowGuide) {
    btnShowGuide.addEventListener('click', () => {
      const instEl = document.getElementById('instructions-heading');
      if (instEl) instEl.scrollIntoView({ behavior: 'smooth' });
      showToast(currentLanguage === 'en' ? 'See instructions on the left panel' : 'Ознакомьтесь с инструкцией в левом блоке', 'success');
    });
  }
});
