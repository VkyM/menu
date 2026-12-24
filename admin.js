const STORAGE_KEY = 'cremelia-menu-data';
const MENU_JSON_PATH = './menu.json';

let menuData = { restaurant: {}, categories: [] };
let selectedCategoryIndex = 0;

const $ = (id) => document.getElementById(id);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function showToast(message) {
  const toast = $('admin-toast');
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2200);
}

function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(menuData));
}

function normalizedCategory(category) {
  return {
    name: category.name || 'Untitled Category',
    description: category.description || '',
    image: category.image || '',
    featured: Boolean(category.featured),
    column: Number.isInteger(category.column) ? category.column : undefined,
    items: Array.isArray(category.items) ? category.items.map(normalizedItem) : []
  };
}

function normalizedItem(item) {
  const normalized = {
    name: item.name || 'Untitled Item',
    description: item.description || '',
    smallPrice: Number(item.smallPrice ?? item.price ?? 0),
    isVeg: item.isVeg !== false,
    isPopular: Boolean(item.isPopular),
    image: item.image || ''
  };
  if (item.bigPrice !== undefined && item.bigPrice !== null && item.bigPrice !== '') {
    normalized.bigPrice = Number(item.bigPrice);
  }
  return normalized;
}

async function loadMenu() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      menuData = JSON.parse(saved);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  if (!saved) {
    const response = await fetch(MENU_JSON_PATH, { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load menu.json');
    menuData = await response.json();
  }

  menuData.restaurant = menuData.restaurant || {};
  menuData.categories = (menuData.categories || []).map(normalizedCategory);
  if (!menuData.categories.length) selectedCategoryIndex = -1;
  renderCategoryList();
  selectCategory(selectedCategoryIndex);
}

function renderCategoryList() {
  const list = $('category-list');
  list.innerHTML = '';

  menuData.categories.forEach((category, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `category-row${index === selectedCategoryIndex ? ' active' : ''}`;
    const image = category.image
      ? `<img src="${escapeHtml(category.image)}" alt="" />`
      : '<img alt="" />';
    button.innerHTML = `${image}<span>${escapeHtml(category.name)}</span>`;
    button.addEventListener('click', () => selectCategory(index));
    list.appendChild(button);
  });

  if (!menuData.categories.length) {
    list.innerHTML = '<p class="empty-state">No categories yet</p>';
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function selectCategory(index) {
  if (index < 0 || index >= menuData.categories.length) {
    selectedCategoryIndex = -1;
    $('category-index').value = '-1';
    $('category-name').value = '';
    $('category-description').value = '';
    $('category-image').value = '';
    $('category-featured').checked = false;
    $('banner-preview').innerHTML = '<span>No category selected</span>';
    $('items-category-name').textContent = 'Select a category';
    $('items-list').innerHTML = '<p class="empty-state">Add or select a category to manage items</p>';
    renderCategoryList();
    return;
  }

  selectedCategoryIndex = index;
  const category = menuData.categories[index];
  $('category-index').value = String(index);
  $('category-name').value = category.name;
  $('category-description').value = category.description || '';
  $('category-image').value = category.image || '';
  $('category-featured').checked = Boolean(category.featured);
  updateBannerPreview(category.image);
  $('items-category-name').textContent = category.name;
  renderCategoryList();
  renderItems();
}

function updateBannerPreview(source) {
  const preview = $('banner-preview');
  if (!source) {
    preview.innerHTML = '<span>No banner selected</span>';
    return;
  }
  preview.innerHTML = `<img src="${escapeHtml(source)}" alt="Category banner preview" />`;
}

function renderItems() {
  const list = $('items-list');
  list.innerHTML = '';
  if (selectedCategoryIndex < 0) return;

  const items = menuData.categories[selectedCategoryIndex].items;
  if (!items.length) {
    list.innerHTML = '<p class="empty-state">No menu items in this category</p>';
    return;
  }

  items.forEach((item, index) => {
    const row = document.createElement('article');
    row.className = 'item-row';
    const price = item.bigPrice !== undefined
      ? `₹${item.smallPrice} / ₹${item.bigPrice}`
      : `₹${item.smallPrice}`;
    row.innerHTML = `
      <div class="item-main">
        <strong>${escapeHtml(item.name)}</strong>
        <span>${escapeHtml(item.description || 'No description')}</span>
      </div>
      <div class="item-price">${escapeHtml(price)}</div>
      <div class="item-badges">
        <span class="item-badge">${item.isVeg ? 'Veg' : 'Non-veg'}</span>
        ${item.isPopular ? '<span class="item-badge popular">Popular</span>' : ''}
      </div>
      <button class="admin-button secondary item-edit" type="button">Edit</button>
    `;
    row.queryListener = row.addEventListener('click', () => openItemDialog(index));
    list.appendChild(row);
  });
}

function openItemDialog(index = -1) {
  if (selectedCategoryIndex < 0) {
    showToast('Select or add a category first');
    return;
  }

  const isEdit = index >= 0;
  const item = isEdit
    ? menuData.categories[selectedCategoryIndex].items[index]
    : { name: '', description: '', smallPrice: '', bigPrice: '', isVeg: true, isPopular: false };

  $('item-dialog-title').textContent = isEdit ? 'Edit Menu Item' : 'Add Menu Item';
  $('item-index').value = String(index);
  $('item-name').value = item.name || '';
  $('item-description').value = item.description || '';
  $('item-small-price').value = item.smallPrice ?? '';
  $('item-big-price').value = item.bigPrice ?? '';
  $('item-veg').checked = item.isVeg !== false;
  $('item-popular').checked = Boolean(item.isPopular);
  $('delete-item').hidden = !isEdit;
  $('item-dialog').showModal();
}

function addCategory() {
  const category = normalizedCategory({
    name: 'New Category',
    description: '',
    image: '',
    items: []
  });
  menuData.categories.push(category);
  selectCategory(menuData.categories.length - 1);
  saveToStorage();
  $('category-name').focus();
  $('category-name').select();
  showToast('Category added');
}

function addEventListeners() {
  $('add-category').addEventListener('click', addCategory);
  $('add-item').addEventListener('click', () => openItemDialog());
  $('close-item-dialog').addEventListener('click', () => $('item-dialog').close());

  $('category-image').addEventListener('input', (event) => updateBannerPreview(event.target.value.trim()));
  $('category-image-file').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast('Banner image must be smaller than 4 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      $('category-image').value = reader.result;
      updateBannerPreview(reader.result);
    };
    reader.readAsDataURL(file);
  });

  $('category-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (selectedCategoryIndex < 0) return;
    const category = menuData.categories[selectedCategoryIndex];
    category.name = $('category-name').value.trim() || 'Untitled Category';
    category.description = $('category-description').value.trim();
    category.image = $('category-image').value.trim();
    category.featured = $('category-featured').checked;
    saveToStorage();
    selectCategory(selectedCategoryIndex);
    showToast('Category saved');
  });

  $('delete-category').addEventListener('click', () => {
    if (selectedCategoryIndex < 0) return;
    if (!window.confirm(`Delete "${menuData.categories[selectedCategoryIndex].name}"?`)) return;
    menuData.categories.splice(selectedCategoryIndex, 1);
    selectedCategoryIndex = menuData.categories.length ? Math.min(selectedCategoryIndex, menuData.categories.length - 1) : -1;
    saveToStorage();
    selectCategory(selectedCategoryIndex);
    showToast('Category deleted');
  });

  $('item-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (selectedCategoryIndex < 0) return;
    const index = Number($('item-index').value);
    const item = normalizedItem({
      name: $('item-name').value.trim(),
      description: $('item-description').value.trim(),
      smallPrice: $('item-small-price').value,
      bigPrice: $('item-big-price').value,
      isVeg: $('item-veg').checked,
      isPopular: $('item-popular').checked
    });

    const items = menuData.categories[selectedCategoryIndex].items;
    if (index >= 0) items[index] = item;
    else items.push(item);

    saveToStorage();
    $('item-dialog').close();
    renderItems();
    showToast(index >= 0 ? 'Menu item updated' : 'Menu item added');
  });

  $('delete-item').addEventListener('click', () => {
    const index = Number($('item-index').value);
    if (index < 0 || selectedCategoryIndex < 0) return;
    if (!window.confirm(`Delete "${menuData.categories[selectedCategoryIndex].items[index].name}"?`)) return;
    menuData.categories[selectedCategoryIndex].items.splice(index, 1);
    saveToStorage();
    $('item-dialog').close();
    renderItems();
    showToast('Menu item deleted');
  });

  $('save-menu').addEventListener('click', () => {
    saveToStorage();
    showToast('Changes saved. Open View Menu to preview.');
  });

  $('export-json').addEventListener('click', () => {
    const cleanMenu = {
      restaurant: menuData.restaurant || {},
      categories: menuData.categories.map((category) => {
        const cleanCategory = {
          name: category.name,
          description: category.description || '',
          image: category.image || ''
        };
        if (category.featured) cleanCategory.featured = true;
        cleanCategory.items = category.items.map((item) => {
          const cleanItem = {
            name: item.name,
            description: item.description || '',
            smallPrice: Number(item.smallPrice ?? item.price ?? 0),
            isVeg: item.isVeg !== false,
            isPopular: Boolean(item.isPopular),
            image: item.image || ''
          };
          if (item.bigPrice !== undefined && item.bigPrice !== null && item.bigPrice !== '') {
            cleanItem.bigPrice = Number(item.bigPrice);
          }
          return cleanItem;
        });
        return cleanCategory;
      })
    };

    const blob = new Blob([JSON.stringify(cleanMenu, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'menu.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $('import-json').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const imported = JSON.parse(await file.text());
      if (!imported.categories || !Array.isArray(imported.categories)) throw new Error('Invalid menu JSON');
      menuData = {
        restaurant: imported.restaurant || {},
        categories: imported.categories.map(normalizedCategory)
      };
      selectedCategoryIndex = menuData.categories.length ? 0 : -1;
      saveToStorage();
      selectCategory(selectedCategoryIndex);
      showToast('Menu JSON imported');
    } catch (error) {
      showToast(error.message || 'Could not import JSON');
    }
    event.target.value = '';
  });
}

window.addEventListener('DOMContentLoaded', async () => {
  addEventListeners();
  try {
    await loadMenu();
  } catch (error) {
    showToast(error.message);
  }
});
