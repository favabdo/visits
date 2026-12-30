# نشر Nile Track (visits) على سيرفر niletechno.com

الرابط النهائي: `https://niletechno.com/visits`
التطبيق يشتغل على PM2 باسم `visits` (زي Nile Chat) على بورت داخلي `5080`،
والـ reverse proxy بيودي `/visits` له.

## مرة واحدة على السيرفر (عبر SSH)

```bash
# 1) تنصيب أدوات البناء (لو مش موجودة)
#    Node >= 18 و git و curl
node -v && git --version && curl --version   # pm2 موجود من Nile Chat غالبًا

# 2) تحميل الكود من GitHub (جنب مجلد الشات)
cd /home/niletechno/public_html
git clone https://github.com/favabdo/visits.git visits
cd /home/niletechno/public_html/visits

# لو الريبو خاص (private) استخدم Deploy Key:
#   ssh-keygen -t ed25519 -C "visits-deploy" -f ~/.ssh/visits_deploy
#   cat ~/.ssh/visits_deploy.pub
#   أضف المفتاح في GitHub: repo > Settings > Deploy keys > Add deploy key (read only ok)
#   GIT_SSH_COMMAND='ssh -i ~/.ssh/visits_deploy' git clone git@github.com:favabdo/visits.git /home/niletechno/public_html/visits
#   وبعدين في المجلد: git remote set-url origin git@github.com:favabdo/visits.git
#   وأي git pull بعد كده: GIT_SSH_COMMAND='ssh -i ~/.ssh/visits_deploy' git pull
#   (أو اعمل ~/.ssh/config فيه Host github.com IdentityFile ~/.ssh/visits_deploy)

# 3) ملف البيئة (سري، مش على GitHub)
cp .env.example .env
nano .env
```

املأ في `.env`:

```
ConnectionStrings__Default=Server=nile-servers.com,1433;Database=ELREBAT;User Id=ELREBAT;Password=....;Encrypt=False;TrustServerCertificate=True;
Jwt__Key=<نص عشوائي طويل 32 حرف على الأقل>
PORT=5080
```

> استخدم بيانات حساب SQL اللي شغال فعلًا على السيرفر `nile-servers.com`.

```bash
# 4) التنصيب والتشغيل (بينصّب .NET SDK 10 في ~/.dotnet لو مش موجود)
chmod +x run.sh deploy.sh start.sh
./run.sh
```

`./run.sh` يعيد نفس الخطوات في أي وقت: يبني الواجهة بمسار `/visits/`،
يعمل publish للـ API، يعيد تحميل `visits` على PM2، ويختبر `/api/health`.

## ربط الدومين (reverse proxy)

`run.sh` (لو اشتغل root أو بـ sudo) ينسخ إعداد جاهز من `server/deploy/`:

- **Nginx:** `/etc/nginx/snippets/visits-locations.conf`
- **Apache:** `/etc/apache2/conf-available/visits.conf`

أضف سطر واحد داخل الـ vhost الموجود بتاع `niletechno.com`:

- Nginx: `include /etc/nginx/snippets/visits-locations.conf;` ثم
  `sudo nginx -t && sudo systemctl reload nginx`
- Apache: `sudo a2enconf visits` ثم
  `sudo apachectl configtest && sudo systemctl reload apache2`

لو لسه فيه `Location /visits` أو `ProxyPass` قديم للـ visits، شيله عشان التعارض.

## النشر التلقائي (اختياري، مرة واحدة)

ينفع تسيب السيرفر يسحب أي كوميت جديد لوحده ويعمل rebuild، ويرجع لآخر نسخة شغالة لو حصلت مشكلة:

```bash
cd /home/niletechno/public_html/visits
chmod +x auto-deploy.sh
./auto-deploy.sh --install
```

- cron بيشغل `auto-deploy.sh` كل دقيقتين (كـ root).
- فيه كوميت جديد على `main`: يعمل `git reset` + `./run.sh` + اختبار `/api/health`.
- البناء أو الـ health فشل: يرجع لآخر كوميت شغال (`last-good`) ويعيد build له، ويتجاهل الكوميت الفاشل لحد ما يجي غيره.
- اللوج: `tail -f logs/auto-deploy.log`
- للإيقاف: `crontab -e` وشيل سطر `auto-deploy.sh`.

> ملاحظة: الواجهة لا تعمل build إلا على السيرفر، فأي تعديل محلي لازم يتعمل له commit و push الأول.

## أي تحديث بعد كده

كل التغييرات تجي من GitHub فقط:

```bash
cd /home/niletechno/public_html/visits
./deploy.sh        # = git pull --ff-only ثم ./run.sh
```

أو خطوة بخطوة:

```bash
git pull --ff-only
./run.sh
```

## أوامر مفيدة

```bash
pm2 status                 # حالة visits و nilechat
pm2 logs visits            # اللوجز
pm2 restart visits         # إعادة تشغيل
curl -s http://127.0.0.1:5080/api/health   # اختبار مباشر بدون البروكسي
curl -sI https://niletechno.com/visits/    # اختبار من الخارج
```

## ملاحظات

- الداتابيز: الجدولين `dbo.SV_Users` و `dbo.SV_Entries` بيتعملوا تلقائيًا أول تشغيل.
- أول دخول: `admin` / `Admin@123` (غيّر كلمة المرور من صفحة المستخدمين).
- `server/openssl.cnf` مستخدم تلقائيًا في `start.sh` عشان SQL Server القديم.
- PM2 بيعمل `pm2 save` وبيسجّل نفسه ليقوم مع السيرفر (زي Nile Chat).
