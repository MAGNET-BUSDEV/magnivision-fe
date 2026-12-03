import { describe, it, expect } from 'vitest';
import { NAV_SECTIONS, visibleNav, isNavActive } from './roles';

describe('visibleNav and roles', () => {
  it('USER sees monitoring and insights; MANAGER adds Setup and System', () => {
    const labels = (role: 'USER' | 'MANAGER' | 'SUPERADMIN') =>
      visibleNav(NAV_SECTIONS, role).flatMap((s) => s.items.map((i) => i.label));

    expect(visibleNav(NAV_SECTIONS, 'USER').map((s) => s.title)).toEqual(['', 'Insights']);
    expect(labels('USER')).toEqual(['Overview', 'Live cameras', 'Areas', 'Events', 'Reports', 'Analytics']);

    expect(visibleNav(NAV_SECTIONS, 'MANAGER').map((s) => s.title)).toEqual(['', 'Insights', 'Setup', 'System']);
    expect(labels('MANAGER')).toEqual([
      'Overview', 'Live cameras', 'Areas', 'Events', 'Reports', 'Analytics',
      'Cameras', 'AI models', 'People', 'Integrations', 'System log', 'Site settings',
    ]);
    // Token API and API docs are tabs inside Integrations, not menu items.
    expect(labels('SUPERADMIN')).toEqual(labels('MANAGER'));
  });

  it('keeps the grouped item lit on every page under it', () => {
    const item = (label: string) => NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.label === label)!;
    for (const p of ['/vehicles', '/cashier', '/restaurant', '/rides', '/reports/people_counting']) expect(isNavActive(item('Reports'), p)).toBe(true);
    expect(isNavActive(item('Analytics'), '/metrics')).toBe(true);
    expect(isNavActive(item('Integrations'), '/config/api-tokens')).toBe(true);
    expect(isNavActive(item('Integrations'), '/config/webhooks')).toBe(true);
    expect(isNavActive(item('System log'), '/system-log/logins')).toBe(true);
    expect(isNavActive(item('Overview'), '/live')).toBe(false);
    expect(isNavActive(item('Cameras'), '/config/cameras/cam_1/zones')).toBe(true);
    expect(isNavActive(item('Areas'), '/operational/cam_1')).toBe(true);
  });
});
