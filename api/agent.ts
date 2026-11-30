import { neon } from '@neondatabase/serverless';

export const config = {
  runtime: 'edge',
};

const DEFAULT_ZOOM_LINK = 'https://zoom.us/j/79375528411';
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = rateLimitMap.get(ip);
  if (!rec || now > rec.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + 60000 });
    return false;
  }
  if (rec.count >= 20) return true;
  rec.count += 1;
  return false;
}

function cleanStr(val: unknown, maxLen = 1500): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function maskPhone(phone: string): string {
  if (!phone || phone === 'Not Provided' || phone.length < 4) return 'Not Provided';
  return `******${phone.slice(-4)}`; }  function buildCalLink(title: string, details: string, isoStart?: string): string { let start = isoStart ? new Date(isoStart) : new Date(Date.now() + 86400000); if (isNaN(start.getTime())) start = new Date(Date.now() + 86400000); const end = new Date(start.getTime() + 1800000); const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'; return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${fmt(start)}/${fmt(end)}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(DEFAULT_ZOOM_LINK)}`;
}

async function callAppsScript(url: string, payload: Record<string, string>): Promise<string> {
  if (!url) return 'Webhook URL Missing';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return 'AppsScript Error';
    const json = (await res.json().catch(() => ({}))) as { status?: string };
    return json.status || 'Synced';
  } catch {
    return 'AppsScript Network Error';
  }
}

async function sendWhatsApp(token: string, phoneId: string, to: string, body: string): Promise<string> {
  if (!token || !phoneId || !to) return 'WhatsApp Skipped';
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
    });
    if (res.ok) return 'WhatsApp Sent';

    const errJson = (await res.json().catch(() => ({}))) as { error?: { code?: number } };
    const tplRes = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: { name: 'hello_world', language: { code: 'en_US' } },
      }),
    });
    if (tplRes.ok) return 'WhatsApp Template Sent';
    return errJson.error?.code ? `WhatsApp Err(${errJson.error.code})` : 'WhatsApp Window Closed';
  } catch {
    return 'WhatsApp Error';
  }
}

export default async function handler(req: Request) {
  const env = ((globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env) || {};
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Apex-Client, ngrok-skip-browser-warning',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method === 'GET') {
    return new Response(JSON.stringify({ status: 'ApexDesk AI Backend Online (Web + Email + WhatsApp + Telegram + Zoom + Sheets + Calendar)' }), { status: 200, headers });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ output: 'Method Not Allowed' }), { status: 405, headers });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (isRateLimited(ip)) {
    return new Response(JSON.stringify({ output: 'Too many requests. Please wait 1 minute.', reply: 'Too many requests. Please wait 1 minute.' }), { status: 429, headers });
  }

  try {
    const GROQ_API_KEY = env.GROQ_API_KEY || '';
    const DATABASE_URL = env.DATABASE_URL || '';
    const SHEETDB_API_URL = env.SHEETDB_API_URL || '';
    const GOOGLE_CALENDAR_WEBHOOK_URL = env.GOOGLE_CALENDAR_WEBHOOK_URL || '';
    const TELEGRAM_BOT_TOKEN = env.TELEGRAM_BOT_TOKEN || '';
    const TELEGRAM_CHAT_ID = env.TELEGRAM_CHAT_ID || '';
    const WHATSAPP_TOKEN = env.WHATSAPP_TOKEN || '';
    const WHATSAPP_PHONE_ID = env.WHATSAPP_PHONE_ID || '';
    const ADMIN_WHATSAPP = env.ADMIN_WHATSAPP_NUMBER || '918555892883';

    const data = (await req.json()) as Record<string, unknown>;
    const tgMsg = data.message as { chat?: { id?: number | string }; text?: string; from?: { first_name?: string; last_name?: string } } | undefined;
    const isTg = Boolean(tgMsg && typeof tgMsg === 'object' && tgMsg.chat?.id && tgMsg.text);
    const tgChatId = isTg && tgMsg?.chat?.id ? String(tgMsg.chat.id) : '';
    const tgName = isTg ? [tgMsg?.from?.first_name, tgMsg?.from?.last_name].filter(Boolean).join(' ') : '';

    const userMessage = cleanStr(isTg ? tgMsg?.text : data.message || data.chatInput || data.prompt, 1500);
    const formEmail = cleanStr(data.email || data.client_email, 150);
    const formName = cleanStr(data.name || data.client_name || tgName, 100);
    const formPhone = cleanStr(data.phone || data.client_phone, 25);

    const sendTg = async (chatId: string, text: string) => {
      if (!TELEGRAM_BOT_TOKEN || !chatId) return;
      await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text }), }); };  if (!userMessage) { return new Response(JSON.stringify({ output: 'Please enter a message.', reply: 'Please enter a message.' }), { status: 200, headers }); }  const greetCheck = userMessage.toLowerCase().replace(/[^a-z\s]/g, '').trim(); if (['hi', 'hello', 'hey', 'hii', 'namaste', 'start', 'good morning', 'good afternoon', 'good evening'].includes(greetCheck)) { const welcome = 'Welcome to ApexDesk AI! Ask me to send Emails, WhatsApp, or Telegram messages (individually or all together), place/track orders, schedule Google Calendar & Zoom meetings, view booking history, or escalate priority support.'; if (isTg) await sendTg(tgChatId, welcome); return new Response(JSON.stringify({ output: welcome, reply: welcome, status: 'greeting', ok: true }), { status: 200, headers }); }  if (!GROQ_API_KEY) { return new Response(JSON.stringify({ output: 'GROQ_API_KEY missing.', reply: 'GROQ_API_KEY missing.' }), { status: 200, headers }); }  let model = 'llama-3.1-8b-instant'; const mRes = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${GROQ_API_KEY}` } });
    if (mRes.ok) {
      const mJson = (await mRes.json()) as { data?: Array<{ id: string }> };
      const found = (mJson.data || []).map((m) => m.id).find((id) => (id.includes('llama') || id.includes('qwen') || id.includes('gemma')) && !id.includes('whisper') && !id.includes('guard') && !id.includes('tts') && !id.includes('vision'));
      if (found) model = found;
    }

    const istNow = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', 'T') + '+05:30';
    const systemPrompt = `You are ApexDesk AI, designed, architected, and built by Sai Uday (Somidi Sai Uday). Current IST: ${istNow}. Default Zoom Link: ${DEFAULT_ZOOM_LINK}.
IDENTITY: If asked who designed/built you, credit Sai Uday (Somidi Sai Uday). If asked about Sai Uday, answer naturally and warmly highlighting his AI and Full-Stack engineering expertise.
ACTIONS (Return JSON only):
- "SEND_MESSAGE": User asks to write/draft AND send/forward a message/
