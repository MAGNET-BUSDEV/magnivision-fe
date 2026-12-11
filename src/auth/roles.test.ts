import { describe, it, expect } from 'vitest';
import { NAV_SECTIONS, visibleNav, isNavActive, activeNavHref } from './roles';

describe('visibleNav and roles', () => {
  it('USER sees Monitor and Insights; MANAGER and SUPERADMIN add Manage', () => {
    const labels = (role: 'USER' | 'MANAGER' | 'SUPERADMIN') =>
      visibleNav(NAV_SECTIONS, role).flatMap((s) => s.items.map((i) => i.label));

    expect(visibleNav(NAV_SECTIONS, 'USER').map((s) => s.title)).toEqual(['Monitor', 'Insights']);
    expect(labels('USER')).toEqual(['Overview', 'Cameras', 'Events', 'Reports']);

    expect(visibleNav(NAV_SECTIONS, 'MANAGER').map((s) => s.title)).toEqual(['Monitor', 'Insights', 'Manage']);
    expect(labels('MANAGER')).toEqual(['Overview', 'Cameras', 'Events', 'Reports', 'AI setup', 'Settings']);
    // Superadmin (Magnet technician on site): the manager menu plus a System group.
    expect(visibleNav(NAV_SECTIONS, 'SUPERADMIN').map((s) => s.title)).toEqual(['Monitor', 'Insights', 'Manage', 'System']);
    expect(labels('SUPERADMIN')).toEqual([...labels('MANAGER'), 'Health & streams', 'Use cases', 'AI models', 'System log', 'API tokens']);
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

  it('lights one item: the System item for a superadmin, the group item for a manager', () => {
    const sup = visibleNav(NAV_SECTIONS, 'SUPERADMIN');
    const man = visibleNav(NAV_SECTIONS, 'MANAGER');
    expect(activeNavHref(sup, '/config/camera-health')).toBe('/config/camera-health');
    expect(activeNavHref(man, '/config/camera-health')).toBe('/config/cameras');
    expect(activeNavHref(sup, '/system-log/logins')).toBe('/system-log/system-events');
    expect(activeNavHref(man, '/system-log/logins')).toBe('/config/users');
    expect(activeNavHref(sup, '/config/cameras/cam_1/zones')).toBe('/config/cameras');
    expect(activeNavHref(sup, '/')).toBe('/');
  });
});
