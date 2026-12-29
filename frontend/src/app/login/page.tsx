'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleHomePath } from '@/lib/format';
import type { User } from '@/lib/types';

const DEMO_ACCOUNTS = [
  { label: 'Patient', email: 'patient@haspataltech.demo' },
  { label: 'Reception', email: 'reception@haspataltech.demo' },
  { label: 'Doctor', email: 'doctor@haspataltech.demo' },
  { label: 'Lab Tech', email: 'lab@haspataltech.demo' },
  { label: 'Pathologist', email: 'pathologist@haspataltech.demo' },
  { label: 'Admin', email: 'admin@haspataltech.demo' },
];

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [ageYears, setAgeYears] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [allergies, setAllergies] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : {
              fullName,
              phone,
              email,
              password,
              ageYears: ageYears ? Number(ageYears) : undefined,
              gender,
              bloodGroup,
              allergies: allergies || undefined,
            };
      const res = await apiFetch<{ user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setUser(res.user);
      router.push(roleHomePath(res.user.role));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reach clinic server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas grid lg:grid-cols-12">
      {/* Editorial photo panel */}
      <div className="hidden lg:block lg:col-span-5 relative bg-ink overflow-hidden">
        <img
          src="/images/mri-diagnostic.jpg"
          alt="Physician guiding a patient beside a diagnostic scanner"
          className="w-full h-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1412]/95 via-[#0d1412]/50 to-[#0d1412]/60 flex flex-col justify-between p-10 text-white">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-white/90 hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            BD Diagnostic Center
          </Link>
          <div className="space-y-2 max-w-sm">
            <p className="text-2xl font-semibold leading-snug">
              Already visited one of our branches?
            </p>
            <p className="text-sm text-white/85 leading-relaxed">
              Register using the same mobile number to link your existing MRN, vitals, and past
              reports automatically — zero duplicate records.
            </p>
          </div>
        </div>
      </div>

      {/* Form column */}
      <div className="lg:col-span-7 flex flex-col justify-center px-6 sm:px-14 py-12 max-w-2xl w-full mx-auto space-y-8">
        <div className="lg:hidden">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Link>
        </div>

        <div className="space-y-2.5">
          <BrandLogo size="lg" subtitle="BD Diagnostic Center" />
          <h1 className="text-3xl font-semibold text-ink pt-3 tracking-tight">
            {mode === 'login' ? 'Sign in' : 'New patient onboarding'}
          </h1>
          <p className="text-sm text-muted">
            {mode === 'login'
              ? 'Access your appointments, lab reports, or clinic desk.'
              : 'Create your global patient record usable across Panthapath, Dhanmondi, and Uttara.'}
          </p>
        </div>

        <div className="flex gap-6 border-b border-line text-sm">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`pb-2.5 font-medium border-b-2 ${
              mode === 'login' ? 'border-brand text-ink' : 'border-transparent text-muted'
            }`}
          >
            Returning / Staff
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setEmail('');
              setPassword('');
              setError(null);
            }}
            className={`pb-2.5 font-medium border-b-2 ${
              mode === 'register' ? 'border-brand text-ink' : 'border-transparent text-muted'
            }`}
          >
            New Patient
          </button>
        </div>

        {error && (
          <div role="alert" className="bg-rose-50 border-l-2 border-rose-700 px-4 py-3 text-sm text-rose-900">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === 'register' && (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="fullName" className="block text-xs font-medium text-ink mb-1">
                    Full name
                  </label>
                  <input
                    id="fullName"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
                    placeholder="e.g. Anika Rahman"
                  />
                </div>
                <div>
                  <label htmlFor="phone" className="block text-xs font-medium text-ink mb-1">
                    Mobile number (links prior MRN)
                  </label>
                  <input
                    id="phone"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-mono text-ink"
                    placeholder="017XXXXXXXX"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label htmlFor="age" className="block text-xs font-medium text-ink mb-1">
                    Age (yrs)
                  </label>
                  <input
                    id="age"
                    type="number"
                    min={0}
                    max={130}
                    value={ageYears}
                    onChange={(e) => setAgeYears(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm tabular"
                    placeholder="32"
                  />
                </div>
                <div>
                  <label htmlFor="gender" className="block text-xs font-medium text-ink mb-1">
                    Gender
                  </label>
                  <select
                    id="gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE' | 'OTHER')}
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="blood" className="block text-xs font-medium text-ink mb-1">
                    Blood
                  </label>
                  <select
                    id="blood"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm"
                  >
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="allergies" className="block text-xs font-medium text-ink mb-1">
                  Known allergies (optional)
                </label>
                <input
                  id="allergies"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm"
                  placeholder="e.g. Penicillin, Dust (or None)"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="email" className="block text-xs font-medium text-ink mb-1">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
              placeholder="you@haspataltech.demo"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-ink mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-gradient-to-r from-[#0C4E46] to-[#13796B] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:shadow-md hover:from-[#093D37] hover:to-[#0E5E53] transition-all disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign in'
                : 'Create global MRN & continue'}
          </button>
        </form>

        {/* Quiet reviewer quick-fill strip (login mode only) */}
        {mode === 'login' && (
          <div className="pt-4 border-t border-line space-y-2.5">
            <p className="text-xs text-muted">
              Demo accounts (password <code className="font-mono text-ink">Demo@1234</code>):
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setEmail(acct.email);
                    setPassword('Demo@1234');
                    setError(null);
                  }}
                  className="rounded-full border border-line bg-surface px-3.5 py-1.5 font-medium text-ink hover:border-brand/50 hover:bg-brand-soft/60 hover:text-brand transition-colors"
                >
                  {acct.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
