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

initMenu();
initHeader();
initFolds();
initReveal();
