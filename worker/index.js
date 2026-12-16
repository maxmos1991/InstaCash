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
            `• المسار: ${order.send_method} ➔ ${order.receive_method}\n` + `• المبلغ المُرسل: *${order.send_amount}* ج.م\n` +
            `• المبلغ الصافي: *${order.receive_amount}* ج.م\n` + `• رقم/حساب الاستقبال: \`${order.target_account}\`\n` + `• من: \`${order.sender_account}\`\n` + `• إلى: \`${order.receiver_account}\``; ctx.waitUntil(sendTelegramAlert(env, msg)); }  return json({ order }, 201); }  if (url.pathname === "/api/orders/lookup" && request.method === "GET") { const codesParam = (url.searchParams.get("codes") \vert{}\vert{} "").trim(); if (!codesParam) return json({ orders: [] }); const codes = codesParam .split(",") .map(c => c.trim()) .filter(c => /^IC-\d{6}$/.test(c)); if (codes.length === 0) return json({ orders: [] }); const inList = codes.map(c => `"${c}"`).join(",");
        const rows = await sbSelect(
          env,
          `exchange_orders?order_