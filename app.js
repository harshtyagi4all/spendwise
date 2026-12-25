'use strict';
// 1. Data and constants
const STORAGE_KEY = 'spendwise-transactions-v2';
const OPENING_KEY = 'spendwise-opening-balance-v1';
let openingBalance = 0;
const categories = {
  expense: ['Food', 'Travel', 'Shopping', 'Bills', 'Health', 'Education', 'Other'],
  income: ['Salary', 'Freelance', 'Gift', 'Other']
};
const colors = ['#7160db', '#39b5a4', '#f4b85d', '#e98191', '#8ca7e8', '#a191d5', '#bec5d4'];
const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);
const localDate = date => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
const currentMonth = localDate(new Date()).slice(0, 7);
// Record the actual save time independently of the user-selected transaction date.
function recordedTimestamp(transaction) {
  const timestamp = transaction.createdAt ? Date.parse(transaction.createdAt) : NaN;
  return Number.isFinite(timestamp) ? timestamp : null;
}
function transactionTime(transaction) {
  const timestamp = recordedTimestamp(transaction);
  return timestamp === null ? '—' : new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
  });
}
const monthName = month => new Date(month + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const makeId = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
let editingId = null;
let cashChart = null;
let categoryChart = null;
let toastTimer;

// Load saved records. The new version starts empty and does not insert demo entries.
function loadTransactions() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
    // Migrate existing custom transactions but discard the old fictional demo records.
    const previous = JSON.parse(localStorage.getItem('spendwise-transactions-v1') || '[]');
    const demo = [
      ['Monthly salary', 45000, 'income', 'Salary', 1],
      ['Freelance project', 8500, 'income', 'Freelance', 5],
      ['Apartment rent', 12000, 'expense', 'Bills', 2],
      ['Weekly groceries', 2450, 'expense', 'Food', 7],
      ['Metro recharge', 800, 'expense', 'Travel', 9],
      ['Internet bill', 999, 'expense', 'Bills', 12],
      ['Online shopping', 1850, 'expense', 'Shopping', 15],
      ['Coffee & lunch', 620, 'expense', 'Food', 18]
    ];
    const personal = Array.isArray(previous) ? previous.filter(t => !demo.some(
      ([description, amount, type, category, day]) => t.description === description &&
        t.amount === amount && t.type === type && t.category === category &&
        Number(t.date?.slice(-2)) <= day
    )) : [];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(personal));
    return personal;
  } catch (error) {
    console.warn('LocalStorage unavailable or invalid:', error);
    return [];
  }
}
let transactions = loadTransactions();
try {
  const storedOpening = Number(localStorage.getItem(OPENING_KEY) || 0);
  openingBalance = Number.isFinite(storedOpening) ? storedOpening : 0;
} catch (error) {
  console.warn('Opening balance storage unavailable:', error);
}
function saveOpeningBalance() {
  try {
    localStorage.setItem(OPENING_KEY, String(openingBalance));
    return true;
  } catch (error) {
    showToast('Balance is in memory only: browser storage is unavailable.');
    return false;
  }
}
function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    return true;
  } catch (error) {
    showToast('Changes are in memory only: browser storage is unavailable.');
    return false;
  }
}

