#!/bin/sh
# 🚀 نشر سريع لخادم التراخيص على أي خادم VPS (Debian/Ubuntu)
# الاستخدام: sudo sh deploy.sh
set -e

echo "───────────────────────────────────────────────"
echo "🛡️  نشر خادم تراخيص HRMS"
echo "───────────────────────────────────────────────"

# 1) Node.js 22 (إن لم يكن مثبتاً)
if ! command -v node >/dev/null 2>&1; then
    echo "[1/5] تثبيت Node.js 22..."
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y nodejs
else
    echo "[1/5] Node.js موجود: $(node -v)"
fi

# 2) التبعيات
echo "[2/5] تثبيت التبعيات..."
npm install --production

# 3) المفاتيح (مرة واحدة)
if [ ! -f data/private.pem ]; then
    echo "[3/5] توليد مفاتيح التوقيع..."
    node genkeys.js
else
    echo "[3/5] المفاتيح موجودة مسبقاً"
fi

# 4) خدمة systemd (تعمل تلقائياً مع السيرفر + إعادة تشغيل تلقائية)
echo "[4/5] إعداد خدمة systemd..."
cat > /etc/systemd/system/hrms-license.service << EOF
[Unit]
Description=HRMS License Server
After=network.target

[Service]
Type=simple
WorkingDirectory=$(pwd)
ExecStart=$(command -v node) server.js
Restart=always
RestartSec=5
Environment=PORT=4000
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable hrms-license >/dev/null 2>&1
systemctl restart hrms-license

# 5) الجدار الناري
echo "[5/5] فتح المنفذ 4000..."
ufw allow 4000/tcp >/dev/null 2>&1 || true

echo ""
echo "───────────────────────────────────────────────"
echo "✅ الخادم يعمل!"
echo "   الصحة: http://$(hostname -I | awk '{print $1}'):4000/api/v1/health"
echo "   المفاتيح: $(pwd)/data/  (احفظ admin_key.txt في مكان آمن)"
echo ""
echo "📌 الخطوة التالية المهمة: ضع الخادم خلف HTTPS"
echo "   (Caddy أو nginx) — راجع README.md القسم: النشر"
echo "───────────────────────────────────────────────"
