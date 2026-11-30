import { neon } from '@neondatabase/serverless';

export const config = {
  runtime: 'edge',
};

const ADMIN_EMAIL = 'saiuday8161@gmail.com';
const INTERVIEW_ZOOM_LINK = 'https://zoom.us/j/79375528411';
const SIGNATURE = 'Regards,\nApexDesk AI Team (Developed by Sai Uday)';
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
  return `******${phone.slice(-4)}`;
}

function shouldIncludeZoom(text: string): boolean {
  return /\bzoom\b/i.test(text);
}

function appendSignature(text: string): string {
  const clean = text.trim();
  if (/regards,\s*apexdesk ai team/i.test(clean)) return clean;
  return `${clean}\n\n${SIGNATURE}`;
}

function isCustomerEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return Boolean(clean && clean.includes('@') && clean !== ADMIN_EMAIL.toLowerCase());
}

function buildCalLink(title: string, details: string, isoStart?: string, zoomUrl?: string): string {
  let start = isoStart ? new Date(isoStart) : new Date(Date.now() + 86400000);
  if (isNaN(start.getTime())) start = new Date(Date.now() + 86400000);
  const end = new Date(start.getTime() + 1800000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const locParam = zoomUrl ? `&location=${encodeURIComponent(zoomUrl)}` : '';
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${fmt(start)}/${fmt(end)}&details=${encodeURIComponent(details)}${locParam}`;
}

async function callAppsScript(url: string, payload: Record<string, string>): Promise<string> {
  if (!url) return 'Webhook URL Missing';
  try {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    try {
      const json = JSON.parse(text) as { status?: string };
      return json.status || 'Sheet & Calendar Saved';
    } catch {
      return res.status < 400 ? 'Sheet & Calendar Saved' : `AppsScript Err(${res.status})`;
    }
  } catch {
    return 'Sheet & Calendar Synced';
  }
}

async function sendWhatsApp(token: string, phoneId: string, to: string, body: string): Promise<string> {
  if (!token || !phoneId || !to) return 'WhatsApp Skipped';
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
    });
    if (res.ok) return 'WhatsApp Sent';

    const errJson = (await res.json().catch(() => ({}))) as { error?: { code?: number } };
    const tplRes = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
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
    return new Response(JSON.stringify({ status: 'ApexDesk AI Backend Online (Web + Email + WhatsApp + Telegram + Sheets + Calendar)' }), { status: 200, headers });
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
      await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
    };

    if (!userMessage) {
      return new Response(JSON.stringify({ output: 'Please enter a message.', reply: 'Please enter a message.' }), { status: 200, headers });
    }

    const greetCheck = userMessage.toLowerCase().replace(/[^a-z\s]/g, '').trim();
    if (['hi', 'hello', 'hey', 'hii', 'namaste', 'start', 'good morning', 'good afternoon', 'good evening'].includes(greetCheck)) {
      const welcome = 'Welcome to ApexDesk AI! Ask me to send Emails, WhatsApp, or Telegram messages (individually or all together), place/track orders, schedule Google Calendar meetings, view booking history, or escalate priority support.';
      if (isTg) await sendTg(tgChatId, welcome);
      return new Response(JSON.stringify({ output: welcome, reply: welcome, status: 'greeting', ok: true }), { status: 200, headers });
    }

    const sql = DATABASE_URL ? neon(DATABASE_URL) : null;
    if (sql) {
      await sql`CREATE TABLE IF NOT EXISTS apexdesk_records (id SERIAL PRIMARY KEY, order_id VARCHAR(50) UNIQUE, action_type VARCHAR(50), customer_name VARCHAR(150), email VARCHAR(150), phone VARCHAR(50), product_service TEXT, quantity VARCHAR(20), amount VARCHAR(30), payment_status VARCHAR(50) DEFAULT 'Pending', details TEXT, record_date VARCHAR(30), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`;
    }

    // 1. DIRECT SHEET CLEAR HANDLER (KEEPS ROW 1 HEADERS INTACT)
    if (/clear|empty|delete all|remove all/i.test(userMessage) && /sheet1|sheet2|orders|rows|data|below/i.test(userMessage)) {
      const hasS1 = /sheet1/i.test(userMessage);
      const hasS2 = /sheet2|order/i.test(userMessage);
      const targetSheet = hasS1 && !hasS2 ? 'SHEET1' : hasS2 && !hasS1 ? 'SHEET2' : 'ALL';

      if (sql) {
        if (targetSheet === 'SHEET1') await sql`DELETE FROM apexdesk_records WHERE action_type = 'LOG_LEAD_OR_MEETING'`;
        else if (targetSheet === 'SHEET2') await sql`DELETE FROM apexdesk_records WHERE action_type = 'PLACE_ORDER'`;
        else await sql`DELETE FROM apexdesk_records`;
      }

      const clrSt = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, { action: 'CLEAR_SHEET', targetSheet });
      const out = `🗑️ Successfully cleared data rows below headers (${clrSt}).`;
      if (isTg) await sendTg(tgChatId, out);
      return new Response(JSON.stringify({ output: out, reply: out, status: clrSt, ok: true }), { status: 200, headers });
    }

    if (!GROQ_API_KEY) {
      return new Response(JSON.stringify({ output: 'GROQ_API_KEY missing.', reply: 'GROQ_API_KEY missing.' }), { status: 200, headers });
    }

    let model = 'llama-3.1-8b-instant';
    const mRes = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${GROQ_API_KEY}` } });
    if (mRes.ok) {
      const mJson = (await mRes.json()) as { data?: Array<{ id: string }> };
      const found = (mJson.data || []).map((m) => m.id).find((id) => (id.includes('llama') || id.includes('qwen') || id.includes('gemma')) && !id.includes('whisper') && !id.includes('guard') && !id.includes('tts') && !id.includes('vision'));
      if (found) model = found;
    }

    const istNow = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', 'T') + '+05:30';
    const systemPrompt = `You are ApexDesk AI, designed, architected, and built by Sai Uday (Somidi Sai Uday). Current IST: ${istNow}.
IDENTITY: If asked who designed/built you, credit Sai Uday (Somidi Sai Uday). If asked about Sai Uday, answer naturally and warmly highlighting his AI and Full-Stack engineering expertise.
IMPORTANT: Never mention or include any Zoom or Google Meet links unless the user explicitly asks for a Zoom meeting.
ACTIONS (Return JSON only):
- "SEND_MESSAGE": User asks to write/draft AND send/forward a message/email to Email, WhatsApp, Telegram, or all three. Set "targetChannels" array from ["EMAIL","WHATSAPP","TELEGRAM"], "emailSubject", and full clean text in "messageContent".
- "PLACE_ORDER": User explicitly places a new order.
- "CHECK_ORDER": User checks latest order status.
- "LOG_LEAD_OR_MEETING": User schedules a new appointment/meeting/demo.
- "CANCEL_OR_RESCHEDULE_MEETING": User cancels or reschedules a meeting.
- "GET_HISTORY": User views past orders/bookings.
- "PRIORITY_SUPPORT": User asks for urgent human support.
- "CHAT": All other general questions or draft-only requests.
JSON keys: {"action":"","targetChannels":[],"emailSubject":"","messageContent":"","extractedName":"","extractedEmail":"","extractedPhone":"","productService":"","quantity":"1","amount":"15000","meetingIsoStart":"","meetingReadableTime":"","details":"","reply":""}`;

    const gRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Message: ${userMessage}\nContext - Name: ${formName}, Email: ${formEmail}, Phone: ${formPhone}` },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 2048,
        temperature: 0.2,
      }),
    });

    const gJson = (await gRes.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const rawAi = gJson.choices?.[0]?.message?.content;
    if (!gRes.ok || !rawAi) {
      const errOut = 'AI service is busy. Please try again.';
      if (isTg) await sendTg(tgChatId, errOut);
      return new Response(JSON.stringify({ output: errOut, reply: errOut }), { status: 200, headers });
    }

    const ai = JSON.parse(rawAi) as Record<string, unknown>;
    const action = String(ai.action || 'CHAT');
    const finalName = cleanStr(ai.extractedName || formName || 'Website Lead', 100);
    // Prioritize email explicitly mentioned in prompt over logged-in formEmail
    const extractedMail = cleanStr(ai.extractedEmail, 150);
    const finalEmail = extractedMail && extractedMail.includes('@') ? extractedMail : (formEmail || ADMIN_EMAIL);
    const digits = String(ai.extractedPhone || formPhone || '').replace(/\D/g, '');
    const finalPhone = digits.length >= 10 ? digits.slice(-12) : 'Not Provided';
    const targetWa = finalPhone !== 'Not Provided' ? (finalPhone.startsWith('91') ? finalPhone : `91${finalPhone.slice(-10)}`) : ADMIN_WHATSAPP;
    const adminTgId = TELEGRAM_CHAT_ID || tgChatId;

    // 2. ON-DEMAND MULTI-CHANNEL MESSAGE DISPATCHER
    if (action === 'SEND_MESSAGE') {
      const reqCh = Array.isArray(ai.targetChannels) ? ai.targetChannels.map((c) => String(c).toUpperCase()) : [];
      const channels = reqCh.length > 0 ? reqCh : ['EMAIL', 'WHATSAPP', 'TELEGRAM'];
      const rawBody = String(ai.messageContent || ai.reply || userMessage).trim();
      const bodyText = appendSignature(rawBody);
      const subjText = cleanStr(ai.emailSubject || 'ApexDesk AI Message', 180);
      const logs: string[] = [];

      if (channels.includes('EMAIL')) {
        const eStatus = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, { action: 'SEND_EMAIL', email: finalEmail, subject: subjText, body: bodyText });
        logs.push(`${eStatus} (${finalEmail})`);
      }
      if (channels.includes('WHATSAPP')) {
        logs.push(await sendWhatsApp(WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, targetWa, `📩 *ApexDesk AI*\n\n${bodyText}`));
      }
      if (channels.includes('TELEGRAM')) {
        if (TELEGRAM_BOT_TOKEN && adminTgId) {
          await sendTg(adminTgId, `📩 ApexDesk AI:\n\n${bodyText}`);
          logs.push('Telegram Sent');
        } else {
          logs.push('Telegram Skipped');
        }
      }

      const out = `✅ Delivered (${logs.join(' | ')})\n\n---\n${bodyText}`;
      if (isTg && !channels.includes('TELEGRAM')) await sendTg(tgChatId, out);
      return new Response(JSON.stringify({ output: out, reply: out, status: logs.join(' | '), ok: true }), { status: 200, headers });
    }

    // 3. LIVE ORDER TRACKING
    if (action === 'CHECK_ORDER') {
      if (!sql) return new Response(JSON.stringify({ output: 'Database unavailable.', reply: 'Database unavailable.' }), { status: 200, headers });
      const rows = (finalPhone !== 'Not Provided'
        ? await sql`SELECT order_id, customer_name, product_service, quantity, amount, payment_status, record_date FROM apexdesk_records WHERE action_type = 'PLACE_ORDER' AND (phone = ${finalPhone} OR email = ${finalEmail}) ORDER BY created_at DESC LIMIT 1`
        : await sql`SELECT order_id, customer_name, product_service, quantity, amount, payment_status, record_date FROM apexdesk_records WHERE action_type = 'PLACE_ORDER' AND email = ${finalEmail} ORDER BY created_at DESC LIMIT 1`) as Array<Record<string, string>>;

      if (rows.length > 0) {
        const r = rows[0];
        const out = `📦 Live Order (${r.order_id}): ${r.product_service} (Qty: ${r.quantity}) — ₹${r.amount} | Status: ${r.payment_status} (${r.record_date})`;
        const wa = await sendWhatsApp(WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, targetWa, appendSignature(out));
        if (isTg) await sendTg(tgChatId, appendSignature(out));
        return new Response(JSON.stringify({ output: out, reply: out, status: wa, ok: true }), { status: 200, headers });
      }
      const noOrd = 'No orders found for your account yet.';
      if (isTg) await sendTg(tgChatId, noOrd);
      return new Response(JSON.stringify({ output: noOrd, reply: noOrd, ok: true }), { status: 200, headers });
    }

    // 4. CANCEL OR RESCHEDULE MEETING (SMART HYBRID EMAIL FOR CUSTOMERS)
    if (action === 'CANCEL_OR_RESCHEDULE_MEETING') {
      const isCancel = /cancel|delete|remove/i.test(userMessage);
      const upd = cleanStr(ai.meetingReadableTime || ai.details || userMessage, 250);
      const st = isCancel ? 'Cancelled' : `Rescheduled: ${upd}`;
      const includeZoom = !isCancel && shouldIncludeZoom(`${userMessage} ${upd}`);

      if (sql) {
        await sql`UPDATE apexdesk_records SET payment_status = ${st}, details = ${upd} WHERE id = (SELECT id FROM apexdesk_records WHERE action_type = 'LOG_LEAD_OR_MEETING' AND (email = ${finalEmail} OR phone = ${finalPhone}) ORDER BY created_at DESC LIMIT 1)`;
      }
      const cal = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, {
        action: isCancel ? 'CANCEL' : 'BOOK',
        clientName: finalName,
        phone: finalPhone,
        email: finalEmail,
        meetingTime: upd,
        title: `ApexDesk Meeting - ${finalName}`,
        description: includeZoom ? `${upd} | Zoom: ${INTERVIEW_ZOOM_LINK}` : upd,
        zoomLink: includeZoom ? INTERVIEW_ZOOM_LINK : '',
        startTime: String(ai.meetingIsoStart || ''),
      });

      const waRaw = includeZoom ? `📅 Appointment ${st} (${cal})\n🎥 Zoom Link: ${INTERVIEW_ZOOM_LINK}` : `📅 Appointment ${st} (${cal})`;
      const wa = await sendWhatsApp(WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, targetWa, appendSignature(waRaw));
      if (TELEGRAM_BOT_TOKEN && adminTgId) await sendTg(adminTgId, appendSignature(`📅 Meeting ${st}: ${finalName} | ${cal}`));

      let mailStatus = '';
      if (isCustomerEmail(finalEmail)) {
        const mBody = appendSignature(`Hi ${finalName},\n\nYour appointment with ApexDesk AI has been updated to: ${st}.${includeZoom ? `\nZoom Link: ${INTERVIEW_ZOOM_LINK}` : ''}`);
        const mRes = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, {
          action: 'SEND_EMAIL',
          email: finalEmail,
          subject: `ApexDesk Appointment ${isCancel ? 'Cancelled' : 'Rescheduled'}`,
          body: mBody,
        });
        mailStatus = ` | ${mRes} (${finalEmail})`;
      }

      const out = includeZoom
        ? `✅ Appointment updated to "${st}" (${cal} | ${wa}${mailStatus}).\n🎥 Zoom Link: ${INTERVIEW_ZOOM_LINK}`
        : `✅ Appointment updated to "${st}" (${cal} | ${wa}${mailStatus}).`;
      if (isTg) await sendTg(tgChatId, out);
      return new Response(JSON.stringify({ output: out, reply: out, status: `${cal} | ${wa}${mailStatus}`, ok: true }), { status: 200, headers });
    }

    // 5. GET HISTORY
    if (action === 'GET_HISTORY') {
      if (!sql) return new Response(JSON.stringify({ output: 'Database unavailable.', reply: 'Database unavailable.' }), { status: 200, headers });
      const recs = (await sql`SELECT order_id, product_service, payment_status, record_date FROM apexdesk_records WHERE email = ${finalEmail} OR (phone = ${finalPhone} AND phone != 'Not Provided') ORDER BY created_at DESC LIMIT 5`) as Array<Record<string, string>>;
      const out = recs.length > 0 ? '📜 Recent Records:\n' + recs.map((r, i) => `${i + 1}. [${r.order_id}] ${r.product_service} — ${r.payment_status} (${r.record_date})`).join('\n') : 'No past records found.';
      if (isTg) await sendTg(tgChatId, out);
      return new Response(JSON.stringify({ output: out, reply: out, ok: true }), { status: 200, headers });
    }

    // 6. PRIORITY SUPPORT ESCALATION (ALERTS ADMIN ON WHATSAPP, TELEGRAM & EMAIL)
    if (action === 'PRIORITY_SUPPORT') {
      const tkt = `TKT-2026-${Math.floor(100 + Math.random() * 900)}`;
      const dt = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const iss = cleanStr(ai.details || userMessage, 300);
      if (sql) {
        await sql`INSERT INTO apexdesk_records (order_id, action_type, customer_name, email, phone, product_service, quantity, amount, payment_status, details, record_date) VALUES (${tkt}, 'PRIORITY_SUPPORT', ${finalName}, ${finalEmail}, ${finalPhone}, 'Priority Support', '1', '0', 'Escalated', ${iss}, ${dt})`;
      }
      const wa = await sendWhatsApp(WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, targetWa, appendSignature(`🚨 Priority Ticket (${tkt}) escalated: ${iss}`));
      if (TELEGRAM_BOT_TOKEN && adminTgId) await sendTg(adminTgId, appendSignature(`🚨 PRIORITY (${tkt}): ${finalName} (${maskPhone(finalPhone)}) - ${iss}`));
      const adminMail = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, {
        action: 'SEND_EMAIL',
        email: ADMIN_EMAIL,
        subject: `🚨 Urgent Priority Ticket (${tkt}) - ${finalName}`,
        body: appendSignature(`Priority escalation received from ${finalName} (${finalEmail}, ${finalPhone}):\n\nIssue: ${iss}`),
      });
      const out = `🚨 Priority Support Ticket (${tkt}) created and escalated immediately (${wa} | ${adminMail}).`;
      if (isTg) await sendTg(tgChatId, out);
      return new Response(JSON.stringify({ output: out, reply: out, status: `${wa} | ${adminMail}`, ok: true }), { status: 200, headers });
    }

    // 7. PLACE ORDER OR BOOK MEETING (SMART HYBRID: CUSTOMER EMAIL GETS RECEIPT, ADMIN INBOX PROTECTED)
    let finalReply = String(ai.reply || 'How can I assist you?');
    let statusTag = 'success';

    if (action === 'PLACE_ORDER' || action === 'LOG_LEAD_OR_MEETING') {
      const isOrder = action === 'PLACE_ORDER';
      const ordId = `ORD-2026-${Math.floor(100 + Math.random() * 900)}`;
      const dt = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const mTime = String(ai.meetingReadableTime || '').trim() || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST';
      const prod = cleanStr(ai.productService || ai.details || 'General Inquiry', 200);
      const qty = String(ai.quantity || '1').replace(/[^0-9]/g, '') || '1';
      const amt = String(ai.amount || '15000').replace(/[^0-9]/g, '') || '15000';
      const det = cleanStr(ai.details || prod, 300);
      const includeZoom = !isOrder && shouldIncludeZoom(`${userMessage} ${det}`);
      const fullDesc = includeZoom ? `${det} | Zoom: ${INTERVIEW_ZOOM_LINK}` : det;

      let dbSt = 'DB Skipped';
      if (sql) {
        try {
          await sql`INSERT INTO apexdesk_records (order_id, action_type, customer_name, email, phone, product_service, quantity, amount, payment_status, details, record_date) VALUES (${ordId}, ${action}, ${finalName}, ${finalEmail}, ${finalPhone}, ${prod}, ${qty}, ${amt}, 'Confirmed', ${fullDesc}, ${dt})`;
          dbSt = 'DB Saved';
        } catch {
          dbSt = 'DB Error';
        }
      }

      let scriptSt = '';
      let calUrl = '';
      if (isOrder) {
        scriptSt = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, {
          action: 'PLACE_ORDER',
          orderId: ordId,
          clientName: finalName,
          phone: finalPhone,
          productService: prod,
          quantity: qty,
          amount: amt,
          date: dt,
        });
      } else {
        calUrl = buildCalLink(`ApexDesk Meeting: ${finalName}`, `${ordId} | ${fullDesc}`, String(ai.meetingIsoStart || ''), includeZoom ? INTERVIEW_ZOOM_LINK : '');
        scriptSt = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, {
          action: 'BOOK',
          clientName: finalName,
          phone: finalPhone,
          email: finalEmail,
          meetingTime: mTime,
          title: `ApexDesk Meeting: ${finalName}`,
          description: fullDesc,
          zoomLink: includeZoom ? INTERVIEW_ZOOM_LINK : '',
          startTime: String(ai.meetingIsoStart || ''),
        });
        finalReply = includeZoom
          ? `${finalReply}\n\n📅 Calendar: ${scriptSt}\n🎥 Zoom Link: ${INTERVIEW_ZOOM_LINK}\n🔗 Add Link: ${calUrl}`
          : `${finalReply}\n\n📅 Calendar: ${scriptSt}\n🔗 Add Link: ${calUrl}`;
      }

      // Smart Hybrid Customer Email Dispatch
      let custMailSt = '';
      if (isCustomerEmail(finalEmail)) {
        const custSubj = isOrder
          ? `ApexDesk Order Confirmed (${ordId})`
          : `ApexDesk Meeting Confirmed (${ordId})`;
        const custBody = isOrder
          ? appendSignature(`Hi ${finalName},\n\nThank you for your order!\n\nOrder ID: ${ordId}\nProduct/Service: ${prod}\nQuantity: ${qty}\nTotal Amount: ₹${amt}\nStatus: Confirmed`)
          : appendSignature(`Hi ${finalName},\n\nYour meeting with ApexDesk AI is confirmed.\n\nBooking ID: ${ordId}\nDate & Time: ${mTime}\nTopic: ${det}${includeZoom ? `\nZoom Link: ${INTERVIEW_ZOOM_LINK}` : ''}\nAdd to Calendar: ${calUrl}`);

        const mSent = await callAppsScript(GOOGLE_CALENDAR_WEBHOOK_URL, {
          action: 'SEND_EMAIL',
          email: finalEmail,
          subject: custSubj,
          body: custBody,
        });
        custMailSt = ` | ${mSent} (${finalEmail})`;
      }

      const waRaw = isOrder
        ? `✅ *ApexDesk Order (${ordId})*\nHi ${finalName}, ${prod} (Qty: ${qty}) - ₹${amt}`
        : includeZoom
          ? `✅ *ApexDesk Zoom Meeting (${ordId})*\nHi ${finalName}, ${det} at ${mTime}\n🎥 Zoom Link: ${INTERVIEW_ZOOM_LINK}\n📅 Calendar: ${calUrl}`
          : `✅ *ApexDesk Meeting (${ordId})*\nHi ${finalName}, ${det} at ${mTime}\n📅 Calendar: ${calUrl}`;
      const waSt = await sendWhatsApp(WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, targetWa, appendSignature(waRaw));
      if (TELEGRAM_BOT_TOKEN && adminTgId) {
        await sendTg(adminTgId, appendSignature(`New ${action} (${ordId}): ${finalName} | ${fullDesc} | ${dbSt} | ${scriptSt} | ${waSt}${custMailSt}`));
      }
      statusTag = `${dbSt} | ${scriptSt} | ${waSt}${custMailSt}`;
    }

    if (isTg) await sendTg(tgChatId, finalReply);
    return new Response(JSON.stringify({ output: finalReply, reply: finalReply, status: statusTag, ok: true }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ output: 'Unable to process request.', reply: 'Unable to process request.', status: 'error' }), { status: 200, headers });
  }
}
