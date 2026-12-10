'use client';

import React, { useEffect, useRef } from 'react';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { Analytics } from '@vercel/analytics/next';
import { firebaseConfig } from '../lib/firebase';

const GA_ID = firebaseConfig?.measurementId || 'G-QEDYFV1K5R';
const SESSION_KEY = 'mnp_site_visit_tracked';
const INTERNAL_PREFIXES = [
  '/dashboard', '/students', '/fees', '/attendance', '/results', '/idcards',
  '/admitcards', '/timetable', '/classes', '/teachers', '/reports', '/qrscanner',
  '/settings', '/users', '/transport', '/website-cms', '/school-status',
  '/complaints', '/notices', '/profile', '/forgot-password', '/signup'
];

export default function SiteAnalytics() {
  const pathname = usePathname();
  const lastPathRef = useRef('');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const trackRoute = (rawPath) => {
      const clean = String(rawPath || window.location.pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
      if (lastPathRef.current === clean) return;
      lastPathRef.current = clean;

      // 1. Send page_view to Google Analytics 4
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'page_view', {
          page_path: clean,
          page_location: window.location.href,
          page_title: document.title,
        });
      }

      // 2. Record visit/pageview in school Firestore stats for public pages only
      const isInternal = INTERNAL_PREFIXES.some(p => clean === p || clean.startsWith(`${p}/`));
      if (isInternal) return;

      let isNewSession = false;
      try {
        if (!sessionStorage.getItem(SESSION_KEY)) {
          sessionStorage.setItem(SESSION_KEY, '1');
          isNewSession = true;
        }
      } catch (_) {}

      fetch('/api/site-visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: clean, newSession: isNewSession }),
        keepalive: true,
      }).catch(() => {});
    };

    trackRoute(window.location.pathname || pathname);

    // Also listen for custom pushState / replaceState SPA navigations (used by store.js)
    const origPush = window.history.pushState;
    const origReplace = window.history.replaceState;
    const onPop = () => trackRoute(window.location.pathname);

    window.history.pushState = function (...args) {
      origPush.apply(this, args);
      trackRoute(window.location.pathname);
    };
    window.history.replaceState = function (...args) {
      origReplace.apply(this, args);
      trackRoute(window.location.pathname);
    };
    window.addEventListener('popstate', onPop);

    return () => {
      window.history.pushState = origPush;
      window.history.replaceState = origReplace;
      window.removeEventListener('popstate', onPop);
    };
  }, [pathname]);

  return (
    <>
      {GA_ID && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('js', new Date());
              gtag('config', '${GA_ID}', { send_page_view: true });
            `}
          </Script>
        </>
      )}
      <Analytics />
    </>
  );
}
