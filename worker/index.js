export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const corsHeaders = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
      });

    try {
      if (url.pathname === "/api/config" && request.method === "GET") {
        const rows = await sbSelect(env, "platform_config?id=eq.1&select=*");
        return json(rows[0] || {});
      }

      if (url.pathname === "/api/orders" && request.method === "POST") {
        const body = await request.json();
        const receiveAmt = Number(body.receive_amount || 0);
        const senderAccount = String(body.sender_account || "").trim();
        const receiverAccount = String(body.receiver_account || "").trim();

        if (!receiveAmt || senderAccount.length < 4 || receiverAccount.length < 4) {
          return json({ error: "يرجى إدخال مبلغ صحيح وبيانات المرسل والمستلم" }, 400);
        }

        const rpcResult = await sbRpc(env, "create_exchange_order_atomic", {
          p_direction: String(body.direction || "cash_to_instapay"),
          p_wallet_provider: String(body.wallet_provider || "vodafone"),
          p_send_method: String(body.send_method || ""),
          p_receive_method: String(body.receive_method || ""),
          p_receive_amount: receiveAmt,
          p_sender_account: senderAccount,
          p_receiver_account: receiverAccount
        });

        const order = Array.isArray(rpcResult) ? rpcResult[0]?.order || rpcResult[0] : rpcResult?.order || rpcResult;
        if (order && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
          const msg =
            `🔔 *طلب تحويل جديد — إنستا كاش*\n` +
            `• رقم الطلب: \`${order.order_code}\`\n` +
            `• المسار: ${order.send_method} ➔ ${order.receive_method}\n` +
            `• المبلغ المُرسل: *${order.send_amount}* ج.م\n` +
            `• المبلغ الصافي: *${order.receive_amount}* ج.م\n` +
            `• رقم/حساب الاستقبال: \`${order.target_account}\`\n` +
            `• من: \`${order.sender_account}\`\n` +
            `• إلى: \`${order.receiver_account}\``;
          ctx.waitUntil(sendTelegramAlert(env, msg));
        }

        return json({ order }, 201);
      }

      if (url.pathname === "/api/orders/lookup" && request.method === "GET") {
        const codesParam = (url.searchParams.get("codes") || "").trim();
        if (!codesParam) return json({ orders: [] });
        const codes = codesParam
          .split(",")
          .map(c => c.trim())
          .filter(c => /^IC-\d{6}$/.test(c));
        if (codes.length === 0) return json({ orders: [] });
        const inList = codes.map(c => `"${c}"`).join(",");
        const rows = await sbSelect(
          env,
          `exchange_orders?order_code=in.(${encodeURIComponent(inList)})&order=created_at.desc&select=order_code,send_method,receive_method,send_amount,receive_amount,target_account,receiver_account,status,admin_note,created_at`
        );
        return json({ orders: rows });
      }

      if (url.pathname === "/api/admin/login" && request.method === "POST") {
        const { username, password } = await request.json();
        if (username === env.ADMIN_USER && password === env.ADMIN_PASS) {
          const token = await signSession(env.SESSION_SECRET, username);
          return json({ token });
        }
        return json({ error: "بيانات الدخول غير صحيحة" }, 401);
      }

      if (url.pathname.startsWith("/api/admin/")) {
        const auth = request.headers.get("Authorization") || "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        const valid = await verifySession(env.SESSION_SECRET, token);
        if (!valid) return json({ error: "غير مصرح" }, 401);

        if (url.pathname === "/api/admin/config" && request.method === "PUT") {
          const body = await request.json();
          const updated = await sbPatch(env, "platform_config?id=eq.1", {
            site_open: Boolean(body.site_open),
            work_hours: String(body.work_hours || ""),
            vodafone_wallet: String(body.vodafone_wallet || ""),
            etisalat_wallet: String(body.etisalat_wallet || ""),
            orange_wallet: String(body.orange_wallet || ""),
            instapay_ipa: String(body.instapay_ipa || ""),
            whatsapp_number: String(body.whatsapp_number || ""),
            per_mille_cash_to_insta: Number(body.per_mille_cash_to_insta ?? 20),
            per_mille_insta_to_cash: Number(body.per_mille_insta_to_cash ?? 20),
            updated_at: new Date().toISOString()
          });
          return json({ config: updated[0] });
        }

        if (url.pathname === "/api/admin/wallets" && request.method === "GET") {
          const rows = await sbSelect(env, "wallet_pools?order=id.asc&select=*");
          return json({ wallets: rows });
        }

        if (url.pathname === "/api/admin/wallets" && request.method === "POST") {
          const body = await request.json();
          const inserted = await sbInsert(env, "wallet_pools", {
            provider: String(body.provider || "vodafone"),
            account_value: String(body.account_value || "").trim(),
            daily_limit: Number(body.daily_limit || 60000),
            used_today: 0,
            is_active: true
          });
          return json({ wallet: inserted[0] }, 201);
        }

        if (url.pathname === "/api/admin/orders" && request.method === "GET") {
          const rows = await sbSelect(env, "exchange_orders?order=created_at.desc&limit=50&select=*");
          return json({ orders: rows });
        }

        const match = url.pathname.match(/^\/api\/admin\/orders\/(\d+)$/);
        if (match && request.method === "PATCH") {
          const id = Number(match[1]);
          const body = await request.json();
          const updated = await sbPatch(env, `exchange_orders?id=eq.${id}`, {
            status: String(body.status || "pending"),
            admin_note: body.admin_note ? String(body.admin_note) : null
          });
          return json({ order: updated[0] });
        }
      }

      return json({ error: "Not Found" }, 404);
    } catch (err) {
      const msg = String(err && err.message ? err.message : "");
      if (msg.includes("WALLET_LIMIT_REACHED")) {
        return json({ error: "عذراً، تم الوصول للحد اليومي للمحافظ المتاحة حالياً." }, 409);
      }
      if (msg.includes("SERVICE_CLOSED")) {
        return json({ error: "عذراً، الخدمة متوقفة حالياً." }, 400);
      }
      if (msg.includes("AMOUNT_OUT_OF_RANGE")) {
        return json({ error: "عذراً، المبلغ خارج الحدود المسموحة." }, 400);
      }
      return json(
        {
          error: "حدث خطأ في الخادم",
          detail: msg || "UNKNOWN_ERROR"
        },
        500
      );
    }
  }
};

