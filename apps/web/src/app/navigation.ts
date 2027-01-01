import type { ComponentType } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Calculator,
  ClipboardList,
  FileClock,
  FileMinus,
  FileText,
  HelpCircle,
  Home,
  Landmark,
  Package,
  PackageCheck,
  Receipt,
  RefreshCw,
  ScanBarcode,
  Settings,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Warehouse,
  Workflow,
  Wrench,
} from 'lucide-react';
import type { Permission } from '../lib/permissions';
import { SALES_PAGES } from '../features/sales/salesFlow';
import { DOCS_URL } from '../utils';
import { FEATURES } from '../config/featureFlags';
import { pathForView, viewFromPath } from './router';

// One source for the menus (Vyapar parity P0-S2): the new sidebar, its breadcrumbs, Open Anything and the page
// titles all read NAV. A leaf names the screen by its view id (app/router.tsx), so its address follows the shell.
//
// `planned` marks a screen a later phase builds (the value is the phase). It stays in the list so the target menu is
// written down in one place, but nothing shows it until the screen exists. The classic menu is buildClassicNav().

type Icon = ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;

export interface NavLeaf {
  id: string;
  label: string;
  /** A view id from VIEW_ROUTES; its path is looked up, so it follows the shell. */
  view?: string;
  /** A fixed address, for pages that are not views of their own (/gst-returns/tds). */
  path?: string;
  /** Opens outside the app (the user guide). */
  href?: string;
  icon?: Icon;
  perm?: Permission;
  /** A Settings > Modules switch; off hides the entry, as in the classic menu. */
  module?: string;
  /** Also lit for any address under this prefix (Settings for every /settings/... tab). */
  match?: string;
  planned?: string;
  /** 'ca': shown only to someone who is a CA in at least one client organization (the CA Dashboard). */
  when?: 'ca';
  quickAdd?: string;
}

export interface NavGroup extends Omit<NavLeaf, 'view' | 'path' | 'href'> {
  children: NavLeaf[];
}

export type NavEntry = NavLeaf | NavGroup;

export const isGroup = (e: NavEntry): e is NavGroup => Array.isArray((e as NavGroup).children);

const SALES_ICONS: Record<string, Icon> = {
  'sales-quotes': ClipboardList,
  'sales-orders': PackageCheck,
  'sales-challans': Truck,
  'sales-invoices': FileText,
  'sales-proforma': FileClock,
  'sales-credit': FileMinus,
};

