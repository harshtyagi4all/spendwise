# spendwise
A responsive, beginner-friendly frontend web application for recording daily income and expenses, understanding spending patterns, and exporting transaction reports.

## Features

- Add, view, edit, and delete income or expense transactions.
- Dashboard displaying total income, total expenses and net balance in INR.
- Month, category and transaction-type filters. Income, expense summaries and charts reflect the selected filters; current balance is all-time.
- Chart.js bar chart (income vs expenses) and doughnut chart (expense categories).
- LocalStorage persistence using JSON.
- Filtered CSV export compatible with spreadsheets.
- Responsive layout and validated transaction form.
- Starts with zero balance and no sample transactions. Edit balance and income directly with add/remove options. Clear all data resets transactions and manually added funds.

## Technology

HTML5, CSS3, Bootstrap 5.3.3, vanilla JavaScript (ES6+), Chart.js 4.4.7, and browser LocalStorage. Both libraries are included in the vendor folder for offline use.

## How to run

1. Extract the ZIP into a folder.
2. Open that folder in VS Code.
3. Open index.html in a modern browser. For consistent LocalStorage behavior, use VS Code Live Server (right-click index.html → Open with Live Server).
4. Alternatively, run `python -m http.server 8000` inside the folder and open http://localhost:8000.
5. No Node.js, database, API key, backend, or npm installation is required.

## Project structure

```
SpendWise/
├── index.html          # Page structure and dialog
├── style.css           # Custom styling and responsive layout
├── app.js              # Data, CRUD, filters, charts, export
├── vendor/
│   ├── bootstrap.min.css
│   └── chart.umd.min.js
├── README.md           # This guide
└── INTERVIEW.md        # Interview questions and revision guide
```

## How it works

Each transaction is an object:

```js
{
  id: "unique-id",
  description: "Groceries",
  amount: 500,
  type: "expense",
  category: "Food",
  date: "2026-12-25"
}
```

1. When the page loads, loadTransactions() reads the JSON string from LocalStorage and parses it into an array. On first visit, it starts with an empty array.
2. When the form is submitted, handleSubmit() creates a new object or updates an existing transaction using its unique ID.
3. saveTransactions() converts the updated array into JSON and persists it using localStorage.setItem().
4. getFilteredTransactions() uses Array.filter() to restrict records by month, category and type.
5. calculateTotals() sums amounts in integer paise and converts to rupees. Current balance = manually added funds + all-time income − all-time expenses. Filtered income, expenses and charts reflect the selected records.
6. renderDashboard() updates the cards, transaction table and Chart.js visualizations.
7. exportCsv() converts currently displayed records into CSV and downloads it using a Blob and temporary object URL.

## Edit balance and edit income

Click “Edit balance” and select Add balance or Remove balance. Enter a positive amount to adjust current balance, without changing income or expenses. Click “Edit income” and select Add income or Remove income. A removal is a negative income correction, not an expense; it appears in the transaction history and reduces both income and current balance. Removals cannot exceed all-time recorded net income. Corrections appear in the selected date/category totals and can make that period’s net income negative. Both persist in LocalStorage.

## Manual test checklist

- Add balance of ₹1,000, then ₹500: current balance becomes ₹1,500 and income/expense remain zero. Add income of ₹2,000: current balance becomes ₹3,500 and total income becomes ₹2,000. Remove balance ₹500 and remove income ₹300: current balance becomes ₹2,700 and total income becomes ₹1,700.
- Add a ₹100 expense: expense goes up ₹100 and net balance goes down ₹100.
- Edit it to ₹200: totals update by another ₹100.
- Reload: the record remains.
- Select the item's category: only related records are shown.
- Select Income: expenses show zero.
- Add a transaction dated in a different month: the period selector includes that month.
- Delete the test entry: it disappears and totals update.
- Export CSV: the displayed transactions are downloaded as a spreadsheet-compatible file.
- Resize to a mobile viewport: navigation and cards reflow; transactions change to a mobile-friendly list with edit and delete buttons.

## Publish on GitHub Pages

1. Create your own GitHub repository named spendwise.
2. Upload the extracted files (index.html must be at the repository root, beside app.js and style.css).
3. In repository settings, open Pages and select Deploy from a branch → main → / (root), then Save.
4. Open the URL GitHub supplies and test it. Add the public URL and repository URL to your resume.

## Limitations and future work

LocalStorage is browser- and origin-specific. It is not encrypted, cloud-synced, or a multi-user database. Clearing browser/site data loses records. CSV is an export, not an import/restore feature. Avoid storing sensitive bank or card details. Different browsers and URL origins have separate data. The project does not implement authentication or a REST API. Future improvements could add a backend, database, authentication, recurring transactions, budgets, or CSV import.

## Third-party libraries

Bootstrap and Chart.js are MIT-licensed open-source libraries. Their bundled distribution files include their copyright notices; accompanying license text is supplied in vendor.
