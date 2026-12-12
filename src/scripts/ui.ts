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

function initHeader(): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  if (!header) return;
  const update = (): void => {
    header.toggleAttribute('data-scrolled', window.scrollY > 8);
  };
  update();
  window.addEventListener('scroll', update, { passive: true });
}

function initReveal(): void {
  const root = document.documentElement;
  const items = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];

  if (!('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'));
    root.classList.add('js');
    return;
  }

  // Anything already on screen stays as it is; only content further down
  // the page fades in, so nothing flickers on load.
  const pending = items.filter((item) => {
    const onScreen = item.getBoundingClientRect().top < window.innerHeight;
    if (onScreen) item.classList.add('is-visible');
    return !onScreen;
  });
  root.classList.add('js');

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  pending.forEach((item) => observer.observe(item));
}

// Long reference lists marked data-fold-mobile are open in the HTML, so they
// read in full without scripting and on large screens. On a phone they start
// closed to shorten the page, unless the address points at or into one.
function initFolds(): void {
  if (!window.matchMedia('(max-width: 47.99rem)').matches) return;
  let target: Element | null = null;
  try {
    target = window.location.hash ? document.querySelector(window.location.hash) : null;
  } catch {
    target = null;
  }
  document.querySelectorAll<HTMLDetailsElement>('details[data-fold-mobile]').forEach((fold) => {
    if (target && (fold.contains(target) || target.contains(fold))) return;
    fold.open = false;
  });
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

// The "On this page" row: mark the link for the section being read, and on
// a phone (where the row is one line that scrolls sideways) keep that link
// in view. Without this the row is still a plain list of links.
function initPageNav(): void {
  const nav = document.querySelector<HTMLElement>('[data-page-nav]');
  if (!nav || !('IntersectionObserver' in window)) return;
  const scroller = nav.querySelector<HTMLElement>('ul');
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const targets = links
    .map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))))
    .filter((target): target is HTMLElement => target !== null);
  if (!scroller || !targets.length) return;

  const visible = new Set<Element>();
  let current: HTMLAnchorElement | undefined;

  const mark = (): void => {
    // The first listed section that is on screen; before the first section
    // and after the last, the last one that was.
    const target = targets.find((item) => visible.has(item));
    if (!target) {
      // Back above the first section (the hero): nothing is current.
      if (current && targets[0].getBoundingClientRect().top > window.innerHeight * 0.45) {
        current.removeAttribute('aria-current');
        current = undefined;
      }
      return;
    }
    const link = links.find((item) => item.hash === `#${target.id}`);
    if (!link || link === current) return;
    current?.removeAttribute('aria-current');
    link.setAttribute('aria-current', 'location');
    current = link;
    if (scroller.scrollWidth > scroller.clientWidth) {
      const left = link.offsetLeft - (scroller.clientWidth - link.offsetWidth) / 2;
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      scroller.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
    }
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      mark();
    },
    // A band across the upper middle of the window: a section is "current"
    // while it crosses that band.
    { rootMargin: '-30% 0px -55% 0px' },
  );
  targets.forEach((target) => observer.observe(target));
}

initTextSize();
initPrint();
initMenu();
initHeader();
initPageNav();
initFolds();
initReveal();
