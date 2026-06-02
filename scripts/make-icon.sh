#!/usr/bin/env bash
# 从 assets/icon.svg 生成 macOS 应用图标 assets/build/icon.icns。
# 仅依赖 macOS 自带工具：qlmanage（渲染 SVG）、sips（缩放）、iconutil（打包）。
# 若渲染失败则跳过（electron-builder 会回退到默认图标），不阻断打包。
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SVG="$ROOT/assets/icon.svg"
OUT="$ROOT/assets/build"
PNG="$OUT/icon-1024.png"
ICONSET="$OUT/icon.iconset"

mkdir -p "$OUT"

echo "→ 渲染 SVG 到 PNG ..."
rm -f "$PNG"
qlmanage -t -s 1024 -o "$OUT" "$SVG" >/dev/null 2>&1 || true
# qlmanage 输出名为 icon.svg.png
if [ -f "$OUT/icon.svg.png" ]; then
  mv "$OUT/icon.svg.png" "$PNG"
fi

if [ ! -f "$PNG" ]; then
  echo "⚠️  无法渲染图标（缺少 QuickLook SVG 支持），将使用默认图标。"
  exit 0
fi

echo "→ 生成 iconset ..."
rm -rf "$ICONSET"
mkdir -p "$ICONSET"
for size in 16 32 64 128 256 512; do
  sips -z $size $size "$PNG" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
  d=$((size*2))
  sips -z $d $d "$PNG" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
done

echo "→ 打包 icns ..."
iconutil -c icns "$ICONSET" -o "$OUT/icon.icns"
rm -rf "$ICONSET"
echo "✅ 图标已生成: $OUT/icon.icns"
