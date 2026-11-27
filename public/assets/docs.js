(() => {
  const links = Array.from(document.querySelectorAll('.doc-nav a'));
  function markLocation() {
    const selected = links.find(link => link.hash === location.hash) || links[0];
    links.forEach(link => {
      if (link === selected) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  addEventListener('hashchange', markLocation);
  markLocation();

  document.querySelectorAll('[data-copy]').forEach(button => {
    let reset;
    button.addEventListener('click', async () => {
      const code = document.getElementById(button.dataset.copy);
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = 'Скопировано ✓';
      } catch {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(code);
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = 'Выделено';
      }
      clearTimeout(reset);
      reset = setTimeout(() => { button.textContent = 'Копировать'; }, 1700);
    });
  });
})();
