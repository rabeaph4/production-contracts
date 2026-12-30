#!/bin/bash
cd "$(dirname "$0")"
echo "========================================================"
echo "  نظام إدارة عقود الإنتاج"
echo "========================================================"
if [ ! -d "node_modules" ]; then
  echo "تثبيت الحزم المطلوبة لأول مرة، قد يستغرق دقيقة..."
  npm install
fi
echo "تشغيل البرنامج..."
( sleep 2 && open http://localhost:5050 2>/dev/null || xdg-open http://localhost:5050 2>/dev/null ) &
npm start