// 3. Filters and calculations
function setOptions(select, options, selected) {
  select.replaceChildren();
  options.forEach(([value, label]) => select.add(new Option(label, value)));
  select.value = options.some(([value]) => value === selected) ? selected : options[0][0];
}
function updateMonthOptions(selected = $('monthFilter').value || currentMonth) {
  const months = [...new Set([currentMonth, ...transactions.map(t => t.date.slice(0, 7))])].sort().reverse();
  setOptions($('monthFilter'), [['all', 'All months'], ...months.map(m => [m, monthName(m)])], selected);
}
function getFilteredTransactions() {
  const month = $('monthFilter').value;
  const category = $('categoryFilter').value;
  const type = $('typeFilter').value;
  return transactions.filter(t => (month === 'all' || t.date.startsWith(month)) &&
    (category === 'all' || category === t.category) && (type === 'all' || type === t.type))
    .sort((a, b) => b.date.localeCompare(a.date) || (recordedTimestamp(b) ?? -Infinity) - (recordedTimestamp(a) ?? -Infinity));
}
function calculateTotals(items) {
  // Sum in paise to avoid floating-point rounding errors.
  const total = type => items.filter(t => t.type === type).reduce((sum, t) => sum + Math.round(t.amount * 100), 0);
  const income = total('income');
  const expense = total('expense');
  return { income: income / 100, expense: expense / 100, balance: (income - expense) / 100 };
}
function getCategoryTotals(items) {
  const totals = {};
  items.filter(t => t.type === 'expense').forEach(t => {
    totals[t.category] = (totals[t.category] || 0) + Math.round(t.amount * 100);
  });
  return Object.entries(totals).map(([name, paise]) => [name, paise / 100]).sort((a, b) => b[1] - a[1]);
}

// 4. Render the dashboard and table using the DOM.
function renderDashboard() {
  const filtered = getFilteredTransactions();
  const totals = calculateTotals(filtered);
  const allTimeBalance = calculateTotals(transactions).balance;
  $('balance').textContent = money((Math.round(openingBalance * 100) + Math.round(allTimeBalance * 100)) / 100);
  $('openingValue').textContent = money(openingBalance);
  $('income').textContent = money(totals.income);
  $('expense').textContent = money(totals.expense);
  $('donutTotal').textContent = money(totals.expense);
  renderTable(filtered);
  renderCharts(totals, getCategoryTotals(filtered));
}
function cell(row, text, className = '') {
  const td = row.insertCell();
  td.setAttribute('role', 'cell');
  td.className = className;
  td.textContent = text;
  return td;
}
function renderTable(items) {
  const tbody = $('transactionRows');
  tbody.replaceChildren();
  items.forEach(t => {
    const row = tbody.insertRow();
    row.setAttribute('role', 'row');
    const nameCell = cell(row, '');
    const name = document.createElement('div');
    name.className = 'transaction-name';
    const icon = document.createElement('span');
    icon.className = 'transaction-icon';
    icon.textContent = t.description.charAt(0).toUpperCase();
    name.append(icon, document.createTextNode(t.description));
    nameCell.append(name);
    cell(row, t.category);
    const dateCell = cell(row, new Date(t.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), 'transaction-date');
    const timeLabel = document.createElement(recordedTimestamp(t) === null ? 'span' : 'time');
    timeLabel.className = 'transaction-time';
    timeLabel.textContent = transactionTime(t);
    if (recordedTimestamp(t) !== null) {
      timeLabel.dateTime = t.createdAt;
      timeLabel.title = 'Recorded: ' + new Date(t.createdAt).toLocaleString('en-IN');
    } else {
      timeLabel.title = 'Time was not recorded for this older transaction';
      timeLabel.setAttribute('aria-label', 'Time not recorded');
    }
    dateCell.append(timeLabel);
    const typeCell = cell(row, '');
    const pill = document.createElement('span');
    pill.className = 'type-pill ' + (t.type === 'income' && t.amount < 0 ? 'expense' : t.type);
    pill.textContent = t.type === 'income' ? (t.amount < 0 ? 'Income removed' : 'Income') : 'Expense';
    typeCell.append(pill);
    const isCredit = t.type === 'income' && t.amount >= 0;
    cell(row, (isCredit ? '+' : '−') + money(Math.abs(t.amount)), 'amount-col ' + (isCredit ? 'positive' : 'negative'));
    const actions = cell(row, '');
    ['Edit', 'Delete'].forEach(action => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'row-action ' + action.toLowerCase();
      button.textContent = action;
      button.dataset.action = action.toLowerCase();
      button.dataset.id = t.id;
      button.setAttribute('aria-label', action + ' ' + t.description);
      actions.append(button);
    });
  });
  $('transactionCount').textContent = items.length;
  $('emptyState').hidden = items.length !== 0;
  $('emptyState').textContent = transactions.length ? 'No transactions match your selection.' : 'No transactions yet. Add your income or expenses to get started.';
  $('tableFooter').textContent = 'Showing ' + items.length + ' of ' + transactions.length + ' transactions';
}

