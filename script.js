'use strict';

/* =========================================================
   Income & Expense Tracker
   Vanilla JavaScript (ES6+). Sections:
   1. Constants & state
   2. Small helpers (formatting, storage, calculations)
   3. Validation
   4. Rendering
   5. Actions (add / edit / delete / export)
   6. Currency conversion (fetch + async/await)
   7. Theme
   8. Event wiring & init
   ========================================================= */

/* ---------- 1. Constants & state ---------- */
const STORAGE_KEY = 'tracker.transactions.v1';
const THEME_KEY = 'tracker.theme.v1';
const BASE_CURRENCY = 'INR';
const RATES_URL = `https://open.er-api.com/v6/latest/${BASE_CURRENCY}`;
const MAX_AMOUNT = 1_000_000_000;

const CATEGORIES = {
  Income: ['Allowance', 'Salary', 'Freelance', 'Scholarship', 'Gift', 'Other'],
  Expense: ['Food', 'Transport', 'Education', 'Entertainment', 'Shopping', 'Bills', 'Health', 'Other'],
};

// One lookup for every element we touch, so the rest of the code stays short.
const $ = (selector) => document.querySelector(selector);
const els = {
  form: $('#transaction-form'),
  formHeading: $('#form-heading'),
  submitBtn: $('#submit-btn'),
  cancelBtn: $('#cancel-edit-btn'),
  description: $('#description'),
  amount: $('#amount'),
  type: $('#type'),
  category: $('#category'),
  date: $('#date'),
  list: $('#transaction-list'),
  emptyState: $('#empty-state'),
  filterType: $('#filter-type'),
  filterCategory: $('#filter-category'),
  totalIncome: $('#total-income'),
  totalExpense: $('#total-expense'),
  balance: $('#balance'),
  converted: $('#converted-balance'),
  chart: $('#category-chart'),
  chartEmpty: $('#chart-empty'),
  exportBtn: $('#export-btn'),
  themeToggle: $('#theme-toggle'),
  themeIcon: $('#theme-icon'),
  themeLabel: $('#theme-label'),
  currencySelect: $('#currency-select'),
  currencyStatus: $('#currency-status'),
  announcer: $('#announcer'),
};

const FIELD_NAMES = ['description', 'amount', 'type', 'category', 'date'];

const state = {
  transactions: [],
  filters: { type: 'all', category: 'all' },
  editingId: null,
  rates: null, // cached exchange rates (base: INR)
  currency: '', // selected second currency, '' = none
};

/* ---------- 2. Helpers ---------- */
const formatMoney = (value, currency = BASE_CURRENCY) =>
  new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
  }).format(value);

const formatDate = (isoDate) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

// Today as YYYY-MM-DD in the user's local time zone (toISOString would use UTC).
const todayISO = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

const makeId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

// Escape text before putting it inside an HTML template string (prevents XSS).
const escapeHTML = (text) =>
  String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const announce = (message) => {
  els.announcer.textContent = '';
  // Small delay so screen readers notice the change even if the text repeats.
  setTimeout(() => (els.announcer.textContent = message), 50);
};

/* --- localStorage (wrapped in try/catch: it can be blocked or full) --- */
const isValidTransaction = (t) =>
  t &&
  typeof t.id === 'string' &&
  typeof t.description === 'string' &&
  Number.isFinite(t.amount) &&
  (t.type === 'Income' || t.type === 'Expense') &&
  typeof t.category === 'string' &&
  typeof t.date === 'string';

const loadTransactions = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(parsed) ? parsed.filter(isValidTransaction) : [];
  } catch {
    return [];
  }
};

const saveTransactions = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.transactions));
  } catch {
    announce('Could not save to browser storage. Your changes may be lost on refresh.');
  }
};

/* --- Calculations (work in paise/cents to avoid 0.1 + 0.2 float errors) --- */
const calculateTotals = (transactions) => {
  const cents = transactions.reduce(
    (totals, { type, amount }) => {
      const value = Math.round(amount * 100);
      if (type === 'Income') totals.income += value;
      else totals.expense += value;
      return totals;
    },
    { income: 0, expense: 0 }
  );
  return {
    income: cents.income / 100,
    expense: cents.expense / 100,
    balance: (cents.income - cents.expense) / 100,
  };
};

