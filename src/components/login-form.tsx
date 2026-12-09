'use client';

import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { BrandEgg, SunnyEgg } from '@/components/egg-visuals';
import { BRAND_NAME, BRAND_TAGLINE, COPY, LOGIN_COPY } from '@/lib/brand';
import LoginEggMotion from '@/components/login-egg-motion';

export default function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [nextPath, setNextPath] = useState('/dashboard');
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const candidate = query.get('next');
    if (candidate?.startsWith('/') && !candidate.startsWith('//')) setNextPath(candidate);
    if (query.get('expired') === '1' || query.get('session') === 'expired') setError(COPY.sessionEnded);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (submitLock.current) return; submitLock.current = true; setBusy(true); setError('');
    try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password, rememberMe }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Check your username and password, then try again.');
      router.replace(nextPath);
    } catch (cause) {
      setError(cause instanceof TypeError ? COPY.networkError : cause instanceof Error ? cause.message : COPY.genericError);
    } finally { submitLock.current = false; setBusy(false); }
  }

  const motionRef = useRef<HTMLDivElement>(null);
  function handleParallax(event: ReactPointerEvent<HTMLElement>) {
    const layer = motionRef.current;
    if (!layer || event.pointerType === 'pen' || (event.pointerType === 'touch' && window.matchMedia('(max-width: 700px)').matches)) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    layer.style.setProperty('--parallax-x', `${((event.clientX - bounds.left) / bounds.width - 0.5) * 8}px`);
    layer.style.setProperty('--parallax-y', `${((event.clientY - bounds.top) / bounds.height - 0.5) * 8}px`);
  }
  function resetParallax() {
    motionRef.current?.style.setProperty('--parallax-x', '0px');
    motionRef.current?.style.setProperty('--parallax-y', '0px');
  }

  return <main className="login-shell">
    <section className="login-art" aria-label="Yolk’s On You introduction" onPointerMove={handleParallax} onPointerLeave={resetParallax}>
      <LoginEggMotion motionRef={motionRef}/>
      <div className="brand"><BrandEgg /><span className="brand-wordmark">{BRAND_NAME}</span></div>
      <div className="art-copy"><span className="eyebrow">{LOGIN_COPY.artLabel}</span><h1>{LOGIN_COPY.headlineFirst} <em>{LOGIN_COPY.headlineSecond}</em></h1><p>{LOGIN_COPY.tagline}</p><div className="art-card"><span className="art-sunny"><SunnyEgg/></span><div><strong>A little less to keep in your head.</strong><span>Your egg count, requests, and payments in one easy place.</span></div></div></div>
      <span className="art-foot">Breakfast plans? Sorted.</span>
    </section>
    <section className="login-panel">
      <div className="mobile-brand brand"><BrandEgg /><span className="brand-wordmark">{BRAND_NAME}</span></div>
      <div className="login-form-wrap"><div className="form-kicker"><ShieldCheck size={16}/> {LOGIN_COPY.formLabel}</div><h2>{COPY.welcomeBack}</h2><p className="muted">Sign in and pick up right where you left off.</p>
        <form onSubmit={submit}><label htmlFor="username">Username</label><input id="username" required autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Your username"/><label htmlFor="password">Password</label>
          <div className="password-wrap"><input id="password" required autoComplete="current-password" type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Your password"/><button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
          <label className="remember-choice"><input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)}/><span>{COPY.keepSignedIn}</span></label>
          {error && <div className="error-message" role="alert">{error}</div>}
          <button className="primary-button sign-in" disabled={busy}>{busy&&<span className="button-spinner" aria-hidden="true"/>}{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={17}/></button>
        </form><div className="login-note"><ShieldCheck size={15}/><span>Your sign-in stays private and secure.</span></div>
      </div><div className="copyright">© {new Date().getFullYear()} {BRAND_NAME}<span>·</span> {BRAND_TAGLINE}</div>
    </section>
  </main>;
}
