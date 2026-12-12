# image de test du scanner : petit QR (10 % de la largeur) au centre d'une image 1280×960 → /tmp/qr.y4m
# (vidéo Y4M écrite directement en Python : plus besoin d'installer ffmpeg sur les machines de test)
import qrcode
from PIL import Image
q = qrcode.make('SPD:oq1:123456').convert('RGB').resize((120, 120))
bg = Image.new('RGB', (1280, 960), (200, 200, 200)); bg.paste(q, (580, 420)); bg.save('/tmp/qr.png')
W, H = bg.size
y, cb, cr = bg.convert('YCbCr').split()
frame = b'FRAME\n' + y.tobytes() + cb.resize((W // 2, H // 2)).tobytes() + cr.resize((W // 2, H // 2)).tobytes()
with open('/tmp/qr.y4m', 'wb') as f:
    f.write(b'YUV4MPEG2 W%d H%d F10:1 Ip A1:1 C420jpeg XYSCSS=420JPEG\n' % (W, H))
    for _ in range(30): f.write(frame)   # 3 s à 10 images/s
