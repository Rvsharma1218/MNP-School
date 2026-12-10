import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '../../../lib/firebaseAdmin';

const BOT_RE = /(bot|crawl|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegram|headless|lighthouse|vercel|pingdom|uptimerobot)/i;

const IGNORED_PREFIXES = [
  '/dashboard', '/students', '/fees', '/attendance', '/results', '/idcards',
  '/admitcards', '/timetable', '/classes', '/teachers', '/reports', '/qrscanner',
  '/settings', '/users', '/transport', '/website-cms', '/school-status',
  '/complaints', '/notices', '/profile', '/forgot-password', '/signup', '/api'
];

const PAGE_LABELS = {
  home: 'Home',
  admissions: 'Admissions',
  'check-result': 'Check Result',
  results: 'Results',
  'admit-card': 'Admit Card',
  download: 'App Download',
  about: 'About School',
  academics: 'Academics',
  gallery: 'Gallery',
  contact: 'Contact',
  signin: 'Login Portal',
  other: 'Other Pages'
};

function getIstDateKey(offsetDays = 0) {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000 - offsetDays * 86400000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function getDayLabel(offsetDays) {
  if (offsetDays === 0) return 'Today';
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000 - offsetDays * 86400000;
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(istMs).getUTCDay()];
}

function normalizePageKey(rawPath) {
  const clean = String(rawPath || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (IGNORED_PREFIXES.some(p => clean === p || clean.startsWith(`${p}/`))) return null;
  if (clean === '/') return 'home';
  const seg = clean.replace(/^\//, '').split('/')[0].toLowerCase();
  return PAGE_LABELS[seg] ? seg : 'other';
}

export async function GET() {
  try {
    const db = getAdminDb();
    const snap = await db.collection('schoolDirectory').doc('site_analytics').get();
    const data = snap.exists ? snap.data() || {} : {};
    const daily = data.daily && typeof data.daily === 'object' ? data.daily : {};
    const pages = data.pages && typeof data.pages === 'object' ? data.pages : {};

    const todayKey = getIstDateKey(0);
    const yesterdayKey = getIstDateKey(1);
    const todayStats = daily[todayKey] || {};
    const yesterdayStats = daily[yesterdayKey] || {};

    let last7DaysVisits = 0;
    let last7DaysPageViews = 0;
    const last7DaysSeries = [];

    for (let offset = 6; offset >= 0; offset--) {
      const date = getIstDateKey(offset);
      const entry = daily[date] || {};
      const visits = Number(entry.visits || 0);
      const pageViews = Number(entry.pageViews || 0);
      last7DaysVisits += visits;
      last7DaysPageViews += pageViews;
      last7DaysSeries.push({ date, label: getDayLabel(offset), visits, pageViews });
    }

    const topPages = Object.entries(pages)
      .map(([page, count]) => ({
        page,
        label: PAGE_LABELS[page] || page,
        count: Number(count || 0),
      }))
      .filter(p => p.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return NextResponse.json(
      {
        success: true,
        totalVisits: Number(data.totalVisits || 0),
        totalPageViews: Number(data.totalPageViews || 0),
        todayKey,
        todayVisits: Number(todayStats.visits || 0),
        todayPageViews: Number(todayStats.pageViews || 0),
        yesterdayVisits: Number(yesterdayStats.visits || 0),
        yesterdayPageViews: Number(yesterdayStats.pageViews || 0),
        last7DaysVisits,
        last7DaysPageViews,
        last7DaysSeries,
        topPages,
        lastVisitAt: data.lastVisitAt || null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[site-visits GET]:', err);
    return NextResponse.json({ success: false, error: 'Failed to load site visits.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const ua = request.headers.get('user-agent') || '';
    if (!ua || BOT_RE.test(ua)) {
      return NextResponse.json({ ok: true, skipped: 'bot' });
    }

    let body = {};
    try {
      body = await request.json();
    } catch (_) {}

    const pageKey = normalizePageKey(body.path);
    if (!pageKey) {
      return NextResponse.json({ ok: true, skipped: 'internal' });
    }

    const todayKey = getIstDateKey(0);
    const isNewSession = body.newSession === true;

    const payload = {
      totalPageViews: FieldValue.increment(1),
      daily: {
        [todayKey]: {
          pageViews: FieldValue.increment(1),
          ...(isNewSession ? { visits: FieldValue.increment(1) } : {}),
        },
      },
      pages: {
        [pageKey]: FieldValue.increment(1),
      },
      lastVisitAt: new Date().toISOString(),
    };
    if (isNewSession) {
      payload.totalVisits = FieldValue.increment(1);
    }

    const db = getAdminDb();
    await db.collection('schoolDirectory').doc('site_analytics').set(payload, { merge: true });
    return NextResponse.json({ ok: true, todayKey, pageKey, newSession: isNewSession });
  } catch (err) {
    console.error('[site-visits POST]:', err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
