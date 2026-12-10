#!/bin/sh
# 由正式版 training/index.html 產生測試版 training/test/index.html。
# 兩頁程式完全相同；<base> 讓測試版沿用 training/ 底下的 JS、CSS 與圖片。
set -e
cd "$(dirname "$0")/.."
mkdir -p training/test
sed 's#<head>#<head><base href="../"><meta name="robots" content="noindex">#' training/index.html > training/test/index.html
grep -q '<base href="../">' training/test/index.html
echo "training/test/index.html 已更新"
