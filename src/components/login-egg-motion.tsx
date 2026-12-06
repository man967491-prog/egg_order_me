import type { RefObject } from 'react';

export default function LoginEggMotion({ motionRef }: { motionRef: RefObject<HTMLDivElement | null> }) {
  return <div ref={motionRef} className="login-eggs" aria-hidden="true">
    <svg className="floating-egg egg-one" viewBox="0 0 80 100"><path className="egg-shell" d="M40 5C22 5 9 35 9 59a31 31 0 0 0 62 0C71 35 58 5 40 5Z"/><path className="egg-glint" d="M27 25c3-5 6-8 10-9"/></svg>
    <svg className="floating-egg egg-two" viewBox="0 0 80 100"><path className="egg-shell egg-shell-olive" d="M40 5C22 5 9 35 9 59a31 31 0 0 0 62 0C71 35 58 5 40 5Z"/></svg>
    <svg className="floating-egg egg-three" viewBox="0 0 100 100"><path className="egg-shell" d="M50 8c-20 0-36 29-36 53a36 36 0 0 0 72 0C86 37 70 8 50 8Z"/><path className="egg-crack" d="m29 45 10 8 8-10 9 9 9-8 7 8m-20 1-6 12 8 5-4 13"/></svg>
    <svg className="floating-egg egg-four" viewBox="0 0 100 100"><path className="egg-shell" d="M50 10c-18 0-34 25-34 48a34 34 0 0 0 68 0C84 35 68 10 50 10Z"/><circle className="egg-yolk" cx="50" cy="56" r="16"/><circle className="egg-yolk-glint" cx="44" cy="50" r="4"/></svg>
    <svg className="floating-egg egg-five" viewBox="0 0 80 100"><path className="egg-shell egg-shell-olive" d="M40 5C22 5 9 35 9 59a31 31 0 0 0 62 0C71 35 58 5 40 5Z"/><path className="egg-glint" d="M27 25c3-5 6-8 10-9"/></svg>
    <svg className="floating-egg egg-six" viewBox="0 0 100 100"><path className="egg-shell" d="M50 10c-18 0-34 25-34 48a34 34 0 0 0 68 0C84 35 68 10 50 10Z"/><circle className="egg-yolk" cx="50" cy="56" r="16"/></svg>
  </div>;
}
