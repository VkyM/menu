/**
 * Dynamic A3 Restaurant Menu Card Renderer
 * Loads ./menu.json, applies theme variables, builds fallback images,
 * and paginates categories cleanly across A3 landscape sheets.
 */

const MENU_JSON_PATH = './menu.json';

// Inline SVG fallback generator so broken/missing local images still look sharp in print
function createFallbackImage(label, bgHex = '#ff4500', accentHex = '#ffc107') {
  const safeLabel = String(label || 'Dish').slice(0, 22).replace(/[<>&"']/g, '');
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bgHex}"/>
          <stop offset="100%" stop-color="#2b1810"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#g)"/>
      <circle cx="300" cy="180" r="74" fill="${accentHex}" fill-opacity="0.22" stroke="${accentHex}" stroke-width="3"/>
      <path d="M268 182h64M300 150v64" stroke="${accentHex}" stroke-width="4" stroke-linecap="round"/>
      <text x="300" y="295" text-anchor="middle" fill="#fff8ec" font-family="Outfit, Arial, sans-serif" font-size="24" font-weight="700">${safeLabel}</text>
      <text x="300" y="325" text-anchor="middle" fill="${accentHex}" font-family="Outfit, Arial, sans-serif" font-size="14" letter-spacing="2">IMAGE COMING SOON</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function formatINR(amount) {
  const num = Number(amount);
  if (Number.isNaN(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2
  }).format(num);
}

function applyTheme(theme = {}) {
  const root = document.documentElement;
  if (theme.primaryColor) root.style.setProperty('--primary', theme.primaryColor);
  if (theme.secondaryColor) root.style.setProperty('--secondary', theme.secondaryColor);
  if (theme.backgroundColor) root.style.setProperty('--bg', theme.backgroundColor);
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function attachFallback(imgEl, label, theme) {
  const fallbackSrc = createFallbackImage(
    label,
    theme?.primaryColor || '#ff4500',
    theme?.secondaryColor || '#ffc107'
  );
  if (!imgEl.getAttribute('src')) {
    imgEl.src = fallbackSrc;
    return;
  }
  imgEl.addEventListener('error', function onErr() {
    imgEl.removeEventListener('error', onErr);
    imgEl.src = fallbackSrc;
  });
}

/**
 * Paginates categories into A3-sized chunks so each printed page looks balanced
 * and no food item card ever splits across pages.
 * - Page 1 holds up to 4 items (leaves room for the full hero header + category banner)
 * - Continuation pages hold up to 6 items (compact header + category banner)
 */
function paginateCategories(categories = []) {
  const pages = [];

  const getCapacity = (pageIndex) => (pageIndex === 0 ? 30 : 32);

  let currentPage = { sections: [], usedUnits: 0, capacity: getCapacity(0) };

  categories.forEach((category) => {
    const items = Array.isArray(category.items) ? category.items : [];
    if (items.length === 0) return;

    let offset = 0;
    let isContinuation = false;

    while (offset < items.length) {
      // Reserve 1.5 units of space for the category banner
      const bannerCost = 1.5;
      const availableForItems = Math.floor(currentPage.capacity - currentPage.usedUnits - bannerCost);

      // Move to a fresh A3 page if we cannot fit banner + at least 2 items
      if (availableForItems < 2 && currentPage.sections.length > 0) {
        pages.push(currentPage);
        currentPage = {
          sections: [],
          usedUnits: 0,
          capacity: getCapacity(pages.length)
        };
        continue;
      }

      const maxItemsHere = Math.max(2, Math.floor(currentPage.capacity - currentPage.usedUnits - bannerCost));
      const slice = items.slice(offset, offset + maxItemsHere);

      currentPage.sections.push({
        category,
        items: slice,
        isContinuation
      });

      currentPage.usedUnits += bannerCost + slice.length;
      offset += slice.length;
      isContinuation = true;

      if (offset < items.length) {
        pages.push(currentPage);
        currentPage = {
          sections: [],
          usedUnits: 0,
          capacity: getCapacity(pages.length)
        };
      }
    }
  });

  if (currentPage.sections.length > 0) {
    pages.push(currentPage);
  }

  return pages;
}

function buildHeader(restaurant, isFirstPage) {
  const wrapper = document.createElement('header');
  if (isFirstPage) {
    wrapper.className = 'hero-header';
    wrapper.innerHTML = `
      <div class="hero-logo-wrap">
        <img class="hero-logo" src="${escapeHTML(restaurant.logo)}" alt="${escapeHTML(restaurant.name)} logo" />
      </div>
      <div class="hero-text">
        <h1 class="hero-title">${escapeHTML(restaurant.name)}</h1>
        <div class="hero-tagline-row">
          <span class="hero-tagline">${escapeHTML(restaurant.tagline)}</span>
          <span class="hero-pill">Signature Menu</span>
        </div>
      </div>
    `;
  } else {
    wrapper.className = 'compact-header';
    wrapper.innerHTML = `
      <div class="compact-header-left">
        <img class="compact-logo" src="${escapeHTML(restaurant.logo)}" alt="${escapeHTML(restaurant.name)} logo" />
        <span class="compact-title">${escapeHTML(restaurant.name)}</span>
      </div>
      <span class="compact-tagline">${escapeHTML(restaurant.tagline)}</span>
    `;
  }

  const logoImg = wrapper.querySelector('img');
  attachFallback(logoImg, restaurant.name || 'Logo', restaurant.theme);
  return wrapper;
}

function buildCategorySection(section, theme) {
  const { category, items, isContinuation } = section;
  const sectionEl = document.createElement('section');
  sectionEl.className = `category-section${category.featured ? ' is-featured' : ''}`;

  const countLabel = `${items.length} ${items.length === 1 ? 'Dish' : 'Dishes'}`;
  sectionEl.innerHTML = `
    <div class="category-banner">
      <img class="category-banner-img" src="${escapeHTML(category.image)}" alt="${escapeHTML(category.name)}" />
      <div class="category-banner-overlay"></div>
      <div class="category-banner-content">
        <div>
          <span class="category-kicker">${isContinuation ? 'Continued' : 'Chef’s Selection'}</span>
          <h2 class="category-title">${escapeHTML(category.name)}</h2>
          <p class="category-desc">${escapeHTML(category.description || '')}</p>
        </div>
        <span class="category-count">${countLabel}</span>
      </div>
    </div>
    <div class="items-grid"></div>
  `;

  const bannerImg = sectionEl.querySelector('.category-banner-img');
  attachFallback(bannerImg, category.name, theme);

  const gridEl = sectionEl.querySelector('.items-grid');

  items.forEach((item) => {
    const card = document.createElement('article');
    card.className = `food-card${item.isPopular ? ' is-popular' : ''}`;

    const isVeg = Boolean(item.isVeg);
    const smallPrice = item.smallPrice ?? item.price;
    const bigPrice = item.bigPrice;

    card.innerHTML = `
      <div class="food-body">
        <div class="food-head">
          <div class="food-title-wrap">
            <h3 class="food-name">${escapeHTML(item.name)}</h3>
          </div>
          <span class="diet-mark ${isVeg ? 'veg' : 'nonveg'}" title="${isVeg ? 'Vegetarian' : 'Non-Vegetarian'}"></span>
        </div>
        <p class="food-desc">${escapeHTML(item.description || '')}</p>
        <div class="food-prices">
          <div class="price-option">
            <span>Small</span>
            <strong>${escapeHTML(formatINR(smallPrice))}</strong>
          </div>
          ${bigPrice != null ? `
            <div class="price-option">
              <span>Big</span>
              <strong>${escapeHTML(formatINR(bigPrice))}</strong>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    gridEl.appendChild(card);
  });

  return sectionEl;
}

function buildFooter(restaurant, pageNumber, totalPages) {
  const footer = document.createElement('footer');
  footer.className = 'page-footer';
  footer.innerHTML = `
    <div class="footer-info">
      <span><strong>Call:</strong> ${escapeHTML(restaurant.phone || '')}</span>
      <span>•</span>
      <span><strong>Address:</strong> ${escapeHTML(restaurant.address || '')}</span>
    </div>
    <span class="footer-page-num">Page ${pageNumber} of ${totalPages}</span>
  `;
  return footer;
}

function renderMenu(data) {
  const root = document.getElementById('menu-root');
  const restaurant = data.restaurant || {};
  const categories = Array.isArray(data.categories) ? data.categories : [];

  applyTheme(restaurant.theme);
  document.title = `${restaurant.name || 'Restaurant'} — Menu Card`;
  const toolbarTitle = document.getElementById('toolbar-title');
  if (toolbarTitle) toolbarTitle.textContent = `${restaurant.name || 'Restaurant'} Menu`;

  root.innerHTML = '';

  const pages = paginateCategories(categories);
  const totalPages = pages.length;

  pages.forEach((pageData, index) => {
    const pageEl = document.createElement('article');
    pageEl.className = 'a4-page';
    pageEl.setAttribute('aria-label', `Menu Page ${index + 1} of ${totalPages}`);

    const inner = document.createElement('div');
    inner.className = 'page-inner';

    inner.appendChild(buildHeader(restaurant, index === 0));

    const body = document.createElement('div');
    body.className = 'page-body';
    const leftColumn = document.createElement('div');
    const rightColumn = document.createElement('div');
    leftColumn.className = 'menu-column';
    rightColumn.className = 'menu-column';

    const thirdColumn = document.createElement('div');
    thirdColumn.className = 'menu-column';

    pageData.sections.forEach((section, sectionIndex) => {
      const columns = [leftColumn, rightColumn, thirdColumn];
      columns[sectionIndex % 3].appendChild(buildCategorySection(section, restaurant.theme));
    });

    body.appendChild(leftColumn);
    body.appendChild(rightColumn);
    body.appendChild(thirdColumn);
    inner.appendChild(body);

    inner.appendChild(buildFooter(restaurant, index + 1, totalPages));
    pageEl.appendChild(inner);
    root.appendChild(pageEl);
  });
}

function renderError(err) {
  const root = document.getElementById('menu-root');
  root.innerHTML = `
    <div class="state-card" role="alert">
      <h2>Unable to Load Menu Data</h2>
      <p>
        We could not fetch <strong>menu.json</strong>. If you opened this file directly with
        <code>file://</code>, browsers block local fetch requests. Please run it from a local server
        (for example, VS Code Live Server or <code>npx serve</code>).
      </p>
      <code>${escapeHTML(err?.message || 'Unknown error')}</code>
    </div>
  `;
}

async function initMenu() {
  try {
    const response = await fetch(MENU_JSON_PATH, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} (${response.statusText}) while loading ${MENU_JSON_PATH}`);
    }
    const data = await response.json();
    renderMenu(data);
  } catch (error) {
    console.error('Menu loading error:', error);
    renderError(error);
  }
}

document.addEventListener('DOMContentLoaded', initMenu);