export const NAV: NavEntry[] = [
  { id: 'home', label: 'Home', icon: Home, view: 'dashboard' },
  {
    id: 'parties',
    label: 'Parties',
    icon: Users,
    module: 'clients',
    perm: 'party:read',
    children: [
      { id: 'parties-all', label: 'All Parties', view: 'clients' },
      { id: 'party-groups', label: 'Party Groups', path: '/parties/groups', planned: 'P1' },
      { id: 'parties-import', label: 'Import Parties', path: '/utilities/import-parties', planned: 'P1' },
    ],
  },
  {
    id: 'items',
    label: 'Items',
    icon: ShoppingBag,
    module: 'inventory',
    perm: 'item:read',
    children: [
      { id: 'items-all', label: 'All Items', view: 'inventory' },
      { id: 'godowns', label: 'Godowns', path: '/godowns', match: '/godowns' },
      { id: 'item-categories', label: 'Categories', path: '/products/categories', planned: 'P1' },
      { id: 'item-units', label: 'Units', path: '/products/units', planned: 'P1' },
    ],
  },
  {
    id: 'sale',
    label: 'Sale',
    icon: Receipt,
    module: 'invoicing',
    perm: 'invoice:read',
    children: [
      { id: 'sale-overview', label: 'Overview', view: 'sales', icon: Workflow },
      ...SALES_PAGES.map((p: { id: string; label: string }) => ({
        id: p.id,
        label: p.id === 'sales-credit' ? 'Sale Return / Credit Note' : p.label,
        view: p.id,
        icon: SALES_ICONS[p.id],
      })),
      // Phase 12: the counter. Needs the typed API (items, customers), so it is under invoice permissions.
      { id: 'pos', label: 'POS', view: 'pos', icon: ScanBarcode, module: 'invoicing', perm: 'invoice:write' },
      { id: 'payment-in', label: 'Payment In', view: 'receipts', icon: Receipt, module: 'receipts', perm: 'payment:read' },
      { id: 'recurring', label: 'Recurring', view: 'recurring', icon: RefreshCw, module: 'recurring', perm: 'recurring:read' },
    ],
  },
  {
    id: 'purchase',
    label: 'Purchase & Expense',
    icon: ShoppingCart,
    children: [
      { id: 'purchase-bills', label: 'Purchase Bills', view: 'purchases', module: 'purchases', perm: 'purchase:read' },
      { id: 'payment-out', label: 'Payment Out', view: 'payment-out', module: 'purchases', perm: 'payment:read' },
      { id: 'purchase-orders', label: 'Purchase Order', view: 'purchase-orders', module: 'purchases', perm: 'purchase:read' },
      { id: 'purchase-returns', label: 'Purchase Return / Debit Note', view: 'purchase-returns', module: 'purchases', perm: 'purchase:read' },
      { id: 'expenses', label: 'Expenses', view: 'expenses', module: 'expenses', perm: 'expense:read' },
      { id: 'other-income', label: 'Other Income', view: 'other-income', module: 'expenses', perm: 'expense:read' },
    ],
  },
  {
    id: 'grow',
    label: 'Grow Your Business',
    icon: TrendingUp,
    children: [
      { id: 'reminders', label: 'Payment Reminders', view: 'reminders', perm: 'message:read' },
      { id: 'catalog', label: 'Online Catalog', view: 'catalog', perm: 'business:read' },
      // The salesman master and its performance table (P2-S1) ship with the Phase 2 flag; visits/check-ins stay P9.
      {
        id: 'salesman',
        label: 'Salesman',
        view: 'salesman',
        perm: 'staff:read',
        ...(FEATURES.saleInlinePayments ? {} : { planned: 'P2' }),
      },
    ],
  },
  {
    // Vyapar parity Phase 5: one screen with a tab per entry (/cash-bank/:tab), behind the per-business `cashbank` flag.
    id: 'cashbank',
    label: 'Cash & Bank',
    icon: Landmark,
    match: '/cash-bank',
    children: [
      { id: 'bank-accounts', label: 'Bank Accounts', path: '/cash-bank/accounts', perm: 'cashbank:read' },
      { id: 'cash-in-hand', label: 'Cash in Hand', path: '/cash-bank/cash', perm: 'cashbank:read' },
      { id: 'transfers', label: 'Transfers', path: '/cash-bank/transfers', perm: 'cashbank:read' },
      { id: 'cheques', label: 'Cheques', path: '/cash-bank/cheques', perm: 'cashbank:read' },
      { id: 'loans', label: 'Loan Accounts', path: '/cash-bank/loans', perm: 'cashbank:read' },
      { id: 'reconcile', label: 'Reconcile', path: '/cash-bank/reconcile', perm: 'cashbank:read' },
    ],
  },
  // Phase 6: the hub at /reports and every report under it (/reports/:id) light this entry.
  { id: 'reports', label: 'Reports', icon: BarChart3, view: 'reports', module: 'reports', perm: 'report:read', match: '/reports' },
  {
    // Vyapar parity Phase 4: the books. Each entry is a tab of one screen (/accounting/:tab).
    id: 'accounting',
    label: 'Accounting',
    icon: Landmark,
    match: '/accounting',
    children: [
      { id: 'ledger-setup', label: 'Ledger Setup', path: '/accounting/setup', perm: 'ledger:read' },
      { id: 'chart-of-accounts', label: 'Chart of Accounts', path: '/accounting/accounts', perm: 'ledger:read' },
      { id: 'account-ledger', label: 'Ledger', path: '/accounting/ledger', perm: 'ledger:read' },
      { id: 'trial-balance', label: 'Trial Balance', path: '/accounting/trial-balance', perm: 'ledger:read' },
      { id: 'journal', label: 'Journal', path: '/accounting/journal', perm: 'ledger:read' },
    ],
  },
  {
    id: 'taxes',
    label: 'Taxes',
    icon: Calculator,
    children: [
      { id: 'gst-returns', label: 'GST Returns', view: 'filing', icon: BookOpen, module: 'gstReturns', perm: 'report:read' },
      { id: 'tds-tcs', label: 'TDS / TCS', path: '/gst-returns/tds', module: 'gstReturns', perm: 'report:read' },
      { id: 'tds-deducted', label: 'TDS Deducted', view: 'tdsdeducted', icon: ClipboardList, perm: 'payment:read' },
      { id: 'income-tax', label: 'Income Tax', view: 'incometax', module: 'incomeTax', perm: 'report:read' },
      { id: 'itr4', label: 'ITR-4 Filing', view: 'itr4', icon: Calculator, perm: 'filing:prepare' },
      { id: 'itr3', label: 'ITR-3 Filing', view: 'itr3', icon: Calculator, perm: 'filing:prepare' },
      { id: 'assets', label: 'Fixed Assets', view: 'assets', icon: Calculator, perm: 'filing:prepare' },
      { id: 'return-register', label: 'Return Register', view: 'returns', icon: ClipboardList, perm: 'filing:read' },
      { id: 'practice', label: 'CA Dashboard', view: 'practice', icon: Briefcase, when: 'ca' },
    ],
  },
  {
    id: 'sync',
    label: 'Backup & Sync',
    icon: RefreshCw,
    children: [
      { id: 'backup', label: 'Data & Export', view: 'settings-data', perm: 'data:export' },
      { id: 'auto-backup', label: 'Backup & Restore', view: 'backup', perm: 'data:export' },
    ],
  },
  {
    id: 'utilities',
    label: 'Utilities',
    icon: Wrench,
    children: [
      { id: 'import-items', label: 'Import Items', path: '/utilities/import-items', planned: 'P1' },
      { id: 'bulk-update', label: 'Bulk Update', path: '/utilities/bulk-update', planned: 'P7' },
      { id: 'barcode', label: 'Barcode Generator', view: 'barcode', module: 'inventory', perm: 'item:read' },
      { id: 'verify', label: 'Verify My Data', view: 'verify', perm: 'verify:run' },
      { id: 'edit-log', label: 'Edit Log', view: 'edit-log', perm: 'audit:read' },
      { id: 'tally', label: 'Export to Tally', view: 'tally', perm: 'data:export' },
      { id: 'close-fy', label: 'Close Financial Year', view: 'close-fy', perm: 'accounting:manage' },
      { id: 'setup', label: 'Setup My Business', view: 'setup', perm: 'business:read' },
      { id: 'trash', label: 'Trash', view: 'trash', perm: 'trash:manage' },
      { id: 'all-documents', label: 'All Documents', view: 'invoices', module: 'invoicing', perm: 'invoice:read' },
      { id: 'user-guide', label: 'User Guide', href: DOCS_URL, icon: HelpCircle },
    ],
  },
  { id: 'settings', label: 'Settings', icon: Settings, view: 'settings-general', match: '/settings' },
  { id: 'plans', label: 'Plans & Pricing', icon: Award, path: '/plans', planned: 'P8' },
];

