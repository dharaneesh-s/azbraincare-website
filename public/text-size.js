// Applies a remembered "Larger text" choice before the page is first painted,
// so the text does not jump after it appears. Loaded from <head> as a plain
// (blocking) file because the Content-Security-Policy allows no inline script.
// The only thing this site ever stores in the browser is this one preference.
// Storage can be switched off or blocked; the site then simply starts at the
// standard size. ui.ts handles the button itself.
(function () {
  try {
    if (window.localStorage.getItem('azbc-text-size') === 'large') {
      document.documentElement.classList.add('text-large');
    }
  } catch (error) {
    /* no storage: standard size */
  }
})();
