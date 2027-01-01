// Vercel Serverless API: hàng đợi lệnh từ Web (Phê duyệt / Từ chối / Lưu Ghi chú) gửi về phần mềm PyQt5.

const CMD_KEY = 'groupmod:commands:v1';
const STORE_KEY = 'groupmod:latest:v1';
let memoryQueue = [];

function redisCfg() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

async function loadQueue() {
  const cfg = redisCfg();
  if (!cfg) return memoryQueue;
  const res = await fetch(`${cfg.url}/get/${encodeURIComponent(CMD_KEY)}`, {
    headers: { Authorization: `Bearer ${cfg.token}` },
  });
  if (!res.ok) return [];
  const data = await res.json();
  if (!data || !data.result) return [];
  let val = data.result;
  while (typeof val === 'string') val = JSON.parse(val);
  return Array.isArray(val) ? val : [];
}

async function saveQueue(list) {
  memoryQueue = list;
  const cfg = redisCfg();
  if (!cfg) return false;
  const res = await fetch(`${cfg.url}/set/${encodeURIComponent(CMD_KEY)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'text/plain; charset=utf-8',
    },
    body: JSON.stringify(list),
  });
  return res.ok;
}

async function updateLatestPostNote(postId, feeStatus, note) {
  const cfg = redisCfg();
  if (!cfg || !postId) return;
  try {
    const r = await fetch(`${cfg.url}/get/${encodeURIComponent(STORE_KEY)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    if (!r.ok) return;
    const d = await r.json();
    if (!d || !d.result) return;
    let store = d.result;
    while (typeof store === 'string') store = JSON.parse(store);
    if (!store || typeof store !== 'object') return;

    let touchedPost = null;
    for (const p of store.posts || []) {
      if (p.id === postId) {
        p.fee_status = feeStatus;
        p.note = note;
        touchedPost = p;
      }
    }
    store.ledger = Array.isArray(store.ledger) ? store.ledger : [];
    const idx = store.ledger.findIndex((x) => x.id === postId);
    if (idx >= 0) {
      store.ledger[idx].fee_status = feeStatus;
      store.ledger[idx].note = note;
    } else if (touchedPost && (touchedPost.decision === 'fee' || (note || '').trim())) {
      store.ledger.push({
        id: touchedPost.id,
        group_name: touchedPost.group_name,
        group_url: touchedPost.group_url,
        author: touchedPost.author,
        author_url: touchedPost.author_url,
        post_url: touchedPost.post_url,
        decision: touchedPost.decision,
        fee_status: feeStatus,
        note,
      });
    }
    store.updated_at = Date.now();

    await fetch(`${cfg.url}/set/${encodeURIComponent(STORE_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: JSON.stringify(store),
    });
  } catch {}
}

async function clearBoardInRedis() {
  const cfg = redisCfg();
  if (!cfg) return;
  try {
    const r = await fetch(`${cfg.url}/get/${encodeURIComponent(STORE_KEY)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    if (!r.ok) return;
    const d = await r.json();
    if (!d || !d.result) return;
    let store = d.result;
    while (typeof store === 'string') store = JSON.parse(store);
    if (!store || typeof store !== 'object') return;
    store.posts = [];
    store.old_posts = [];
    store.summary = { total: 0, approve: 0, fee: 0, reject: 0 };
    store.updated_at = Date.now();
    await fetch(`${cfg.url}/set/${encodeURIComponent(STORE_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: JSON.stringify(store),
    });
  } catch {}
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const secret = (process.env.SYNC_SECRET || '').trim();
  const checkAuth = () => {
    if (!secret) return true;
    return (req.headers.authorization || '') === `Bearer ${secret}`;
  };

  // Phần mềm PyQt5 gọi GET /api/command?pop=1 để lấy và xóa lệnh chờ thực thi
  if (req.method === 'GET') {
    if (!checkAuth()) return res.status(401).json({ error: 'Unauthorized' });
    try {
      const list = await loadQueue();
      if (req.query && req.query.pop === '1' && list.length > 0) {
        await saveQueue([]);
      }
      return res.status(200).json({ ok: true, commands: list });
    } catch (err) {
      return res.status(500).json({ error: String(err) });
    }
  }

  // Web gọi POST /api/command khi người dùng bấm Phê duyệt / Từ chối / Lưu Note
  if (req.method === 'POST') {
    if (!checkAuth()) return res.status(401).json({ error: 'Sai mã bảo mật (SYNC_SECRET)' });
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const list = await loadQueue();
      list.push({
        id: 'cmd_' + Date.now() + '_' + Math.random().toString(16).slice(2, 6),
        created_at: Date.now(),
        type: body.type, // 'approve' | 'decline' | 'note' | 'clear_board' | 'scan_now' | 'scan_groups' | 'toggle_auto'
        post_id: body.post_id || '',
        group_ids: Array.isArray(body.group_ids) ? body.group_ids : [],
        auto_enabled: body.auto_enabled,
        group_url: body.group_url || '',
        queue: body.queue || 'Bài viết đang chờ',
        author: body.author || '',
        content: body.content || '',
        fee_status: body.fee_status || '',
        note: body.note || '',
      });
      await saveQueue(list.slice(-30));
      if (body.type === 'note' && body.post_id) {
        await updateLatestPostNote(body.post_id, body.fee_status || '', body.note || '');
      } else if (body.type === 'clear_board') {
        await clearBoardInRedis();
      }
      return res.status(200).json({ ok: true, queued: list.length });
    } catch (err) {
      return res.status(400).json({ error: String(err) });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
