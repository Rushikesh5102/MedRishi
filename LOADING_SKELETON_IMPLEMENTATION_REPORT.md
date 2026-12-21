# MedRishi — Global Loading Skeleton Implementation Report

**Date:** 2026-12-21  
**Shared Library:** `@medrishi/ui` (`packages/ui/src/index.tsx`)

---

## 1. Reusable Skeleton Component Library (16 Components)
All components support **light & dark themes** (`bg-slate-200/80 dark:bg-slate-800`), **reduced motion** (`motion-reduce:animate-none`), and **accessibility** (`aria-hidden="true"` on decorative shapes, `aria-busy="true"` & `aria-label` on container regions):

- `Skeleton`, `TextSkeleton`, `AvatarSkeleton`, `ButtonSkeleton`
- `PageHeaderSkeleton`, `StatCardSkeleton`, `CardSkeleton`
- `TableRowSkeleton`, `TableSkeleton`, `FormSkeleton`, `ChartSkeleton`
- `ListSkeleton`, `SearchResultSkeleton`, `DashboardSkeleton`, `ModalSkeleton`, `SidebarSkeleton`

## 2. Next.js App Router `loading.tsx` Boundaries (All 3 Portals)
- `/app/loading.tsx` → `DashboardSkeleton`
- `/app/pos/loading.tsx` → Split POS search + cart skeleton
- `/app/inventory/loading.tsx` → Header + 8-row `TableSkeleton`
- `/app/purchases/loading.tsx` → Header + 6-row `TableSkeleton`
- `/app/accounting/loading.tsx` → Header + 4 `StatCardSkeleton`s + `TableSkeleton`
- `/public/loading.tsx` → Header + 6-card `SearchResultSkeleton`
- `/platform/loading.tsx` → Header + 4 `StatCardSkeleton`s + `TableSkeleton`

## 3. Component-Level Loading Upgrades
- Replaced generic centered spinners with content-matched skeletons in:
  - `apps/web/src/app/app/dashboard/page.tsx` (`DashboardSkeleton`)
  - `apps/web/src/app/app/accounting/page.tsx` (`TableSkeleton`)
  - `apps/web/src/app/app/purchases/page.tsx` (`TableSkeleton` on both GRNs and POs tabs)

## 4. Note on Remaining Pages
- Remaining secondary `/app/*` and `/platform/*` client pages automatically inherit their portal-level `loading.tsx` during route transitions, while still using compact inline `<LoadingState />` on initial client fetch and button-level disabled/loading states on mutations. Replacing individual page spinners with specialized skeletons can be done incrementally as needed.
