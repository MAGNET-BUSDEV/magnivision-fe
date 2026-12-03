import {
  Video,
  Bell,
  LayoutDashboard,
  BarChart3,
  Camera,
  Cpu,
  Users,
  Settings,
  FileText,
  Cctv,
  Webhook,
  ClipboardList,
  type LucideIcon,
} from 'lucide-react';

export type Role = 'USER' | 'MANAGER' | 'SUPERADMIN';

const ROLE_RANK: Record<Role, number> = {
  USER: 1,
  MANAGER: 2,
  SUPERADMIN: 3,
};

export function roleAtLeast(role: Role, min: Role): boolean {
  return (ROLE_RANK[role] ?? 0) >= (ROLE_RANK[min] ?? 0);
}

export type NavItem = {
  href: string;
  label: string;
  sub?: string;
  Icon: LucideIcon;
  minRole: Role;
  external?: boolean;
  /** Path prefixes that also mark this item active (pages reached through tabs). Defaults to `href`. */
  match?: string[];
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

// Grouped by job, kept short: sibling pages share one item and switch with tabs on the page (`match` keeps the item lit).
export const NAV_SECTIONS: NavSection[] = [
  {
    // Watch the site right now.
    title: '',
    items: [
      { href: '/', label: 'Overview', sub: 'How the site is doing today', Icon: LayoutDashboard, minRole: 'USER' },
      { href: '/live', label: 'Live cameras', sub: 'Live feeds', Icon: Video, minRole: 'USER' },
      // Camera-centric (contract v0.8): every camera with a summary of each AI use case it runs.
      { href: '/operational', label: 'Areas', sub: 'Cameras and what their AI sees', Icon: Cctv, minRole: 'USER' },
      { href: '/events', label: 'Events', sub: 'AI detection log', Icon: Bell, minRole: 'USER' },
    ],
  },
  {
    // Look back: per use case reports (Gate, Counters, Food court, Rides and generic ones are tabs) and analytics.
    title: 'Insights',
    items: [
      {
        href: '/vehicles',
        label: 'Reports',
        sub: 'Gate, counters, food court, rides',
        Icon: ClipboardList,
        minRole: 'USER',
        match: ['/vehicles', '/cashier', '/restaurant', '/rides', '/reports'],
      },
      {
        href: '/intervals',
        label: 'Analytics',
        sub: 'Intervals, metrics and exports',
        Icon: BarChart3,
        minRole: 'USER',
        match: ['/intervals', '/metrics', '/exports'],
      },
    ],
  },
  {
    // What the AI runs on and who uses it.
    title: 'Setup',
    items: [
      { href: '/config/cameras', label: 'Cameras', sub: 'Zones, versions and settings', Icon: Camera, minRole: 'MANAGER' },
      { href: '/config/models', label: 'AI models', sub: 'Detection models', Icon: Cpu, minRole: 'MANAGER' },
      { href: '/config/users', label: 'People', sub: 'Accounts and roles', Icon: Users, minRole: 'MANAGER' },
    ],
  },
  {
    // Connections out and the site itself. Integrations holds Webhooks, Token API and API docs as tabs.
    title: 'System',
    items: [
      {
        href: '/config/webhooks',
        label: 'Integrations',
        sub: 'Webhooks, API tokens and API docs',
        Icon: Webhook,
        minRole: 'MANAGER',
        match: ['/config/webhooks', '/config/api-tokens'],
      },
      {
        href: '/system-log/audit',
        label: 'System log',
        sub: 'Audit, sign-in history, system events',
        Icon: FileText,
        minRole: 'MANAGER',
        match: ['/system-log'],
      },
      { href: '/config/site', label: 'Site settings', sub: 'Branding, time zone and retention', Icon: Settings, minRole: 'MANAGER' },
    ],
  },
];

export function visibleNav(sections: NavSection[], role: Role): NavSection[] {
  return sections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((item) => roleAtLeast(role, item.minRole)),
    }))
    .filter((sec) => sec.items.length > 0);
}

// Whether a nav item is the current page: `/` only on itself, others on their own prefix or any `match` prefix.
export function isNavActive(item: Pick<NavItem, 'href' | 'match'>, path: string): boolean {
  if (item.href === '/') return path === '/';
  const prefixes = item.match ?? [item.href];
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`));
}
