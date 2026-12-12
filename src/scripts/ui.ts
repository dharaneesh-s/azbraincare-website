// Progressive enhancement only: the site reads and navigates without this file.

function initMenu(): void {
  const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  if (!toggle || !menu) return;

  const setOpen = (open: boolean): void => {
    toggle.setAttribute('aria-expanded', String(open));
    menu.toggleAttribute('data-open', open);
  };

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });

  menu.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    setOpen(false);
    toggle.focus();
  });
}

// The bar's border appears once the page has scrolled, and --header-h follows
// the bar's real height: it grows with "Larger text" and can wrap to two rows
// on a narrow phone. Jump links and the menu panel are sized from it.
function initHeader(): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  if (!header) return;
  const update = (): void => {
    header.toggleAttribute('data-scrolled', window.scrollY > 8);
  };
  update();
  window.addEventListener('scroll', update, { passive: true });

  const menu = header.querySelector<HTMLElement>('[data-menu]');
  const measure = (): void => {
    // The open menu panel is part of the header; measure the bar without it.
    const panel = menu?.hasAttribute('data-open') && getComputedStyle(menu).flexBasis === '100%' ? menu.offsetHeight : 0;
    const height = header.offsetHeight - panel;
    if (height > 0) document.documentElement.style.setProperty('--header-h', `${height}px`);
  };
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(header);
}

// "Larger text". The class on <html> is the state; every copy of the button
// mirrors it in aria-pressed. The choice is kept in localStorage when the
// browser allows it, and simply lasts for the page when it does not.
const TEXT_SIZE_KEY = 'azbc-text-size';

function initTextSize(): void {
  const root = document.documentElement;
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-text-size]')];
  if (!buttons.length) return;

  const reflect = (): void => {
    const large = root.classList.contains('text-large');
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(large)));
  };

  const set = (large: boolean): void => {
    root.classList.toggle('text-large', large);
    reflect();
    try {
      if (large) window.localStorage.setItem(TEXT_SIZE_KEY, 'large');
      else window.localStorage.removeItem(TEXT_SIZE_KEY);
    } catch {
      /* storage unavailable: the choice lasts for this page */
    }
  };

  reflect();
  buttons.forEach((button) => {
    button.addEventListener('click', () => set(!root.classList.contains('text-large')));
  });

  // Another tab changed the setting: follow it.
  window.addEventListener('storage', (event) => {
    if (event.key !== TEXT_SIZE_KEY) return;
    root.classList.toggle('text-large', event.newValue === 'large');
    reflect();
  });
}

// "Print your visit details" and similar: the button opens the browser's
// print dialog; the print stylesheet decides what goes on the paper.
function initPrint(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-print]').forEach((button) => {
    button.addEventListener('click', () => window.print());
  });
}

// "On this page": mark the link for the section being read. The section is
// worked out from the scroll position, once a frame at most: it is the last
// listed section whose top has passed a line a third of the way down the
// window. Above the first section nothing is marked, and nothing stays
// marked once the last section has scrolled away. Without this the block is
// still a plain list of links.
function initPageNav(): void {
  const nav = document.querySelector<HTMLElement>('[data-page-nav]');
  if (!nav) return;
  const pairs = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
    .map((link) => ({ link, target: document.getElementById(decodeURIComponent(link.hash.slice(1))) }))
    .filter((pair): pair is { link: HTMLAnchorElement; target: HTMLElement } => pair.target !== null);
  if (!pairs.length) return;
  // In the order the sections come on the page, whatever order the links are in.
  pairs.sort((a, b) => (a.target.compareDocumentPosition(b.target) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

  let current: HTMLAnchorElement | undefined;
  let queued = false;

  const mark = (): void => {
    queued = false;
    const line = window.innerHeight / 3;
    let found: (typeof pairs)[number] | undefined;
    for (const pair of pairs) {
      if (pair.target.getBoundingClientRect().top <= line) found = pair;
    }
    // Past the end of that section (the closing band, the footer): nothing.
    if (found && found === pairs[pairs.length - 1] && found.target.getBoundingClientRect().bottom < 0) found = undefined;
    const link = found?.link;
    if (link === current) return;
    current?.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'location');
    current = link;
  };

  const queue = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(mark);
  };

  mark();
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
}

// Marks that scripting is running; nothing is hidden on the strength of it.
document.documentElement.classList.add('js');

initTextSize();
initPrint();
initMenu();
initHeader();
initPageNav();
