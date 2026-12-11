/* Конфигурация разделов: заголовок, описание и компонент. */
const TOOLS = {
  banner: {
    index: 1,
    title: 'Создание баннера',
    desc: 'Соберите рекламный баннер/креатив и экспортируйте его для дальнейшего монтажа.',
    src: 'components/banner.html',
  },
  montage: {
    index: 2,
    title: 'Монтаж в видео',
    desc: 'Добавьте 5-секундную вставку и оверлеи на исходные ролики, затем экспортируйте результат.',
    src: 'components/montage.html',
  },
  audio: {
    index: 3,
    title: 'Подгонка аудио',
    desc: 'Подгоните аудиодорожку под нужную длительность перед использованием в ролике.',
    src: 'components/audio.html',
  },
};

const navItems = Array.from(document.querySelectorAll('.nav-item[data-target]'));
const frame = document.getElementById('toolFrame');
const title = document.getElementById('pageTitle');
const desc = document.getElementById('pageDesc');
const step = document.getElementById('pageStep');
const app = document.querySelector('.app');
const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebarToggle');
const sidebarScrim = document.getElementById('sidebarScrim');
const desktopGate = document.getElementById('desktopGate');

function updateDesktopGate() {
  if (!desktopGate) return;
  const isMobile = window.matchMedia('(max-width: 980px)').matches || window.matchMedia('(pointer: coarse) and (max-width: 1180px)').matches;
  desktopGate.hidden = !isMobile;
  document.body.classList.toggle('desktop-blocked', isMobile);
}
updateDesktopGate();
window.addEventListener('resize', updateDesktopGate);

function selectTool(key, { updateHash = true, pushHistory = false } = {}) {
  const tool = TOOLS[key] || TOOLS.banner;
  const resolvedKey = TOOLS[key] ? key : 'banner';

  navItems.forEach((btn) => {
    const active = btn.dataset.target === resolvedKey;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  title.textContent = tool.title;
  desc.textContent = tool.desc;
  step.textContent = `Раздел ${tool.index} из ${Object.keys(TOOLS).length}`;
  frame.title = tool.title;
  if (frame.getAttribute('src') !== tool.src) frame.src = tool.src;

  if (updateHash) {
    const hash = `#${resolvedKey}`;
    if (location.hash !== hash) {
      if (pushHistory) history.pushState(null, '', hash);
      else history.replaceState(null, '', hash);
    }
  }
}

navItems.forEach((btn) => {
  btn.setAttribute('aria-controls', 'toolFrame');
  btn.addEventListener('click', () => selectTool(btn.dataset.target, { pushHistory: true }));
});

window.addEventListener('hashchange', () => {
  selectTool((location.hash || '').slice(1), { updateHash: false });
});

function setSidebarState(isOpen) {
  if (!sidebar || !sidebarToggle) return;
  const mobile = window.matchMedia('(max-width: 980px)').matches;
  if (mobile) {
    sidebar.classList.toggle('is-open', isOpen);
    sidebar.classList.remove('is-collapsed');
    if (sidebarScrim) sidebarScrim.hidden = !isOpen;
  } else {
    sidebar.classList.toggle('is-collapsed', !isOpen);
    sidebar.classList.remove('is-open');
    if (sidebarScrim) sidebarScrim.hidden = true;
  }
  app?.classList.toggle('menu-collapsed', !isOpen && !mobile);
  sidebarToggle.setAttribute('aria-expanded', String(isOpen));
  sidebarToggle.setAttribute('aria-label', isOpen ? 'Свернуть меню' : 'Открыть меню');
}

if (sidebarToggle && sidebar) {
  setSidebarState(window.matchMedia('(max-width: 980px)').matches ? false : true);
  sidebarToggle.addEventListener('click', () => {
    const mobile = window.matchMedia('(max-width: 980px)').matches;
    const isOpen = mobile ? sidebar.classList.contains('is-open') : !sidebar.classList.contains('is-collapsed');
    setSidebarState(!isOpen);
  });
  sidebarScrim?.addEventListener('click', () => setSidebarState(false));
  navItems.forEach((btn) => btn.addEventListener('click', () => {
    if (window.matchMedia('(max-width: 980px)').matches) setSidebarState(false);
  }));
  const mobileMenuQuery = window.matchMedia('(max-width: 980px)');
  let desktopMenuOpen = true;
  mobileMenuQuery.addEventListener('change', (event) => {
    if (event.matches) {
      desktopMenuOpen = !sidebar.classList.contains('is-collapsed');
      setSidebarState(false);
    } else {
      setSidebarState(desktopMenuOpen);
    }
  });
}

/* Поддержка прямых ссылок на раздел: index.html#montage */
const initialKey = (location.hash || '').slice(1);
selectTool(initialKey, { updateHash: false });
if (!TOOLS[initialKey]) history.replaceState(null, '', '#banner');
