# Responsive Application Shell and Navigation Primitives (OCE-106 / D33)

## 1. Overview & Architectural Goals

The **Amar School Application Shell** (`AppShell`) provides the canonical layout, navigation hierarchy, and responsive scaffolding for all dashboard screens, academic workflows, and institutional portals across both **Schools** and **Solo Coaching Centers**.

The architecture adheres strictly to:
- **Milestone 6 UI Baseline (D30):** Canonical Next.js 15 App Router architecture in `frontend/`, client-side fixtures mirroring D07 OpenAPI contracts, and zero premature direct backend calls.
- **Design Tokens & Visual Identity (D31):** Semantic color palettes, emerald primary for schools, teal accent for coaching centers, role-specific badge themes, 44px touch target floors, and Bengali-first typography.
- **Accessible Core Component Library (D32):** Consumes native accessible primitives (`Button`, `Badge`, `DropdownMenu`, `Card`, `Breadcrumb`, `Toast`) with zero third-party UI library bloat.
- **Accessibility & Device Invariants (WCAG 2.2 AA):** Zero horizontal overflow down to 320px viewport width, minimum 44px touch targets, full keyboard accessibility with skip-to-content, roving focus/focus traps in overlays, and automated axe-core validation.

---

## 2. Component Hierarchy & File Structure

```
frontend/src/
├── config/
│   └── navigation.ts                 # Centralized type-safe navigation definitions & role filters
├── components/
│   └── layout/
│       ├── app-shell.tsx             # Root responsive application shell container
│       ├── app-header.tsx            # Global header with branding, role badge, lang toggle, profile
│       ├── app-sidebar.tsx           # Collapsible desktop/tablet sidebar (expanded 256px / collapsed 80px)
│       ├── mobile-nav.tsx            # Accessible slide-over drawer with backdrop and focus trap
│       ├── mobile-bottom-bar.tsx     # Fixed bottom quick-navigation bar with 44px+ touch targets
│       ├── page-header.tsx           # Standardized page title, breadcrumbs, and action slot
│       ├── nav-icon.tsx              # Dynamic Lucide icon renderer for navigation items
│       ├── shell-showcase.tsx        # Interactive multi-role and multi-device preview harness
│       └── index.ts                  # Clean barrel export
```

---

## 3. Responsive Breakpoints & Multi-Device Strategy

Amar School is designed specifically for Bangladeshi users operating on varied devices, from entry-level Android smartphones on 3G/4G networks to high-resolution desktop monitors in administrative offices.

| Breakpoint | Target Devices | Navigation Architecture | Shell Invariants |
| :--- | :--- | :--- | :--- |
| **Mobile** (`< 768px`) | Smartphones (320px - 767px) | Hidden sidebar; mobile header with hamburger menu; fixed bottom bar (`MobileBottomBar`) with 4 quick links + drawer trigger; off-canvas slide-over drawer (`MobileNav`). | Bottom padding `pb-24` on `#main-content` prevents bottom bar overlap. Touch targets $\ge 44\text{px} \times 44\text{px}$ (drawer links are 48px). Zero horizontal scroll. |
| **Tablet** (`768px - 1023px`) | iPads, Android tablets (Portrait & Landscape) | Collapsible sidebar (collapses to 80px icon rail) or full-width drawer; persistent header with user profile and language switcher. | Dynamic main content margin adjusts to sidebar collapsed/expanded state. Bottom bar hidden on `lg+`. |
| **Desktop** (`>= 1024px`) | Laptops, Desktops (1024px+) | Persistent 256px (`w-64`) sidebar with categorized sections; collapsible to 80px (`w-20`) with hover tooltips; header with institution context, role badge, and profile menu. | Fixed sidebar with independent scroll; main content area with `#main-content` skip link anchor. |

---

## 4. Role-Scoped Navigation Matrix

Navigation items are resolved dynamically using `getNavItemsForRole(role, institutionType)` in `frontend/src/config/navigation.ts`. Browser navigation items are strictly filtered by tenant type and role permissions:

| Navigation Item | School Head Teacher | Coaching Director | Assistant Head Teacher | Teacher | Authorized Staff | Student |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dashboard** (`/dashboard`) | Yes | Yes | Yes | Yes | Yes | Yes |
| **Academic Years** (`/academic-years`) | Yes (School) | No | Yes (School) | No | No | No |
| **Classes** (`/classes`) | Yes (School) | No | Yes (School) | View | No | No |
| **Coaching Batches** (`/batches`) | No | Yes (Coaching) | No | View | No | No |
| **Students** (`/students`) | Full | Full | Full | View | Manage/Admissions | No |
| **Teachers** (`/teachers`) | Full | Full | Full | Directory | Directory | Directory |
| **Attendance** (`/attendance`) | Full | Full | Full | Class Entry | No | Own Only |
| **Exams & Results** (`/exams`) | Full | Full | Full | Mark Entry | No | Own Only |
| **Leave Management** (`/leave`) | Approvals | Decisions | Approvals | Submissions | Submissions | Requests |
| **Documents** (`/documents`) | Full | Full | Full | Notes/Syllabus | Restricted | Notes Only |
| **Reports** (`/reports`) | Full | Full | Full | Class Reports | No | No |
| **Settings** (`/settings`) | Full | Full | No | No | No | No |

### Security Invariant
Client-side navigation filtering serves as an ergonomic UX layer. The Django backend remains the sole authoritative gatekeeper enforcing strict multi-tenant scoping and role permissions via REST endpoints and database queries.

---

## 5. Accessibility Features (WCAG 2.2 AA)

1. **Skip to Main Content:**
   - Hidden off-screen link at the top of the DOM:
     ```tsx
     <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 ...">
     ```
   - On Tab key focus, visibly jumps keyboard users directly to `#main-content`, bypassing the sidebar and header.
2. **Accessible Overlays (`MobileNav`):**
   - Renders with `role="dialog"`, `aria-modal="true"`, and `aria-label="Mobile Navigation Menu"`.
   - Focus is automatically trapped within the drawer while open.
   - Dismissible via Escape key press, clicking the backdrop, or clicking any navigation link.
   - Body scroll is locked while the drawer is active.
3. **Semantic ARIA States:**
   - Active routes receive `aria-current="page"`.
   - Toggle buttons indicate state via `aria-expanded` and reference the controlled panel via `aria-controls`.
   - Icon-only interactive elements supply explicit localized `aria-label` attributes.
4. **Touch Targets:**
   - Header action buttons: $44\text{px} \times 44\text{px}$.
   - Mobile bottom navigation items: $44\text{px} \times 48\text{px}$.
   - Drawer links: $48\text{px}$ minimum height.
5. **No Color Alone:**
   - Role badges, active links, and status pills combine distinct background colors, border contrast, localized textual labels, and Lucide icons.

---

## 6. Bilingual Support (Bangla-First)

Every layout element provides complete English and Bengali dictionary mappings in `frontend/src/lib/i18n/dictionaries.ts`:
- Route labels: "ড্যাশবোর্ড", "শিক্ষাবর্ষ", "শ্রেণি", "ব্যাচসমূহ", "শিক্ষার্থী", "শিক্ষক", "উপস্থিতি", "পরীক্ষা ও ফলাফল", "ছুটি ব্যবস্থাপনা", "নথিপত্র", "প্রতিবেদন", "সেটিংস".
- Group headers: "মূল মেনু" (Main Menu), "একাডেমিক" (Academic), "ব্যবস্থাপনা" (Management), "সিস্টেম" (System).
- Controls: "মেনু খুলুন" (Open Menu), "মেনু বন্ধ করুন" (Close Menu), "সাইডবার সংকুচিত করুন" (Collapse Sidebar), "সাইডবার প্রসারিত করুন" (Expand Sidebar), "মূল বিষয়বস্তুতে যান" (Skip to Content).
