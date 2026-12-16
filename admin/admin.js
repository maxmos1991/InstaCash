const API_BASE = window.INSTACASH_API_BASE || "https://instacash.abdelhaymohamed100.workers.dev";
let adminToken = sessionStorage.getItem("instacash_admin_token") || "";

function authHeaders() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
    };
}

async function loginAdmin() {
    if (!API_BASE) {
        alert("يرجى ضبط رابط API_BASE أولاً.");
        return;
    }
    const username = document.getElementById("loginUser").value.trim();
    const password = document.getElementById("loginPass").value;

    const res = await fetch(`${API_BASE}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
        alert(data.error || "بيانات الدخول غير صحيحة");
        return;
    }
    adminToken = data.token;
    sessionStorage.setItem("instacash_admin_token", adminToken);
    showDashboard();
}

async function showDashboard() {
    document.getElementById("loginCard").classList.add("hidden");
    document.getElementById("dashboard").classList.remove("hidden");
    await loadAdminData();
}

async function loadAdminData() {
    const cfgRes = await fetch(`${API_BASE}/api/config`);
    if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        document.getElementById("siteOpen").value = String(Boolean(cfg.site_open));
        document.getElementById("workHours").value = cfg.work_hours || "";
        document.getElementById("vodafoneWallet").value = cfg.vodafone_wallet || "";
        document.getElementById("etisalatWallet").value = cfg.etisalat_wallet || "";
        document.getElementById("orangeWallet").value = cfg.orange_wallet || "";
        document.getElementById("instapayIpa").value = cfg.instapay_ipa || "";
        document.getElementById("whatsappNumber").value = cfg.whatsapp_number || "";
        document.getElementById("perMilleCashToInsta").value = cfg.per_mille_cash_to_insta ?? 20;
        document.getElementById("perMilleInstaToCash").value = cfg.per_mille_insta_to_cash ?? 20;
    }

    const walRes = await fetch(`${API_BASE}/api/admin/wallets`, { headers: authHeaders() });
    if (walRes.ok) {
        const wData = await walRes.json();
        document.getElementById("walletsBody").innerHTML = (wData.wallets || []).map(w => {
            const rem = Number(w.daily_limit) - Number(w.used_today);
            return `
                <tr>
                    <td><b>${w.provider}</b></td>
                    <td><code>${w.account_value}</code></td>
                    <td>${Number(w.used_today).toLocaleString()} ج.م</td>
                    <td>${Number(w.daily_limit).toLocaleString()} ج.م</td>
                    <td style="color:#059669;font-weight:700;">${rem.toLocaleString()} ج.م</td>
                </tr>
            `;
        }).join("");
    }

    const ordRes = await fetch(`${API_BASE}/api/admin/orders`, { headers: authHeaders() });
    if (ordRes.ok) {
        const data = await ordRes.json();
        const tbody = document.getElementById("ordersBody");
        tbody.innerHTML = (data.orders || []).map(o => `
            <tr>
                <td><b>${o.order_code}</b></td>
                <td>${o.send_method} ➔ ${o.receive_method}</td>
                <td>${o.send_amount}</td>
                <td style="color:#059669;font-weight:700;">${o.receive_amount}</td>
                <td><code>${o.target_account}</code></td>
                <td><code>${o.sender_account}</code></td>
                <td><code>${o.receiver_account}</code></td>
                <td>
                    <select id="st-${o.id}">
                        <option value="pending" ${o.status === "pending" ? "selected" : ""}>قيد المراجعة</option>
                        <option value="completed" ${o.status === "completed" ? "selected" : ""}>مكتمل ✅</option>
                        <option value="rejected" ${o.status === "rejected" ? "selected" : ""}>مرفوض ❌</option>
                    </select>
                </td>
                <td><button class="btn btn-sm" onclick="updateOrderStatus(${o.id})">تحديث</button></td>
            </tr>
        `).join("");
    }
}

async function saveSettings() {
    const body = {
        site_open: document.getElementById("siteOpen").value === "true",
        work_hours: document.getElementById("workHours").value.trim(),
        vodafone_wallet: document.getElementById("vodafoneWallet").value.trim(),
        etisalat_wallet: document.getElementById("etisalatWallet").value.trim(),
        orange_wallet: document.getElementById("orangeWallet").value.trim(),
        instapay_ipa: document.getElementById("instapayIpa").value.trim(),
        whatsapp_number: document.getElementById("whatsappNumber").value.trim(),
        per_mille_cash_to_insta: Number(document.getElementById("perMilleCashToInsta").value),
        per_mille_insta_to_cash: Number(document.getElementById("perMilleInstaToCash").value)
    };

    const res = await fetch(`${API_BASE}/api/admin/config`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify(body)
    });
    if (res.ok) {
        alert("✅ تم حفظ الإعدادات بنجاح");
    } else {
        alert("⚠️ تعذر حفظ الإعدادات");
    }
}

async function addWalletAccount() {
    const provider = document.getElementById("newWalletProvider").value;
    const account_value = document.getElementById("newWalletValue").value.trim();
    const daily_limit = Number(document.getElementById("newWalletLimit").value || 60000);
    if (!account_value) {
        alert("⚠️ أدخل الرقم أو عنوان IPA أولاً.");
        return;
    }

    const res = await fetch(`${API_BASE}/api/admin/wallets`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ provider, account_value, daily_limit })
    });
    if (res.ok) {
        document.getElementById("newWalletValue").value = "";
        alert("✅ تمت إضافة حساب الاستقبال");
        loadAdminData();
    } else {
        alert("⚠️ تعذر إضافة الحساب");
    }
}

async function updateOrderStatus(id) {
    const status = document.getElementById(`st-${id}`).value;
    const res = await fetch(`${API_BASE}/api/admin/orders/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ status })
    });
    if (res.ok) {
        alert("✅ تم تحديث حالة الطلب");
        loadAdminData();
    } else {
        alert("⚠️ تعذر تحديث الحالة");
    }
}

if (adminToken) {
    showDashboard();
}
