// Apply the saved theme before first paint to avoid a flash of the wrong theme.
(function () {
  try {
    var saved = JSON.parse(localStorage.getItem('fitcircle-ui') || '{}');
    var t = (saved.state && saved.state.theme) || 'system';
    var dark =
      t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch {
    /* ignore */
  }
})();