function getBaseUrl(env) {
  const base = String(env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  if (!base) throw new Error("MISSING_SUPABASE_URL");
  return base;
}

async function sendTelegramAlert(env, text) {
  try {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text,
        parse_mode: "Markdown"
      })
    });
  } catch (_) {}
}

function sbHeaders(env, prefer = "") {
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!key) throw new Error("MISSING_SUPABASE_SERVICE_ROLE_KEY");
  const h = {
    "apikey": key,
    "Authorization": `Bearer ${key}`,
    "Content-Type": "application/json"
  };
  if (prefer) h["Prefer"] = prefer;
  return h;
}

async function sbSelect(env, query) {
  const res = await fetch(`${getBaseUrl(env)}/rest/v1/${query}`, {
    headers: sbHeaders(env)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `SELECT_ERROR_${res.status}`);
  }
  return data;
}

async function sbInsert(env, table, row) {
  const res = await fetch(`${getBaseUrl(env)}/rest/v1/${table}`, {
    method: "POST",
    headers: sbHeaders(env, "return=representation"),
    body: JSON.stringify(row)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `INSERT_ERROR_${res.status}`);
  }
  return data;
}

async function sbPatch(env, filterQuery, patch) {
  const res = await fetch(`${getBaseUrl(env)}/rest/v1/${filterQuery}`, {
    method: "PATCH",
    headers: sbHeaders(env, "return=representation"),
    body: JSON.stringify(patch)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `PATCH_ERROR_${res.status}`);
  }
  return data;
}

async function sbRpc(env, fnName, args) {
  const res = await fetch(`${getBaseUrl(env)}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: sbHeaders(env),
    body: JSON.stringify(args)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || data?.details || data?.hint || `RPC_ERROR_${res.status}`);
  }
  return data;
}

async function signSession(secret, user) {
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  const payload = btoa(JSON.stringify({ u: user, exp }));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const sig = btoa(String.fromCharCode(...new Uint8Array(sigBuf)));
  return `${payload}.${sig}`;
}

async function verifySession(secret, token) {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const sigBytes = Uint8Array.from(atob(sig), c => c.charCodeAt(0));
  const ok = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(payload));
  if (!ok) return false;
  const data = JSON.parse(atob(payload));
  return data.exp > Date.now();
}
