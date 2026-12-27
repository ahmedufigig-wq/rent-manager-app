# إدارة الإيجارات — تطبيق الويب والهاتف

- `www/` : واجهة التطبيق (HTML/CSS/JS). لوحة المطور (`admin.html`) **غير موجودة هنا عمداً**، وتُستضاف بشكل منفصل.
- `capacitor.config.json` : إعدادات تحويل الواجهة إلى تطبيق Android.
- `.github/workflows/build-apk.yml` : يبني ملف APK تلقائياً عند كل رفع إلى `main`.

## تنزيل الـ APK
1. افتح تبويب **Actions** في المستودع.
2. اختر آخر تشغيل ناجح لـ **Build APK**.
3. من قسم **Artifacts** نزّل `rent-manager-debug-apk`.

هذا APK للتجربة. للنشر على Google Play يلزم توقيع الإصدار بمفتاح خاص.
