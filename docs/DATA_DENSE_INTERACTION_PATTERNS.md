# Data-Dense Interaction Patterns and UI State Components (OCE-107 / D34)

## 1. Overview & Architectural Goals

**OCE-107** completes Milestone 6.2 (**OCE-98: Shared Design System and Application Layout**) by delivering high-density tabular data patterns, filtering mechanics, date controls, and resilient UI feedback states for Amar School.

These patterns are engineered for real-world Bangladeshi institutional administration (schools and solo coaching centers), characterized by:
- Dense student registries, marksheets, and attendance rosters.
- Users operating on diverse desktop and mobile devices.
- High demands on keyboard accessibility, high contrast, and responsive layout without horizontal overflow.
- Strict isolation of client-side fixture interactions from production API behaviors (real API integration is gated for Milestone 7).

---

## 2. Component Hierarchy & File Structure

```
frontend/src/
├── types/
│   └── data-grid.ts                   # Strongly typed ColumnDef<T>, SortDirection, TableDensity, StudentRecord
├── fixtures/
│   └── sample-students.ts             # Realistic 12+ student records covering schools & coaching centers
├── components/
│   ├── feedback/
│   │   ├── confirmation-dialog.tsx    # Accessible confirmation modal for destructive/critical actions
│   │   ├── retry-panel.tsx            # Card error state with localized reason and retry action
│   │   ├── inline-error.tsx           # Compact inline error banner with retry/dismiss controls
│   │   ├── success-feedback.tsx       # Status card with checkmark icon, details, and action buttons
│   │   ├── empty-state.tsx            # Zero-data feedback with optional reset/create action
│   │   ├── loading-state.tsx          # General loading indicator
│   │   └── index.ts                   # Clean feedback barrel export
│   └── patterns/
│       ├── data-table/
│       │   ├── data-table.tsx         # Generic DataTable<T> with sorting, selection, density, pagination
│       │   ├── data-table-toolbar.tsx # Search input, filter controls, density switcher, and bulk actions
│       │   ├── data-table-pagination.tsx # Bengali/English numeral count and pagination buttons
│       │   ├── filter-chip.tsx        # Active filter chips and dismissible FilterBar
│       │   ├── table-skeleton.tsx     # Configurable loading skeleton with aria-busy="true"
│       │   └── index.ts               # Data table barrel export
│       ├── date/
│       │   ├── date-picker.tsx        # Accessible date picker with presets ("আজ", "গতকাল")
│       │   ├── date-range-picker.tsx  # Dual date range picker with validation and range presets
│       │   └── index.ts               # Date controls barrel export
│       ├── data-dense-showcase.tsx    # Interactive verification harness
│       └── index.ts                   # Clean patterns barrel export
```

---

## 3. Key Interaction Patterns

### 3.1 Searchable, Filterable, Sortable `DataTable<T>`
- **Sortable Columns:** Columns declare `sortable: true`. Headers render interactive sort indicators (`ChevronUp`, `ChevronDown`, `ChevronsUpDown`) and semantic `aria-sort` values (`ascending`, `descending`, `none`). Supports keyboard navigation via `Enter` or `Space`.
- **Dual-Density Display (`normal` vs `compact`):** Toggled via `TableDensity` switcher. `normal` mode provides relaxed `py-3 px-4` padding; `compact` mode provides dense `py-1.5 px-3` padding optimal for large rosters.
- **Selection & Bulk Actions:** Master checkbox in the header tracks `indeterminate` state when a subset of rows is selected. Selecting rows displays an active bulk actions toolbar with selected count (formatted in Bengali numerals when in `bn` locale) and customizable action buttons.
- **Zero-Overflow Responsive Table:** The table is wrapped in `TableContainer` providing clean horizontal scrolling with subtle elevation borders on mobile viewports down to 320px.

### 3.2 Filter Chips & Filter Bar (`FilterBar`, `FilterChip`)
- Displays currently active filters as visual pills with label, formatted display value, and a dismiss button (`X`).
- Provides a "ফিল্টার রিসেট" / "Clear all" button to reset all filters in a single click.

### 3.3 Date & Date-Range Controls (`DatePicker`, `DateRangePicker`)
- Accessible HTML5 date inputs styled with high-contrast borders and focus rings (`focus-visible:ring-emerald-500`).
- Provides quick presets for non-technical users: "আজ" (Today) and "গতকাল" (Yesterday) for single date inputs; "গত ৭ দিন" (Last 7 Days) and "গত ৩০ দিন" (Last 30 Days) for ranges.
- Enforces range invariants: `endDate >= startDate`.

### 3.4 UI State Feedback Architecture
- **TableSkeleton:** Tabular placeholder animation maintaining exact column alignments and header checkbox skeletons with `aria-busy="true"`.
- **EmptyState:** Clear informational graphic and localized message when 0 records match the query, accompanied by a "Reset Filters" action.
- **RetryPanel:** High-visibility error card with `role="alert"`, error code badges, and a prominent retry button with animated spinner.
- **ConfirmationDialog:** Accessible alert dialog (`role="dialog"`, `aria-modal="true"`) for destructive operations, featuring focus trapping, Escape dismiss, and loading state on confirmation.
- **SuccessFeedback:** Reusable card showing completed operation status with checkmark icon and next action buttons.
- **InlineError:** Compact inline alert banner for transient errors.

---

## 4. Accessibility Compliance (WCAG 2.2 AA)

1. **Axe-Core Automated Verification:** 0 violations across all data-dense patterns and the interactive showcase (`DataDenseShowcase`).
2. **Form Accessibility:** All `<select>`, `<input type="date">`, `<input type="text">`, and `<input type="checkbox">` elements have explicit accessible names via `<label>` or `aria-label`.
3. **Keyboard Interactivity:** Sort headers are reachable via `Tab` and activatable via `Enter` / `Space`. Confirmation modals trap focus and dismiss on `Escape`.
4. **Touch Target Dimensions:** All buttons, inputs, and pagination links maintain $\ge 44\text{px} \times 44\text{px}$ touch targets (`.touch-target`).
5. **Bengali Numeral Localization:** All roll numbers, counts, pagination indices, and summaries utilize `toBengaliNumeral` in Bangla mode.
