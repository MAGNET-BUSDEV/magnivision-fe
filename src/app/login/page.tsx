"use client";

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { ShieldCheck } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthLogin, getAuthMeQueryKey } from '@/api/generated/auth/auth';
import { ApiError } from '@/api/http';
import { safeNext } from '@/auth/safe-next';
import { SiteLogo, SiteName } from '@/components/brand/SiteBrand';
import { ThemeToggle } from '@/components/ThemeToggle';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const queryClient = useQueryClient();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loginMutation = useAuthLogin();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    try {
      const res = await loginMutation.mutateAsync({
        data: { username, password },
      });

      // Update authMe query cache with returned actor/user info
      queryClient.setQueryData(getAuthMeQueryKey(), {
        type: 'user',
        id: res.id,
        name: res.name,
        role: res.role,
      });

      router.replace(safeNext(nextParam));
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.statusCode === 401) {
          setErrorMessage('Wrong username or password.');
        } else if (err.statusCode === 429) {
          setErrorMessage('Too many attempts. Try again in a moment.');
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage('Something went wrong. Try again.');
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Sign in</h2>
        <p className="text-sm text-muted">Use the account your administrator gave you.</p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-[10px] border border-crit/25 bg-crit-bg px-3.5 py-3 text-[13px] leading-snug font-semibold text-crit-ink"
        >
          {errorMessage}
        </div>
      )}

      <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
        Username
        <input
          type="text"
          name="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          autoFocus
          autoComplete="username"
          className="h-12 rounded-[10px] border border-line bg-surface px-3.5 text-[15px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
        />
      </label>

      <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
        Password
        <input
          type="password"
          name="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          className="h-12 rounded-[10px] border border-line bg-surface px-3.5 text-[15px] font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
        />
      </label>

      <button
        type="submit"
        disabled={loginMutation.isPending}
        className="h-12 cursor-pointer rounded-[12px] bg-accent text-[15px] font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition-colors hover:bg-accent-hover disabled:opacity-50"
      >
        {loginMutation.isPending ? 'Signing in…' : 'Sign in'}
      </button>

      <p className="text-[13px] leading-relaxed text-muted">
        Forgot your password? Ask your manager or an administrator to reset it.
      </p>
      <div className="flex items-start gap-2.5 rounded-xl bg-violet-50 px-3.5 py-3 text-xs leading-relaxed text-ink-2">
        <ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-accent" />
        <span>For authorised staff only. Every sign-in attempt is recorded in the login history.</span>
      </div>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="relative isolate flex min-h-screen overflow-hidden bg-[#f4f4f8] dark:bg-bg">
      {/* Background photo, anchored right so the eye stays in view. The frame keeps the photo's 3:2 ratio
          while covering the screen, so the detection box stays on the eye at every size. */}
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute top-1/2 right-0 aspect-[3/2] w-[max(100%,150vh)] -translate-y-1/2">
          <Image src="/login-bg.webp" alt="" fill priority sizes="100vw" className="object-cover" />
          <div className="absolute top-[37%] left-[67%] hidden h-[24%] w-[26%] rounded-[14px] border-2 border-white/90 shadow-[0_0_0_1px_rgba(110,86,207,0.35),0_12px_40px_rgba(110,86,207,0.25)] min-[900px]:block">
            <span className="absolute -top-8 left-0 inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 text-xs font-bold whitespace-nowrap text-white shadow-[0_8px_20px_rgba(110,86,207,0.35)]">
              <span className="size-1.5 rounded-full bg-[#c3b5f5]" />
              Person · 98%
            </span>
          </div>
        </div>
        {/* Lavender fade on the left so the form reads on top of the photo */}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(238,234,253,0.96)_0%,rgba(238,234,253,0.85)_38%,rgba(238,234,253,0.2)_70%,transparent_100%)] max-[899px]:bg-[rgba(238,234,253,0.82)] dark:bg-[linear-gradient(90deg,rgba(9,9,13,0.97)_0%,rgba(9,9,13,0.88)_38%,rgba(9,9,13,0.35)_70%,rgba(9,9,13,0.1)_100%)] dark:max-[899px]:bg-[rgba(9,9,13,0.86)]" />
      </div>

      <div className="flex w-full flex-col justify-between gap-10 px-5 py-8 sm:px-10 sm:py-10 lg:px-16">
        <div className="flex items-center gap-3">
          <ThemeToggle className="order-last ml-auto grid border border-white/80 bg-white/70" />
          <SiteLogo size={42} className="shadow-[0_8px_20px_rgba(110,86,207,0.28)]" />
          <SiteName className="text-[20px] leading-tight" />
        </div>

        <div className="flex w-full max-w-[440px] flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.03em] text-ink sm:text-[38px]">
              See what your cameras see
            </h1>
            <p className="text-base leading-relaxed text-ink-2">
              AI camera monitoring for operations teams, area supervisors and IT.
            </p>
          </div>
          <div className="glass-card rounded-[24px] p-6 [-webkit-backdrop-filter:blur(20px)_saturate(150%)] [backdrop-filter:blur(20px)_saturate(150%)] sm:p-7">
            <Suspense fallback={<div className="h-80 w-full animate-pulse rounded-2xl bg-surface-2" />}>
              <LoginForm />
            </Suspense>
          </div>
        </div>

        <p className="text-xs font-semibold text-muted">Magnivision by Magnet</p>
      </div>
    </div>
  );
}
