@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   نظام إدارة عقود الإنتاج
echo ========================================================
if not exist "node_modules" (
    echo تثبيت الحزم المطلوبة لأول مرة، قد يستغرق دقيقة...
    call npm install
    if errorlevel 1 (
        echo.
        echo حدث خطأ أثناء التثبيت. تأكد أن Node.js مثبت بشكل صحيح.
        pause
        exit /b 1
    )
)
echo تشغيل البرنامج...
echo سيفتح المتصفح تلقائيًا خلال ثوانٍ...
start "" http://localhost:5050
call npm start
pause
