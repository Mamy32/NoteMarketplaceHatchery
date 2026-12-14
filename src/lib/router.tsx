'use client';

import { useEffect, useSyncExternalStore, type AnchorHTMLAttributes, type ReactNode } from 'react';

export interface Route {
  path: string;
  query: URLSearchParams;
}

const SERVER_ROUTE: Route = { path: '/', query: new URLSearchParams() };

function readLocation(): string {
  if (typeof window === 'undefined') return '/';
  if (window.location.hash.startsWith('#/')) return window.location.hash.slice(1);
  return (window.location.pathname || '/') + window.location.search;
}

let cached = { raw: '', route: SERVER_ROUTE };

function snapshot(): Route {
  if (typeof window === 'undefined') return SERVER_ROUTE;
  const raw = readLocation();
  if (raw !== cached.raw) {
    const [path, qs = ''] = raw.split('?');
    cached = { raw, route: { path: path || '/', query: new URLSearchParams(qs) } };
  }
  return cached.route;
}

function getServerSnapshot(): Route {
  return SERVER_ROUTE;
}

function subscribe(cb: () => void) {
  window.addEventListener('popstate', cb);
  return () => window.removeEventListener('popstate', cb);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot, getServerSnapshot);
}

export function navigate(to: string) {
  const url = to.startsWith('/') ? to : '/' + to;
  window.history.pushState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** Update the URL without adding a history entry (used for live filters). */
export function replaceRoute(to: string) {
  const url = to.startsWith('/') ? to : '/' + to;
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function buildQuery(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) sp.set(k, v);
  });
  const s = sp.toString();
  return s ? '?' + s : '';
}

export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  children: ReactNode;
}

export function Link({ to, children, onClick, ...rest }: LinkProps) {
  const href = to.startsWith('/') ? to : '/' + to;
  return (
    <a
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          rest.target === '_blank'
        ) {
          return;
        }
        e.preventDefault();
        navigate(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function Redirect({ to }: { to: string }) {
  useEffect(() => {
    replaceRoute(to);
  }, [to]);
  return null;
}