export const leafPath = (leaf: NavLeaf) => leaf.path ?? (leaf.view ? pathForView(leaf.view) : '/');

interface VisibleOptions {
  can: (p: Permission) => boolean;
  moduleOn: (moduleId: string) => boolean;
  /** This person is a CA in at least one client organization. */
  isCa?: boolean;
}

const leafVisible = (leaf: NavLeaf | NavGroup, { can, moduleOn, isCa = false }: VisibleOptions) =>
  !leaf.planned &&
  (!leaf.perm || can(leaf.perm)) &&
  (!leaf.module || moduleOn(leaf.module)) &&
  (!(leaf as NavLeaf).when || isCa);

/**
 * The menu this member sees: planned screens, entries their role may not open and switched-off modules removed. A
 * group left with one entry becomes that entry under the group's name and icon, so nobody opens a menu to find a
 * single item in it; an empty group disappears.
 */
export function visibleNav(nav: NavEntry[], opts: VisibleOptions): NavEntry[] {
  const out: NavEntry[] = [];
  for (const entry of nav) {
    if (!leafVisible(entry, opts)) continue;
    if (!isGroup(entry)) {
      out.push(entry);
      continue;
    }
    const children = entry.children.filter((c) => leafVisible(c, opts));
    if (children.length === 0) continue;
    if (children.length === 1) out.push({ ...children[0], id: entry.id, label: entry.label, icon: entry.icon });
    else out.push({ ...entry, children });
  }
  return out;
}

const clean = (p: string) => p.replace(/\/+$/, '') || '/';

/**
 * The menu entry for an address, and the group it sits in, for highlighting and breadcrumbs. An exact address wins
 * (/gst-returns/tds is TDS / TCS, not GST Returns); otherwise the entry for the same screen.
 */
