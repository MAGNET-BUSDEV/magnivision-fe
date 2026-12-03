"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useAuthChangePassword, useAuthLogout } from '@/api/generated/auth/auth';
import { ApiError } from '@/api/http';
import { useMe } from '@/auth/AuthProvider';
import { RequireRole } from '@/auth/RequireRole';
import { PageHeader } from '@/components/ui';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

const inputCls =
  'h-11 rounded-[10px] bg-surface px-3 text-[15px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20';

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [wrongCurrent, setWrongCurrent] = useState(false);

  const { me } = useMe();
  const router = useRouter();
  const queryClient = useQueryClient();
  const changePasswordMutation = useAuthChangePassword();
  const logoutMutation = useAuthLogout();

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch {
      // ignore
    }
    queryClient.clear();
    router.replace('/login');
  };

  // Live checklist under the fields (same rules the form enforces on submit).
  const checks = [
    { ok: newPassword.length >= 10, t: 'At least 10 characters' },
    { ok: newPassword.length > 0 && newPassword === repeatPassword, t: 'Both entries match' },
    { ok: newPassword.length > 0 && newPassword !== currentPassword, t: 'Different from the current password' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setWrongCurrent(false);

    if (newPassword.length < 10) {
      setError('The new password needs at least 10 characters.');
      return;
    }

    if (newPassword !== repeatPassword) {
      setError('The new password and its confirmation do not match.');
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        data: {
          currentPassword,
          newPassword,
        },
      });

      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setRepeatPassword('');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === 'WRONG_PASSWORD') {
          setWrongCurrent(true);
          setError('The current password is wrong.');
        } else if (err.statusCode === 429) {
          setError('Too many attempts. Try again in a moment.');
        } else {
          setError(err.message || 'Could not change the password.');
        }
      } else {
        setError('Something went wrong. Try again.');
      }
    }
  };

  return (
    <RequireRole min="USER">
      <PageHeader title="My account" subtitle="Your profile and account security." />
      <div className="flex flex-wrap items-start gap-[18px]">
        {/* Profile */}
        <section aria-label="Profile" className="flex w-full flex-col gap-3.5 md:w-[340px] md:shrink-0">
          <div className="flex flex-col gap-3 rounded-3xl border border-white/80 bg-white/[0.66] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] p-[18px]">
            <div className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-base font-black text-white">
                {me ? initials(me.name) : '…'}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-lg font-extrabold">{me?.name ?? 'Loading…'}</span>
              </span>
            </div>
            <dl className="flex flex-col gap-1.5 text-[13px]">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Role</dt>
                <dd className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-800">{me?.role ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Session ends</dt>
                <dd className="font-bold">after 12 hours idle</dd>
              </div>
            </dl>
            <p className="text-xs leading-relaxed text-muted">Your name and role are set by a manager or superadmin.</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={logoutMutation.isPending}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-ink/10 bg-white text-sm font-bold text-ink hover:bg-surface-2 disabled:opacity-50"
          >
            <LogOut aria-hidden className="size-4" /> Sign out
          </button>
        </section>

        {/* Change password */}
        <section
          aria-labelledby="pw-title"
          className="flex min-w-0 flex-[999_1_420px] flex-col gap-4 rounded-3xl border border-white/80 bg-white/[0.66] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)] p-[22px]"
        >
          <div className="flex flex-col gap-1">
            <h2 id="pw-title" className="text-xl font-extrabold">Change password</h2>
            <p className="text-[13px] text-muted">Your sessions on other devices will be signed out. This session stays active.</p>
          </div>

          {success && (
            <div role="status" className="rounded-[10px] bg-good-bg px-3.5 py-3 text-[13px] font-bold text-good-ink">
              Password updated. Sessions on other devices have been signed out.
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-[10px] border border-[#f4c7c1] bg-crit-bg px-3.5 py-3 text-[13px] font-bold text-[#7a160e]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-[13px] font-bold">
              Current password
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setWrongCurrent(false);
                }}
                required
                autoComplete="current-password"
                aria-invalid={wrongCurrent || undefined}
                className={`${inputCls} ${wrongCurrent ? 'border-2 border-crit' : 'border border-ink/10'}`}
              />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-[13px] font-bold">
                New password
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  className={`${inputCls} border border-ink/10`}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] font-bold">
                Repeat new password
                <input
                  type="password"
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  className={`${inputCls} border border-ink/10`}
                />
              </label>
            </div>
            <ul aria-label="Password requirements" className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs font-semibold">
              {checks.map((c) => (
                <li key={c.t} className={c.ok ? 'text-good' : 'text-muted'}>
                  {c.ok ? '✓' : '○'} {c.t}
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={changePasswordMutation.isPending}
                className="min-h-11 cursor-pointer rounded-[10px] bg-forest px-[18px] text-sm font-bold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {changePasswordMutation.isPending ? 'Saving…' : 'Save password'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </RequireRole>
  );
}
