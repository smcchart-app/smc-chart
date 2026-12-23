#!/bin/bash
# يولّد كل صور الأيقونة من ملفات SVG. محتاج ImageMagick (magick).
set -e
cd "$(dirname "$0")"
RES=../res
magick full.svg -resize 512x512 -depth 8 -strip /tmp/icon-full.png
magick fg.svg -resize 432x432 -depth 8 -strip /tmp/icon-fg.png
for pair in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  d=${pair%%:*}; m=${pair##*:}
  L=$(python3 -c "print(int(48*$m))"); F=$(python3 -c "print(int(108*$m))")
  magick /tmp/icon-full.png -resize ${L}x${L} -strip $RES/mipmap-$d/ic_launcher.png
  C=$((L/2))
  magick /tmp/icon-full.png -resize ${L}x${L} -alpha set \( -size ${L}x${L} xc:black -fill white -draw "circle $C,$C $C,1" \) -alpha off -compose CopyOpacity -composite -strip $RES/mipmap-$d/ic_launcher_round.png
  magick /tmp/icon-fg.png -resize ${F}x${F} -strip $RES/mipmap-$d/ic_launcher_foreground.png
done
magick fg.svg -resize 512x512 -depth 8 -strip $RES/drawable-nodpi/splash_logo.png
echo "icons done"