const expensesByCategory = (transactions) => {
  const totals = transactions
    .filter(({ type }) => type === 'Expense')
    .reduce((map, { category, amount }) => {
      map[category] = (map[category] ?? 0) + Math.round(amount * 100);
      return map;
    }, {});
  return Object.entries(totals)
    .map(([category, cents]) => ({ category, amount: cents / 100 }))
    .sort((a, b) => b.amount - a.amount);
};

const getVisibleTransactions = () => {
  const { type, category } = state.filters;
  return state.transactions
    .filter((t) => type === 'all' || t.type === type)
    .filter((t) => category === 'all' || t.category === category)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
};

/* ---------- 3. Validation ---------- */
const validateTransaction = ({ description, amount, type, category, date }) => {
  const errors = {};

  if (!description.trim()) errors.description = 'Please enter a description.';
  else if (description.trim().length < 2) errors.description = 'Description must be at least 2 characters.';

  if (amount.trim() === '') errors.amount = 'Please enter an amount.';
  else if (!Number.isFinite(Number(amount))) errors.amount = 'Amount must be a number.';
  else if (Number(amount) <= 0) errors.amount = 'Amount must be greater than zero.';
  else if (Number(amount) > MAX_AMOUNT) errors.amount = 'That amount is too large.';

  if (!type) errors.type = 'Please choose Income or Expense.';
  if (!category) errors.category = 'Please choose a category.';

  if (!date) errors.date = 'Please pick a date.';
  else if (Number.isNaN(Date.parse(date))) errors.date = 'That date is not valid.';

  return errors;
};

const showErrors = (errors) => {
  FIELD_NAMES.forEach((name) => {
    const message = errors[name] ?? '';
    $(`#${name}-error`).textContent = message;
    els[name].setAttribute('aria-invalid', message ? 'true' : 'false');
  });
};

const clearFieldError = (name) => {
  $(`#${name}-error`).textContent = '';
  els[name].setAttribute('aria-invalid', 'false');
};

/* ---------- 4. Rendering ---------- */
const fillOptions = (select, options, placeholder, selected = '') => {
  select.innerHTML = [
    `<option value="">${escapeHTML(placeholder)}</option>`,
    ...options.map((opt) => `<option value="${escapeHTML(opt)}">${escapeHTML(opt)}</option>`),
  ].join('');
  select.value = options.includes(selected) ? selected : '';
};

const populateCategories = (type, selected = '') => {
  if (!type) return fillOptions(els.category, [], 'Select type first');
  fillOptions(els.category, CATEGORIES[type], 'Select category', selected);
};

