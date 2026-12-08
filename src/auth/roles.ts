import {
  Video,
  Bell,
  LayoutDashboard,
  Camera,
  Settings,
  ClipboardList,
  Building2,
  AlertTriangle,
  BadgeCheck,
  Users,
  SlidersHorizontal,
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
  /** Shown but not usable yet (needs the backend; see docs/BE-REQUESTS.md). */
  soon?: boolean;
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

// Six items in three groups (menu structure 7c). Sibling pages share one item and switch with tabs on the page;
// `match` keeps the item lit on every page under it.
export const NAV_SECTIONS: NavSection[] = [
  {
    // What is happening now.
    title: 'Monitor',
    items: [
      { href: '/', label: 'Overview', sub: 'What the cameras caught today', Icon: LayoutDashboard, minRole: 'USER' },
      {
        href: '/live',
        label: 'Cameras',
        sub: 'Live, areas and map',
        Icon: Video,
        minRole: 'USER',
        // Areas (camera-centric, contract v0.8) and the camera map are tabs of Cameras.
        match: ['/live', '/operational'],
      },
      { href: '/events', label: 'Events', sub: 'Alerts with their evidence', Icon: Bell, minRole: 'USER' },
    ],
  },
  {
    // Numbers to decide with: a tab per use case, durations, metrics and export history.
    title: 'Insights',
    items: [
      {
        href: '/vehicles',
        label: 'Reports',
        sub: 'Per use case, durations, metrics, exports',
        Icon: ClipboardList,
        minRole: 'USER',
        match: ['/vehicles', '/cashier', '/restaurant', '/rides', '/reports', '/intervals', '/metrics', '/exports'],
      },
    ],
  },
  {
    // Managers and superadmins only.
    title: 'Manage',
    items: [
      {
        href: '/config/cameras',
        label: 'AI setup',
        sub: 'Cameras, health, use cases, AI models',
        Icon: Camera,
        minRole: 'MANAGER',
        match: ['/config/cameras', '/config/camera-health', '/config/usecases', '/config/models'],
      },
      {
        href: '/config/users',
        label: 'Settings',
        sub: 'People, integrations, logs, site',
        Icon: Settings,
        minRole: 'MANAGER',
        match: ['/config/users', '/config/webhooks', '/config/api-tokens', '/system-log', '/config/site'],
      },
    ],
  },
];

// Magnivision Console (Magnet staff only, SUPERADMIN): every client site, the ones that need help first.
// One installation serves one site today, so the console lists this site until `GET /sites` exists (BE-REQUESTS #10).
export const CONSOLE_SECTIONS: NavSection[] = [
  {
    title: 'Partners',
    items: [
      { href: '/console', label: 'Overview', sub: 'Client sites that need help first', Icon: LayoutDashboard, minRole: 'SUPERADMIN' },
      { href: '/console/clients', label: 'Clients', sub: 'Every client site', Icon: Building2, minRole: 'SUPERADMIN' },
      { href: '/console/incidents', label: 'Incidents', sub: 'Problems across clients', Icon: AlertTriangle, minRole: 'SUPERADMIN' },
    ],
  },
  {
    title: 'Business',
    items: [{ href: '/console/licences', label: 'Licences & usage', sub: 'Use cases and quotas per client', Icon: BadgeCheck, minRole: 'SUPERADMIN' }],
  },
  {
    title: 'Magnet',
    items: [
      { href: '/console/team', label: 'Magnet team', sub: 'Coming soon', Icon: Users, minRole: 'SUPERADMIN', soon: true },
      { href: '/console/settings', label: 'Settings', sub: 'Console settings · coming soon', Icon: SlidersHorizontal, minRole: 'SUPERADMIN', soon: true },
    ],
  },
];

/** Whether a path belongs to the Magnivision Console (not to a client site). */
export const isConsolePath = (path: string | null | undefined) => path === '/console' || !!path?.startsWith('/console/');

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
  if (item.href === '/' || item.href === '/console') return path === item.href;
  const prefixes = item.match ?? [item.href];
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`));
}
