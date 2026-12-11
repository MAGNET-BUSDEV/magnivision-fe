import {
  Video,
  Bell,
  LayoutDashboard,
  Camera,
  Settings,
  ClipboardList,
  Activity,
  Cpu,
  Boxes,
  ScrollText,
  KeyRound,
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
  {
    // Superadmin: the Magnet technician on this client's server. Same menu as a manager, plus the tools to check
    // and repair the system. These pages also stay reachable as tabs under AI setup and Settings.
    title: 'System',
    items: [
      { href: '/config/camera-health', label: 'Health & streams', sub: 'Cameras, streams and restarts', Icon: Activity, minRole: 'SUPERADMIN' },
      { href: '/config/usecases', label: 'Use cases', sub: 'Create use cases and their settings', Icon: Boxes, minRole: 'SUPERADMIN' },
      { href: '/config/models', label: 'AI models', sub: 'Models the engine runs', Icon: Cpu, minRole: 'SUPERADMIN' },
      { href: '/system-log/system-events', label: 'System log', sub: 'Engine, camera and login history', Icon: ScrollText, minRole: 'SUPERADMIN', match: ['/system-log'] },
      { href: '/config/api-tokens', label: 'API tokens', sub: 'Tokens for other systems', Icon: KeyRound, minRole: 'SUPERADMIN' },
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
  if (item.href === '/') return path === item.href;
  const prefixes = item.match ?? [item.href];
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`));
}

/**
 * The one menu item to light for a path. A page that sits both in a group (AI setup, Settings) and in the
 * superadmin System group lights the item whose own address matches, so only one item is ever active.
 */
export function activeNavHref(sections: NavSection[], path: string): string | null {
  const items = sections.flatMap((s) => s.items);
  const own = items.find((i) => i.href !== '/' && (path === i.href || path.startsWith(`${i.href}/`)));
  if (own) return own.href;
  // Otherwise the last group that claims the path: System comes after Manage, so it wins for a superadmin.
  return [...items].reverse().find((i) => isNavActive(i, path))?.href ?? null;
}