const populateFilterCategories = () => {
  const all = [...new Set(Object.values(CATEGORIES).flat())].sort();
  els.filterCategory.innerHTML = [
    '<option value="all">All categories</option>',
    ...all.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`),
  ].join('');
  els.filterCategory.value = state.filters.category;
};

const renderSummary = () => {
  const { income, expense, balance } = calculateTotals(state.transactions);
  els.totalIncome.textContent = formatMoney(income);
  els.totalExpense.textContent = formatMoney(expense);
  els.balance.textContent = formatMoney(balance);
  els.balance.classList.toggle('is-negative', balance < 0);
  renderConverted(balance);
};

const transactionTemplate = ({ id, description, amount, type, category, date }) => {
  const sign = type === 'Income' ? '+' : '−';
  const label = escapeHTML(description);
  return `
    <li class="transaction ${type.toLowerCase()}" data-id="${escapeHTML(id)}">
      <div class="t-main">
        <p class="t-desc">${label}</p>
        <p class="t-meta">${escapeHTML(type)} · ${escapeHTML(category)} · <time datetime="${escapeHTML(date)}">${formatDate(date)}</time></p>
      </div>
      <p class="t-amount"><span class="visually-hidden">${escapeHTML(type)}: </span>${sign}${formatMoney(amount)}</p>
      <div class="t-actions">
        <button type="button" class="small-btn" data-action="edit" aria-label="Edit ${label}">Edit</button>
        <button type="button" class="small-btn danger" data-action="delete" aria-label="Delete ${label}">Delete</button>
      </div>
    </li>`;
};

const renderList = () => {
  const visible = getVisibleTransactions();
  els.list.innerHTML = visible.map(transactionTemplate).join('');

  const hasAny = state.transactions.length > 0;
  els.emptyState.hidden = visible.length > 0;
  if (!hasAny) {
    els.emptyState.textContent = 'No transactions yet. Add your first income or expense using the form to get started!';
  } else if (visible.length === 0) {
    els.emptyState.textContent = 'No transactions match these filters. Try choosing "All types" or "All categories".';
  }
  els.exportBtn.disabled = !hasAny;
};

const renderChart = () => {
  const data = expensesByCategory(state.transactions);
  const total = data.reduce((sum, { amount }) => sum + amount, 0);
  els.chartEmpty.hidden = data.length > 0;
  els.chart.innerHTML = data
    .map(({ category, amount }) => {
      const pct = total ? Math.round((amount / total) * 100) : 0;
      return `
        <li>
          <div class="bar-top"><span>${escapeHTML(category)}</span><span>${formatMoney(amount)} (${pct}%)</span></div>
          <div class="bar-track" role="img" aria-label="${escapeHTML(category)}: ${pct}% of expenses">
            <span class="bar-fill" style="--pct:${pct}%"></span>
          </div>
        </li>`;
    })
    .join('');
};

const render = () => {
  renderSummary();
  renderList();
  renderChart();
};

/* ---------- 5. Actions ---------- */
const readForm = () => ({
  description: els.description.value,
  amount: els.amount.value,
  type: els.type.value,
  category: els.category.value,
  date: els.date.value,
});

const resetForm = () => {
  els.form.reset();
  populateCategories('');
  els.date.value = todayISO();
  showErrors({});
};

const exitEditMode = () => {
  state.editingId = null;
  els.formHeading.textContent = 'Add a transaction';
  els.submitBtn.textContent = 'Add transaction';
  els.cancelBtn.hidden = true;
  resetForm();
};

const startEdit = (id) => {
  const tx = state.transactions.find((t) => t.id === id);
  if (!tx) return;
  state.editingId = id;
  els.description.value = tx.description;
  els.amount.value = tx.amount;
  els.type.value = tx.type;
  populateCategories(tx.type, tx.category);
  els.date.value = tx.date;
  showErrors({});
  els.formHeading.textContent = 'Edit transaction';
  els.submitBtn.textContent = 'Save changes';
  els.cancelBtn.hidden = false;
  els.form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  els.description.focus({ preventScroll: true });
};

const handleSubmit = (event) => {
  event.preventDefault();
  const input = readForm();
  const errors = validateTransaction(input);
  showErrors(errors);

  const firstInvalid = FIELD_NAMES.find((name) => errors[name]);
  if (firstInvalid) {
    els[firstInvalid].focus();
    return;
  }

  const { description, amount, type, category, date } = input;
  const data = {
    description: description.trim(),
    amount: Math.round(Number(amount) * 100) / 100,
    type,
    category,
    date,
  };

  if (state.editingId) {
    state.transactions = state.transactions.map((t) => (t.id === state.editingId ? { ...t, ...data } : t));
    announce('Transaction updated.');
    exitEditMode();
  } else {
    state.transactions = [...state.transactions, { id: makeId(), ...data }];
    announce(`${type} of ${formatMoney(data.amount)} added.`);
    resetForm();
  }

  saveTransactions();
  render();
  els.description.focus();
};

const deleteTransaction = (id) => {
  const tx = state.transactions.find((t) => t.id === id);
  if (!tx || !window.confirm(`Delete "${tx.description}"? This cannot be undone.`)) return;
  state.transactions = state.transactions.filter((t) => t.id !== id);
  if (state.editingId === id) exitEditMode();
  saveTransactions();
  render();
  announce('Transaction deleted.');
};

const handleListClick = ({ target }) => {
  const button = target.closest('button[data-action]');
  if (!button) return;
  const { id } = button.closest('.transaction').dataset;
  if (button.dataset.action === 'delete') deleteTransaction(id);
  if (button.dataset.action === 'edit') startEdit(id);
};

/* --- CSV export --- */
const csvCell = (value) => {
  let text = String(value);
  // Stop spreadsheet apps from treating text as a formula (CSV injection).
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

const exportCSV = () => {
  if (!state.transactions.length) return;
  const header = ['Date', 'Description', 'Type', 'Category', 'Amount (INR)'];
  const rows = [...state.transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ date, description, type, category, amount }) => [date, description, type, category, amount.toFixed(2)]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');

  // "\uFEFF" (BOM) helps Excel read the file as UTF-8.
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: `transactions-${todayISO()}.csv` });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  announce('CSV file downloaded.');
};

/* ---------- 6. Currency conversion (fetch + async/await) ---------- */
const fetchRates = async () => {
  const response = await fetch(RATES_URL);
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  const data = await response.json();
  if (data.result !== 'success' || !data.rates) throw new Error('Exchange rates are unavailable.');
  return data.rates;
};

function renderConverted(balance = calculateTotals(state.transactions).balance) {
  const rate = state.rates?.[state.currency];
  els.converted.textContent = rate ? `≈ ${formatMoney(balance * rate, state.currency)} (1 ₹ = ${rate.toFixed(4)} ${state.currency})` : '';
}

const handleCurrencyChange = async () => {
  state.currency = els.currencySelect.value;
  if (!state.currency) {
    els.currencyStatus.textContent = 'Rates come from a free exchange-rate API.';
    renderConverted();
    return;
  }

  try {
    if (!state.rates) {
      els.currencyStatus.textContent = 'Loading exchange rate…';
      state.rates = await fetchRates();
    }
    els.currencyStatus.textContent = 'Rate loaded from open.er-api.com.';
    renderConverted();
  } catch (error) {
    els.currencyStatus.textContent = 'Could not load the exchange rate. Check your connection and try again.';
    els.converted.textContent = '';
    console.error(error);
  }
};

/* ---------- 7. Theme (dark / light) ---------- */
const applyTheme = (theme) => {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === 'dark';
  els.themeToggle.setAttribute('aria-pressed', String(isDark));
  els.themeIcon.textContent = isDark ? '☀️' : '🌙';
  els.themeLabel.textContent = isDark ? 'Light mode' : 'Dark mode';
};

const initTheme = () => {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    /* storage unavailable: fall back to system preference */
  }
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  applyTheme(saved ?? (prefersDark ? 'dark' : 'light'));
};

const toggleTheme = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* ignore */
  }
};

/* ---------- 8. Events & init ---------- */
const bindEvents = () => {
  els.form.addEventListener('submit', handleSubmit);
  els.cancelBtn.addEventListener('click', exitEditMode);
  els.list.addEventListener('click', handleListClick);
  els.exportBtn.addEventListener('click', exportCSV);
  els.themeToggle.addEventListener('click', toggleTheme);
  els.currencySelect.addEventListener('change', handleCurrencyChange);

  // Changing the type swaps the category choices.
  els.type.addEventListener('change', () => {
    populateCategories(els.type.value);
    clearFieldError('category');
  });

  // Clear a field's error as soon as the user starts fixing it.
  FIELD_NAMES.forEach((name) => {
    els[name].addEventListener('input', () => clearFieldError(name));
  });

  els.filterType.addEventListener('change', () => {
    state.filters.type = els.filterType.value;
    renderList();
  });
  els.filterCategory.addEventListener('change', () => {
    state.filters.category = els.filterCategory.value;
    renderList();
  });
};

const init = () => {
  state.transactions = loadTransactions();
  initTheme();
  populateCategories('');
  populateFilterCategories();
  els.date.value = todayISO();
  bindEvents();
  render();
};

init();
