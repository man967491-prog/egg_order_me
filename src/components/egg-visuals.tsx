import type { CSSProperties } from 'react';

export function BrandEgg({ size = 34 }: { size?: number }) {
  return <span className="brand-egg" style={{ '--egg-size': `${size}px` } as CSSProperties} aria-hidden="true">
    <svg viewBox="0 0 48 48" width={size} height={size} role="presentation"><path d="M24 5c-8.7 0-16 12.3-16 23a16 16 0 0 0 32 0C40 17.3 32.7 5 24 5Z" fill="currentColor"/><circle className="brand-egg-yolk" cx="24" cy="27" r="7"/><path d="M15 16c2-3.1 4.2-5 6.3-5" fill="none" stroke="var(--cream)" strokeLinecap="round" strokeWidth="2.4" opacity=".85"/></svg>
  </span>;
}

export function EggCarton({ count, onEmpty }: { count: number; onEmpty?: () => void }) {
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));
  const cartons = Math.max(1, Math.min(4, Math.ceil(safeCount / 12)));
  const shown = Math.min(safeCount, cartons * 12);
  return <div className="carton-wrap" aria-label={`${safeCount} eggs available`}>
    {Array.from({ length: cartons }, (_, carton) => <div className="egg-carton egg-wobble" key={carton} aria-hidden="true">
      <div className="egg-carton-slots">{Array.from({ length: 12 }, (_, slot) => {
        const index = carton * 12 + slot;
        const filled = index < shown;
        return <span className={`carton-slot ${filled ? 'filled' : ''}`} key={slot} style={{ animationDelay: `${Math.min(index * 35, 700)}ms` }}>
          {filled ? <svg viewBox="0 0 24 30"><path d="M12 2C6.8 2 2.8 10.8 2.8 17.5a9.2 9.2 0 0 0 18.4 0C21.2 10.8 17.2 2 12 2Z"/><path d="M8 10c1-2 2-3 3-3"/></svg> : <span className="empty-slot"/>}
        </span>;
      })}</div>
      <div className="carton-front"/>
    </div>)}
    {safeCount > shown && <span className="carton-overflow">+{safeCount - shown}</span>}
    {safeCount === 0 && <button className="carton-empty-cta" onClick={onEmpty} disabled={!onEmpty}>Request a fresh batch <span aria-hidden="true">→</span></button>}
  </div>;
}

export function EggProgress({ value, label = 'Share used' }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const circumference = 264;
  return <div className="egg-progress" role="img" aria-label={`${label}: ${pct}%`}>
    <svg viewBox="0 0 100 120" aria-hidden="true"><path className="egg-progress-track" d="M50 5C27 5 9 42 9 72a41 41 0 0 0 82 0C91 42 73 5 50 5Z"/><path className="egg-progress-value" d="M50 5C27 5 9 42 9 72a41 41 0 0 0 82 0C91 42 73 5 50 5Z" pathLength={circumference} strokeDasharray={`${pct * circumference / 100} ${circumference}`} /></svg>
    <span className="egg-progress-label"><strong>{pct}%</strong><small>{label}</small></span>
  </div>;
}

export function CrackedEgg({ className = '' }: { className?: string }) {
  return <svg className={`cracked-egg ${className}`} viewBox="0 0 100 100" role="img" aria-label="An empty egg shell"><path d="M50 8c-20 0-36 29-36 53a36 36 0 0 0 72 0C86 37 70 8 50 8Z" fill="var(--cream)" stroke="var(--line)" strokeWidth="4"/><path d="m32 49 9 7 7-8 9 8 9-8 5 8" fill="none" stroke="var(--olive)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4"/><path d="m46 56 4 10-7 7 11 2 5 10" fill="none" stroke="var(--olive)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4"/></svg>;
}

export function SunnyEgg({ size = 44 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"><path d="M31 10c-6 0-8 5-13 7-6 3-10 9-9 17 1 11 12 19 26 18 13-1 22-8 21-19-1-9-8-18-17-19-3-1-5-4-8-4Z" fill="var(--cream)" stroke="var(--line)" strokeWidth="2.5"/><circle cx="33" cy="33" r="11" fill="var(--yolk)"/><circle cx="29" cy="29" r="3" fill="var(--yolk-soft)"/><path d="m49 11 2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" fill="var(--cream)"/></svg>;
}

export function ChickenMascot({ size = 72 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true"><path d="M22 20c-1-7 5-10 9-4 3-8 10-7 11 1 7-4 12 2 8 8 12 5 17 16 14 27-4 13-17 19-30 15C18 63 12 50 16 37c1-7 4-12 9-15l-3-2Z" fill="var(--cream)" stroke="var(--line)" strokeWidth="3"/><path d="M30 18c-4-7 1-12 5-5 4-8 10-6 8 2 6-4 10 1 5 6" fill="var(--yolk)"/><circle cx="33" cy="38" r="2.3" fill="var(--espresso)"/><circle cx="49" cy="38" r="2.3" fill="var(--espresso)"/><path d="m35 45 7 5 7-5-7-2-7 2Z" fill="var(--yolk)"/><path d="M25 65v7m25-7v7" stroke="var(--forest)" strokeLinecap="round" strokeWidth="3"/></svg>;
}
