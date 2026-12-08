import { describe, it, expect } from 'vitest';
import { NAV_SECTIONS, CONSOLE_SECTIONS, visibleNav, isNavActive, isConsolePath } from './roles';

describe('visibleNav and roles', () => {
  it('USER sees Monitor and Insights; MANAGER and SUPERADMIN add Manage', () => {
    const labels = (role: 'USER' | 'MANAGER' | 'SUPERADMIN') =>
      visibleNav(NAV_SECTIONS, role).flatMap((s) => s.items.map((i) => i.label));

    expect(visibleNav(NAV_SECTIONS, 'USER').map((s) => s.title)).toEqual(['Monitor', 'Insights']);
    expect(labels('USER')).toEqual(['Overview', 'Cameras', 'Events', 'Reports']);

    expect(visibleNav(NAV_SECTIONS, 'MANAGER').map((s) => s.title)).toEqual(['Monitor', 'Insights', 'Manage']);
    expect(labels('MANAGER')).toEqual(['Overview', 'Cameras', 'Events', 'Reports', 'AI setup', 'Settings']);
    // Superadmin-only pages (Token API, debug, setup wizard) are tabs or actions, not menu items.
    expect(labels('SUPERADMIN')).toEqual(labels('MANAGER'));
  });

  it('keeps the grouped item lit on every page under it', () => {
    const item = (label: string) => NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.label === label)!;
    for (const p of ['/vehicles', '/cashier', '/restaurant', '/rides', '/reports/people_counting', '/intervals', '/metrics', '/exports'])
      expect(isNavActive(item('Reports'), p)).toBe(true);
    for (const p of ['/live', '/operational', '/operational/cam_1', '/operational/site-map']) expect(isNavActive(item('Cameras'), p)).toBe(true);
    for (const p of ['/config/cameras/cam_1/zones', '/config/camera-health', '/config/usecases', '/config/models'])
      expect(isNavActive(item('AI setup'), p)).toBe(true);
    for (const p of ['/config/users', '/config/webhooks', '/config/api-tokens', '/system-log/logins', '/config/site'])
      expect(isNavActive(item('Settings'), p)).toBe(true);
    expect(isNavActive(item('Overview'), '/live')).toBe(false);
  });

  it('console (Magnet) is SUPERADMIN only, with Overview lit only on /console', () => {
    expect(visibleNav(CONSOLE_SECTIONS, 'MANAGER')).toEqual([]);
    expect(visibleNav(CONSOLE_SECTIONS, 'SUPERADMIN').flatMap((s) => s.items.map((i) => i.label))).toEqual([
      'Overview', 'Clients', 'Incidents', 'Licences & usage', 'Magnet team', 'Settings',
    ]);
    const item = (label: string) => CONSOLE_SECTIONS.flatMap((s) => s.items).find((i) => i.label === label)!;
    expect(isNavActive(item('Overview'), '/console')).toBe(true);
    expect(isNavActive(item('Overview'), '/console/clients')).toBe(false);
    expect(isNavActive(item('Clients'), '/console/clients/current')).toBe(true);
    expect(isConsolePath('/console/licences')).toBe(true);
    expect(isConsolePath('/consoles')).toBe(false);
    expect(isConsolePath('/')).toBe(false);
  });
});