// 5. Chart.js visualizations
function renderCharts(totals, breakdown) {
  const labels = breakdown.map(([label]) => label);
  const values = breakdown.map(([, value]) => value);
  const palette = colors.slice(0, values.length);
  $('categoryLegend').replaceChildren();
  if (!breakdown.length) $('categoryLegend').textContent = 'No expenses yet.';
  breakdown.forEach(([label, value], index) => {
    const row = document.createElement('div');
    row.className = 'legend-row';
    const dot = document.createElement('span');
    dot.className = 'legend-dot';
    dot.style.background = palette[index];
    const title = document.createElement('span');
    title.className = 'legend-name';
    title.textContent = label;
    const amount = document.createElement('strong');
    amount.textContent = money(value);
    row.append(dot, title, amount);
    $('categoryLegend').append(row);
  });
  if (typeof Chart === 'undefined') {
    renderFallback(totals, values, palette);
    return;
  }
  if (cashChart) cashChart.destroy();
  if (categoryChart) categoryChart.destroy();
  cashChart = new Chart($('cashChart'), {
    type: 'bar',
    data: { labels: ['Income', 'Expenses'], datasets: [{ data: [totals.income, totals.expense], backgroundColor: ['#7160db', '#e894a1'], borderRadius: 7, maxBarThickness: 78 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: context => money(context.raw) } } },
      scales: { y: { beginAtZero: true, border: { display: false }, grid: { color: '#eff0f5' }, ticks: { color: '#84899a', maxTicksLimit: 5, callback: value => '₹' + Number(value).toLocaleString('en-IN') } }, x: { grid: { display: false }, border: { display: false }, ticks: { color: '#757b8e' } } }
    }
  });
  categoryChart = new Chart($('categoryChart'), {
    type: 'doughnut',
    data: { labels: labels.length ? labels : ['No expenses'], datasets: [{ data: values.length ? values : [1], backgroundColor: values.length ? palette : ['#e9eaf0'], borderWidth: 3, borderColor: '#fff', hoverOffset: 3 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '72%', plugins: { legend: { display: false }, tooltip: { enabled: values.length > 0, callbacks: { label: context => context.label + ': ' + money(context.raw) } } } }
  });
}
// Graceful fallback if Chart.js is accidentally removed from the project.
function renderFallback(totals, values, palette) {
  $('cashChart').hidden = $('categoryChart').hidden = true;
  $('cashFallback').hidden = $('donutFallback').hidden = false;
  $('cashFallback').replaceChildren();
  const max = Math.max(totals.income, totals.expense, 1);
  ['income', 'expense'].forEach((type, i) => {
    const column = document.createElement('div');
    column.className = 'fallback-column';
    const bar = document.createElement('div');
    bar.className = 'fallback-bar';
    bar.style.height = (Math.max(0, totals[type]) / max * 75) + '%';
    bar.style.background = ['#7160db', '#e894a1'][i];
    column.append(document.createTextNode(money(totals[type])), bar, document.createTextNode(type));
    $('cashFallback').append(column);
  });
  let start = 0;
  const stops = values.map((value, i) => {
    const end = start + value / totals.expense * 100;
    const stop = palette[i] + ' ' + start + '% ' + end + '%';
    start = end;
    return stop;
  });
  $('donutFallback').style.background = stops.length ? 'conic-gradient(' + stops.join(',') + ')' : '#e9eaf0';
}

// 6. CRUD: create, read, update and delete transactions
function updateFormCategories(selected) {
  setOptions($('category'), categories[$('type').value].map(c => [c, c]), selected);
}
function updateIncomeAction() {
  const removing = $('incomeAction').value === 'remove';
  $('incomeActionHelp').textContent = removing ? 'Record an income correction that reduces total income and current balance, without adding an expense.' : 'Add an income record to increase your income and balance.';
  $('saveBtn').textContent = editingId ? 'Save changes' : removing ? 'Remove income' : 'Add income';
  $('amount').setCustomValidity('');
}
function openForm(transaction = null, defaultType = 'expense') {
  editingId = transaction ? transaction.id : null;
  $('transactionForm').reset();
  $('description').setCustomValidity('');
  $('dialogTitle').textContent = transaction ? 'Edit transaction' : defaultType === 'income' ? 'Edit income' : 'Add transaction';
  $('saveBtn').textContent = transaction ? 'Save changes' : defaultType === 'income' ? 'Add income' : 'Save transaction';
  $('description').value = transaction?.description || '';
  $('amount').value = transaction ? Math.abs(transaction.amount) : '';
  $('amount').setCustomValidity('');
  $('date').value = transaction?.date || localDate(new Date());
  $('type').value = transaction?.type || defaultType;
  const manageIncome = defaultType === 'income' || transaction?.type === 'income';
  $('type').disabled = manageIncome;
  $('incomeActionGroup').hidden = !manageIncome;
  $('incomeAction').value = transaction?.amount < 0 ? 'remove' : 'add';
  if (manageIncome) updateIncomeAction();
  updateFormCategories(transaction?.category);
  $('transactionDialog').showModal();
  $('description').focus();
}
function handleSubmit(event) {
  event.preventDefault();
  const description = $('description').value.trim();
  if (!description) {
    $('description').setCustomValidity('Please enter a description.');
    $('description').reportValidity();
    return;
  }
  const removing = $('type').value === 'income' && !$('incomeActionGroup').hidden && $('incomeAction').value === 'remove';
  const amount = Math.round(Number($('amount').value) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return;
  if (removing) {
    const availableIncome = calculateTotals(transactions.filter(t => t.id !== editingId)).income;
    if (Math.round(amount * 100) > Math.round(availableIncome * 100)) {
      $('amount').setCustomValidity('You cannot remove more than your recorded income.');
      $('amount').reportValidity();
      return;
    }
  }
  const existing = editingId ? transactions.find(t => t.id === editingId) : null;
  const entry = {
    id: editingId || makeId(),
    createdAt: existing ? existing.createdAt || null : new Date().toISOString(),
    description,
    amount: removing ? -amount : amount,
    date: $('date').value,
    type: $('type').value,
    category: $('category').value
  };
  if (editingId) transactions = transactions.map(t => t.id === editingId ? entry : t);
  else transactions.push(entry);
  const saved = saveTransactions();
  updateMonthOptions(entry.date.slice(0, 7));
  $('categoryFilter').value = $('typeFilter').value = 'all';
  renderDashboard();
  $('transactionDialog').close();
  if (saved) showToast(editingId ? 'Transaction updated.' : removing ? 'Income removed successfully.' : 'Transaction added.');
  editingId = null;
}
function deleteTransaction(id) {
  const transaction = transactions.find(t => t.id === id);
  if (!transaction || !confirm('Delete "' + transaction.description + '"?')) return;
  transactions = transactions.filter(t => t.id !== id);
  const saved = saveTransactions();
  updateMonthOptions();
  renderDashboard();
  if (saved) showToast('Transaction deleted.');
}

// 7. CSV export of the currently filtered transactions.
function csvCell(value) {
  let text = String(value);
  // Prevent spreadsheet formula injection in user-entered descriptions.
  if (typeof value !== 'number' && (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
function exportCsv() {
  const rows = [['Description', 'Amount (INR)', 'Type', 'Category', 'Date', 'Recorded time (local)', 'Recorded at (ISO)'],
    ...getFilteredTransactions().map(t => [t.description, t.amount, t.amount < 0 && t.type === 'income' ? 'income adjustment' : t.type, t.category, t.date, recordedTimestamp(t) === null ? '' : transactionTime(t), recordedTimestamp(t) === null ? '' : t.createdAt])];
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'spendwise-transactions.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('CSV report downloaded.');
}
function showToast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => $('toast').hidden = true, 3000);
}

// 8. Event listeners and initial render
$('todayLabel').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
setOptions($('categoryFilter'), [['all', 'All categories'], ...[...new Set([...categories.expense, ...categories.income])].map(c => [c, c])], 'all');
updateMonthOptions(currentMonth);
['monthFilter', 'categoryFilter', 'typeFilter'].forEach(id => $(id).addEventListener('change', renderDashboard));
$('resetFilters').addEventListener('click', () => {
  $('monthFilter').value = currentMonth;
  $('categoryFilter').value = $('typeFilter').value = 'all';
  renderDashboard();
});
$('addBtn').addEventListener('click', () => openForm());
$('addIncome').addEventListener('click', () => openForm(null, 'income'));
$('type').addEventListener('change', () => updateFormCategories());
$('incomeAction').addEventListener('change', updateIncomeAction);
$('amount').addEventListener('input', () => $('amount').setCustomValidity(''));
$('description').addEventListener('input', () => $('description').setCustomValidity(''));
$('transactionForm').addEventListener('submit', handleSubmit);
$('closeDialog').addEventListener('click', () => $('transactionDialog').close());
$('cancelBtn').addEventListener('click', () => $('transactionDialog').close());
$('transactionRows').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  if (button.dataset.action === 'delete') deleteTransaction(button.dataset.id);
  else openForm(transactions.find(t => t.id === button.dataset.id));
});
$('exportBtn').addEventListener('click', exportCsv);
$('sidebarExport').addEventListener('click', exportCsv);
function clearAllData() {
  if (!confirm('Delete all transactions and reset added balance to zero? This cannot be undone.')) return;
  transactions = [];
  openingBalance = 0;
  const saved = saveTransactions() && saveOpeningBalance();
  updateMonthOptions(currentMonth);
  $('categoryFilter').value = $('typeFilter').value = 'all';
  renderDashboard();
  if (saved) showToast('All data cleared.');
}
$('resetDemo').addEventListener('click', clearAllData);
$('mobileReset').addEventListener('click', clearAllData);
$('editOpening').addEventListener('click', () => {
  $('openingAmount').value = '';
  $('balanceAction').value = 'add';
  $('saveBalanceBtn').textContent = 'Add balance';
  $('openingDialog').showModal();
  $('openingAmount').focus();
});
$('closeOpening').addEventListener('click', () => $('openingDialog').close());
$('cancelOpening').addEventListener('click', () => $('openingDialog').close());
$('balanceAction').addEventListener('change', () => {
  $('saveBalanceBtn').textContent = $('balanceAction').value === 'remove' ? 'Remove balance' : 'Add balance';
});
$('openingForm').addEventListener('submit', event => {
  event.preventDefault();
  const amount = Number($('openingAmount').value);
  if (!Number.isFinite(amount) || amount <= 0) return;
  const removing = $('balanceAction').value === 'remove';
  openingBalance = (Math.round(openingBalance * 100) + (removing ? -1 : 1) * Math.round(amount * 100)) / 100;
  const saved = saveOpeningBalance();
  $('openingDialog').close();
  renderDashboard();
  if (saved) showToast(removing ? 'Balance removed successfully.' : 'Balance added successfully.');
});
document.querySelectorAll('nav a').forEach(link => link.addEventListener('click', () => {
  document.querySelectorAll('nav a').forEach(item => item.classList.remove('active'));
  link.classList.add('active');
}));
renderDashboard();
