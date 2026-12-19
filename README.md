# Income & Expense Tracker

A responsive, browser-based tracker for recording money coming in and going out. Add transactions, watch your balance update instantly, and review everything in one place. Built with **HTML, CSS and vanilla JavaScript only** (no frameworks) as Milestone Project 1.

**Live demo:** `<add your GitHub Pages link here>`
**Repository:** `<add your GitHub repo link here>`

## Screenshots

| Mobile | Tablet | Desktop |
| --- | --- | --- |
| ![Mobile view](screenshots/mobile.png) | ![Tablet view](screenshots/tablet.png) | ![Desktop view](screenshots/desktop.png) |

| Dark mode | Validation errors |
| --- | --- |
| ![Dark mode](screenshots/dark.png) | ![Validation](screenshots/validation.png) |

> Take these from your deployed site (browser DevTools → device toolbar works well for mobile and tablet) and save them in a `screenshots/` folder.

## Features

**Core**
- Add a transaction with description, amount, type (Income / Expense), category and date
- Summary cards for Total Income, Total Expenses and Balance, updated instantly
- Transaction list with income (green) and expenses (red) clearly distinct, newest first
- Delete a transaction; the summary updates automatically
- Form validation with clear messages: no empty fields, amount must be a positive number
- Friendly empty state when there are no transactions
- Data saved in `localStorage`, so it survives a page refresh

**Extras**
- Edit an existing transaction
- Filter the list by type and by category
- Dark / light mode toggle (remembers your choice and respects your system setting on first visit)
- Spending-by-category chart built with plain CSS bars
- Export all transactions as a CSV file
- Show the balance in a second currency using a free exchange-rate API (`fetch` + `async/await`)

## Tech and rules followed

- HTML5, CSS3, vanilla JavaScript (ES6+), Git/GitHub
- Separate files: `index.html`, `style.css`, `script.js`
- Semantic tags (`header`, `main`, `section`, `form`, `footer`) and a `<label>` for every input
- ES6+ used: `const`/`let`, arrow functions, template literals, destructuring, spread, `map` / `filter` / `reduce`, optional chaining, `async`/`await`

## Responsive design

Mobile-first CSS using CSS Grid and Flexbox, with two breakpoints:

| Breakpoint | Layout |
| --- | --- |
| Mobile (under 640px) | Single column, stacked cards, full-width form |
| Tablet (640px and up) | Three summary cards in a row, list items in a single line |
| Desktop (1024px and up) | Two columns: sticky form on the left, transactions on the right |

All buttons and inputs are at least 44px tall for touch, and there are visible hover and focus states throughout.

## Accessibility

- Skip link, proper heading order, descriptive page title and `lang` attribute
- Every input has a `<label>`; errors are linked with `aria-describedby` and marked `aria-invalid`
- A live region announces actions such as "Transaction deleted"
- Edit and Delete buttons have descriptive `aria-label`s
- Colour is never the only signal: each amount has a +/− sign and screen-reader text
- Respects `prefers-reduced-motion`

## Project structure

```
income-expense-tracker/
├── index.html     # page structure
├── style.css      # layout, theme tokens, responsive rules
├── script.js      # state, validation, rendering, storage, API
├── README.md
└── .gitignore
```

## How it works (short tour of `script.js`)

1. **State**: one `state` object holds the transactions, filters, the item being edited and cached exchange rates.
2. **Helpers**: formatting, `localStorage` read/write, and `calculateTotals`, which works in paise to avoid floating-point errors like `0.1 + 0.2`.
3. **Validation**: `validateTransaction` returns an object of error messages; the form shows them and focuses the first invalid field.
4. **Rendering**: `render()` redraws the summary, list and chart from `state`. User text is escaped before it goes into HTML.
5. **Actions**: add, edit, delete and CSV export, each in its own small function. Clicks on the list use event delegation.
6. **Currency**: `fetchRates` uses `fetch` with `async/await` and `try/catch`; the rate is cached after the first load.

## Run locally

No build step needed. Open `index.html` in a browser, or use a simple local server:

```bash
python -m http.server 8000
# then visit http://localhost:8000
```

## Deploy (GitHub Pages)

1. Push the project to a GitHub repository.
2. Go to **Settings → Pages**.
3. Under *Build and deployment*, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
4. After a minute your site is live at `https://<username>.github.io/<repo-name>/`.

## Use of AI

Per the project rules, here is where AI helped:

- `<Edit this section honestly before submitting.>`
- Example: *Claude (Anthropic) was used to generate a first draft of the HTML/CSS/JS structure and to suggest the CSV-injection guard and the paise-based totals calculation. I reviewed, tested and modified the code, and I can explain every part of it.*

## Possible improvements

- Date-range filter and search box
- Undo after deleting
- Monthly view and a line chart of balance over time
- Import transactions from CSV

## Author

Naincy Maurya
