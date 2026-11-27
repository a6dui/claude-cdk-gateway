function replayEntrance(element) {
  element.classList.remove('is-entering');
  element.getAnimations().forEach(animation => animation.cancel());
  requestAnimationFrame(() => element.classList.add('is-entering'));
}

document.querySelectorAll('[data-tabs]').forEach(tabList => {
  const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'));
  if (tabList.classList.contains('console-nav')) {
    const horizontal = matchMedia('(max-width: 740px)');
    const syncOrientation = () => tabList.setAttribute('aria-orientation', horizontal.matches ? 'horizontal' : 'vertical');
    horizontal.addEventListener('change', syncOrientation);
    syncOrientation();
  }

  function select(tab, focus = false) {
    if (tab.getAttribute('aria-selected') === 'true') return;
    tabs.forEach((item, i) => {
      const active = item === tab;
      const panel = document.getElementById(item.getAttribute('aria-controls'));
      item.setAttribute('aria-selected', active);
      item.tabIndex = active ? 0 : -1;
      panel.hidden = !active;
      if (active) {
        tabList.style.setProperty('--tab', i);
        replayEntrance(panel);
      }
    });
    if (focus) tab.focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
      const vertical = tabList.getAttribute('aria-orientation') === 'vertical';
      const positions = {
        [vertical ? 'ArrowDown' : 'ArrowRight']: (index + 1) % tabs.length,
        [vertical ? 'ArrowUp' : 'ArrowLeft']: (index + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      select(tabs[positions[event.key]], true);
    });
  });
});

document.querySelectorAll('[data-dialog]').forEach(button => {
  button.addEventListener('click', () => document.getElementById(button.dataset.dialog).showModal());
});

function statusPill(text, tone) {
  const pill = document.createElement('span');
  pill.className = 'status-pill ' + tone;
  pill.textContent = text;
  return pill;
}
