<?php
$conn = new mysqli("localhost", "root", "", "instacash_db");
$conn->set_charset("utf8mb4");

if (isset($_POST['update_settings'])) {
    $status = $_POST['site_status'];
    $rate = floatval($_POST['commission_rate']);
    $hours = $conn->real_escape_string($_POST['work_hours_text']);
    $conn->query("UPDATE settings SET site_status='$status', commission_rate=$rate, work_hours_text='$hours' WHERE id=1");
}

if (isset($_POST['update_order'])) {
    $order_id = intval($_POST['order_id']);
    $new_status = $_POST['status'];
    $conn->query("UPDATE orders SET status='$new_status' WHERE id=$order_id");
}

if (isset($_POST['add_wallet'])) {
    $provider = $_POST['provider'];
    $number = $conn->real_escape_string($_POST['wallet_number']);
    $conn->query("INSERT INTO wallets (provider, wallet_number) VALUES ('$provider', '$number')");
}

$settings = $conn->query("SELECT * FROM settings WHERE id=1")->fetch_assoc();
$orders = $conn->query("SELECT * FROM orders ORDER BY id DESC LIMIT 30");
$wallets = $conn->query("SELECT * FROM wallets");
?>
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <title>لوحة تحكم إنستا كاش</title>
    <style>
        body { font-family: Tahoma, Arial; background: #f4f6f9; padding: 20px; }
        .card { background: #fff; padding: 20px; border-radius: 10px; margin-bottom: 20px; box-shadow: 0 2px 5px rgba(0,0,0,0.05); }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { padding: 10px; border-bottom: 1px solid #ddd; text-align: right; }
        th { background: #4a154b; color: #fff; }
        .btn { padding: 6px 12px; border: none; border-radius: 5px; cursor: pointer; color: #fff; background: #4a154b; }
        input, select { padding: 8px; border: 1px solid #ccc; border-radius: 5px; }
    </style>
</head>
<body>
    <h2>⚙️ لوحة إدارة منصة إنستا كاش</h2>

    <div class="card">
        <h3>إعدادات النظام والعمولة</h3>
        <form method="POST">
            حالة الموقع:
            <select name="site_status">
                <option value="open" <?= $settings['site_status']=='open'?'selected':'' ?>>🟢 متاح للعمل</option>
                <option value="closed" <?= $settings['site_status']=='closed'?'selected':'' ?>>🔴 مغلق حالياً</option>
            </select>
            نسبة العمولة (%):
            <input type="number" step="0.1" name="commission_rate" value="<?= $settings['commission_rate'] ?>">
            رسالة المواعيد:
            <input type="text" name="work_hours_text" size="35" value="<?= $settings['work_hours_text'] ?>">
            <button type="submit" name="update_settings" class="btn">حفظ الإعدادات</button>
        </form>
    </div>

    <div class="card">
        <h3>📱 محافظ الاستقبال النشطة</h3>
        <form method="POST" style="margin-bottom:10px;">
            <select name="provider">
                <option value="vodafone">فودافون كاش</option>
                <option value="etisalat">اتصالات كاش</option>
                <option value="orange">أورنج كاش</option>
            </select>
            <input type="text" name="wallet_number" placeholder="رقم المحفظة الجديد" required>
            <button type="submit" name="add_wallet" class="btn">إضافة محفظة</button>
        </form>
        <table>
            <tr><th>الشبكة</th><th>الرقم</th><th>الحالة</th></tr>
            <?php while($w = $wallets->fetch_assoc()): ?>
            <tr>
                <td><?= strtoupper($w['provider']) ?></td>
                <td><b><?= $w['wallet_number'] ?></b></td>
                <td><?= $w['is_active'] ? 'نشط' : 'متوقف' ?></td>
            </tr>
            <?php endwhile; ?>
        </table>
    </div>

    <div class="card">
        <h3>📋 أحدث طلبات التحويل</h3>
        <table>
            <tr>
                <th>رقم الطلب</th><th>الوسيلة</th><th>المُرسل</th><th>الصافي</th><th>من رقم</th><th>حساب إنستاباي</th><th>الحالة</th><th>إجراء</th>
            </tr>
            <?php while($o = $orders->fetch_assoc()): ?>
            <tr>
                <td><b><?= $o['order_code'] ?></b></td>
                <td><?= $o['send_method'] ?></td>
                <td><?= $o['send_amount'] ?> ج.م</td>
                <td style="color:green;font-weight:bold;"><?= $o['receive_amount'] ?> ج.م</td>
                <td><?= $o['sender_phone'] ?></td>
                <td><?= $o['receiver_ipa'] ?></td>
                <td><?= $o['status'] ?></td>
                <td>
                    <form method="POST" style="display:inline;">
                        <input type="hidden" name="order_id" value="<?= $o['id'] ?>">
                        <select name="status">
                            <option value="pending" <?= $o['status']=='pending'?'selected':'' ?>>قيد المراجعة</option>
                            <option value="completed" <?= $o['status']=='completed'?'selected':'' ?>>مكتمل ✅</option>
                            <option value="rejected" <?= $o['status']=='rejected'?'selected':'' ?>>مرفوض ❌</option>
                        </select>
                        <button type="submit" name="update_order" class="btn">تحديث</button>
                    </form>
                </td>
            </tr>
            <?php endwhile; ?>
        </table>
    </div>
</body>
</html>
