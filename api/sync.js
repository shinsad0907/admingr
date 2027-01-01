// Vercel Serverless API: nhận dữ liệu duyệt bài từ phần mềm PyQt5 (POST) & trả cho web hiển thị (GET).
// Hỗ trợ lưu bền vững qua Upstash Redis (cài 1 click miễn phí trên Vercel Storage/Marketplace),
// tự động fallback bộ nhớ tạm nếu chưa gắn Redis.

const STORE_KEY = 'groupmod:latest:v1';
let memoryFallback = {
  updated_at: null,
  summary: { total: 0, approve: 0, fee: 0, reject: 0 },
  ai_schedule: { next_check_minutes: 10, scroll_strategy: 'normal', reason: 'Chưa có dữ liệu đồng bộ.' },
  live_status: { scanning: false, auto_scanning: false, auto_enabled: true, interval_minutes: 10, current_step: 'Sẵn sàng', next_run_at: null, groups: [], queue: [] },
  posts: [],
  old_posts: [],
  ledger: [],
  history: [],
};

async function redisGet() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return memoryFallback;
  const res = await fetch(`${url}/get/${encodeURIComponent(STORE_KEY)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return memoryFallback;
  const data = await res.json();
  if (!data || !data.result) return memoryFallback;
  let val = data.result;
  while (typeof val === 'string') {
    val = JSON.parse(val);
  }
  return val;
}

async function redisSet(payload) {
  memoryFallback = payload;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return false;
  const res = await fetch(`${url}/set/${encodeURIComponent(STORE_KEY)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'text/plain; charset=utf-8',
    },
    body: JSON.stringify(payload),
  });
  return res.ok;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    try {
      const data = await redisGet();
      return res.status(200).json(data);
    } catch (err) {
      return res.status(500).json({ error: String(err) });
    }
  }

  if (req.method === 'POST') {
    const secret = (process.env.SYNC_SECRET || '').trim();
    if (secret) {
      const auth = req.headers.authorization || '';
      if (auth !== `Bearer ${secret}`) {
        return res.status(401).json({ error: 'Sai SYNC_SECRET' });
      }
    }
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (body.status_only) {
        const cur = await redisGet();
        cur.live_status = body.live_status || cur.live_status || {};
        cur.updated_at = cur.updated_at || Date.now();
        const persisted = await redisSet(cur);
        return res.status(200).json({ ok: true, persisted, status_only: true });
      }
      const payload = {
        updated_at: Date.now(),
        summary: body.summary || { total: 0, approve: 0, fee: 0, reject: 0 },
        ai_schedule: body.ai_schedule || {},
        live_status: body.live_status || {},
        posts: Array.isArray(body.posts) ? body.posts : [],
        old_posts: Array.isArray(body.old_posts) ? body.old_posts : [],
        ledger: Array.isArray(body.ledger) ? body.ledger : [],
        history: Array.isArray(body.history) ? body.history : [],
      };
      const persisted = await redisSet(payload);
      return res.status(200).json({ ok: true, persisted, count: payload.posts.length });
    } catch (err) {
      return res.status(400).json({ error: String(err) });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
