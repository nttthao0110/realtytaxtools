// Vercel serverless function — adds an email to the Kit (ConvertKit) form and reports the real result.
// The browser calls /api/subscribe on our own site, so it can see whether the signup worked.
// Optional: set KIT_API_KEY (Kit → Settings → Developer → API key, v3) in Vercel for the official API.

const FORM_ID = '9521295';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const origin = req.headers.origin || req.headers.referer || '';
  const allowed = /^https:\/\/(www\.)?realtytaxtools\.com(\/|$)/.test(origin) || /^http:\/\/localhost(:\d+)?(\/|$)/.test(origin);
  if (!allowed) return res.status(403).json({ ok: false, error: 'Forbidden' });

  const email = String((req.body && req.body.email) || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    return res.status(400).json({ ok: false, error: 'invalid_email' });
  }

  try {
    let r, data = null;
    const apiKey = process.env.KIT_API_KEY;
    if (apiKey) {
      // Official Kit v3 API
      r = await fetch(`https://api.convertkit.com/v3/forms/${FORM_ID}/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ api_key: apiKey, email }),
      });
      try { data = await r.json(); } catch (_) {}
      if (r.ok && data && data.subscription) return res.status(200).json({ ok: true });
    } else {
      // Same request Kit's own embedded form sends
      r = await fetch(`https://app.convertkit.com/forms/${FORM_ID}/subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ email_address: email }).toString(),
      });
      try { data = await r.json(); } catch (_) {}
      const failed = !r.ok || (data && (data.status === 'failed' || data.errors));
      if (!failed) return res.status(200).json({ ok: true });
    }
    console.error('Kit signup failed', r && r.status, JSON.stringify(data || {}).slice(0, 300));
    return res.status(502).json({ ok: false, error: 'kit_rejected' });
  } catch (e) {
    console.error('Kit signup error', e && e.message);
    return res.status(502).json({ ok: false, error: 'kit_unreachable' });
  }
}