export function findNavEntry(nav: NavEntry[], pathname: string, viewId = viewFromPath(pathname)) {
  const here = clean(pathname);
  let byView: { leaf: NavLeaf; group: NavGroup | null } | null = null;
  let byPrefix: { leaf: NavLeaf; group: NavGroup | null } | null = null;
  const visit = (leaf: NavLeaf, group: NavGroup | null) => {
    if (leaf.href) return null;
    if (clean(leafPath(leaf)) === here) return { leaf, group };
    // viewFromPath() answers 'dashboard' for any address it does not know; only / itself is Home.
    const known = viewId !== 'dashboard' || here === '/';
    if (!byView && known && leaf.view && leaf.view === viewId && !leaf.path) byView = { leaf, group };
    if (!byPrefix && leaf.match && (here === leaf.match || here.startsWith(`${leaf.match}/`))) byPrefix = { leaf, group };
    return null;
  };
  for (const entry of nav) {
    if (isGroup(entry)) {
      for (const c of entry.children) {
        const hit = visit(c, entry);
        if (hit) return hit;
      }
    } else {
      const hit = visit(entry, null);
      if (hit) return hit;
    }
  }
  return (byView ?? byPrefix) as { leaf: NavLeaf; group: NavGroup | null } | null;
}

/** "Sale › Invoices" for the top bar; a top-level page is just its name. */
export function routeTitle(pathname: string, nav: NavEntry[] = NAV) {
  const hit = findNavEntry(nav, pathname);
  if (!hit) return null;
  return { group: hit.group?.label ?? null, label: hit.leaf.label };
}

/** Every screen in the menu as a flat list, for Open Anything. */
export function navScreens(nav: NavEntry[]) {
  return nav.flatMap((e) =>
    isGroup(e)
      ? e.children.map((c) => ({ leaf: c, crumb: `${e.label} › ${c.label}` }))
      : [{ leaf: e, crumb: e.label }],
  );
}

// ---- The classic menu (moved here from App.jsx, unchanged) ----

interface ClassicNavOptions {
  showIfModule: (moduleId: string) => boolean;
  openDocs: () => void;
  /** Adds the CA Dashboard for someone who is a CA in a client organization. */
  isCa?: boolean;
}

/** The sidebar of the classic look, item for item what App.jsx built before. */
export function buildClassicNav({ showIfModule, openDocs, isCa = false }: ClassicNavOptions) {
  // Sell is one menu with a page per stage of the sales flow (change: sales modules). Recurring and Receipts sit
  // with it because they are the later steps of a sale.
  const salesChildren = [
    { id: 'sales', icon: Workflow, label: 'Overview', module: 'invoicing' },
    ...SALES_PAGES.map((p: { id: string; label: string }) => ({
      id: p.id,
      icon: SALES_ICONS[p.id],
      label: p.label,
      module: 'invoicing',
    })),
    { id: 'receipts', icon: Receipt, label: 'Receipts', module: 'receipts' },
    { id: 'recurring', icon: RefreshCw, label: 'Recurring', module: 'recurring' },
  ].filter((item) => showIfModule(item.module));
  return [
    { id: 'dashboard', icon: Home, label: 'Dashboard', module: 'dashboard' },
    { id: 'sales-menu', icon: FileText, label: 'Sales', module: 'dashboard', children: salesChildren },
    { id: 'clients', icon: Users, label: 'Clients', module: 'clients' },
    { id: 'inventory', icon: Package, label: 'Products', module: 'inventory' },
    // Godowns (Vyapar parity Phase 3): the stock's locations, with transfers and manufacture runs.
    { id: 'godowns', icon: Warehouse, label: 'Godowns', module: 'inventory' },
    { id: 'expenses', icon: Wallet, label: 'Expenses', module: 'expenses' },
    { id: 'purchases', icon: ShoppingCart, label: 'Purchases', module: 'purchases' },
    { id: 'reports', icon: BarChart3, label: 'Reports', module: 'reports' },
    { id: 'filing', icon: BookOpen, label: 'GST Returns', module: 'gstReturns' },
    { id: 'incometax', icon: Calculator, label: 'Income Tax', module: 'incomeTax' },
    // File-ready returns (D-27): the register for everyone who files, the CA Dashboard for a CA.
    { id: 'itr4', icon: Calculator, label: 'ITR-4 Filing', module: 'gstReturns' },
    { id: 'returns', icon: ClipboardList, label: 'Return Register', module: 'gstReturns' },
    ...(isCa ? [{ id: 'practice', icon: Briefcase, label: 'CA Dashboard', module: 'dashboard' }] : []),
    // v1.10.75 - opens the online documentation, which covers every screen
    // and stays current; the old built-in guide had fallen far behind.
    { id: 'guide', icon: HelpCircle, label: 'User Guide', module: 'dashboard', onClick: openDocs }, // gated by dashboard so it's always available
  ].filter((item) => showIfModule(item.module) && (!item.children || item.children.length > 0));
}
