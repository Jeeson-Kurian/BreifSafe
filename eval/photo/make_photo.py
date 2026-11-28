"""Renders a fictional letter (no real data) as a phone-style photo for OCR tests.

Usage: python3 make_photo.py  ->  letter_clean.png, letter_photo.jpg
Read with: tesseract letter_photo.jpg out -l deu+eng
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
import random
random.seed(7)
W,H=1240,1754
page=Image.new('RGB',(W,H),(252,251,247)); d=ImageDraw.Draw(page)
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',25)
fb=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',27)
fs=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',19)
y=90
d.text((90,y),'Österreichische Gesundheitskasse · Landesstelle Kärnten',font=fb,fill=(20,20,20)); y+=38
d.text((90,y),'Kempfstraße 8, 9021 Klagenfurt am Wörthersee',font=fs,fill=(60,60,60)); y+=90
for line in ['Frau','Priya Raghunathan','Lakeside-Park B11/3','9020 Klagenfurt am Wörthersee']:
    d.text((90,y),line,font=f,fill=(15,15,15)); y+=34
y+=40
d.text((780,y),'Klagenfurt, 19.11.2026',font=f,fill=(15,15,15)); y+=60
for line in ['Versicherungsnummer: 2846 150394','Geburtsdatum: 15.03.1994','Unser Zeichen: ÖGK-K/2026/774512']:
    d.text((90,y),line,font=f,fill=(15,15,15)); y+=34
y+=30
d.text((90,y),'Aufforderung zur Nachreichung von Unterlagen',font=fb,fill=(10,10,10)); y+=60
body='''Sehr geehrte Frau Raghunathan,

für die Prüfung Ihres Antrags auf Kostenerstattung vom
03.11.2026 benötigen wir noch die Originalrechnung der
Wahlärztin Dr. Martina Steiner sowie eine Bestätigung
Ihres Dienstgebers über Ihr aktuelles Beschäftigungsverhältnis.

Bitte reichen Sie die Unterlagen binnen 14 Tagen nach
Erhalt dieses Schreibens ein, entweder über
meineSV oder per Post an die oben angeführte Adresse.

Sollten die Unterlagen nicht fristgerecht einlangen, kann
Ihr Antrag nicht weiter bearbeitet werden.

Die Erstattung erfolgt auf Ihr Konto
IBAN AT46 3900 0000 0123 4567.

Für Rückfragen erreichen Sie uns unter +43 5 0766-16 2210
oder per E-Mail an kundenservice-k@oegk.example.

Mit freundlichen Grüßen
Ihre Österreichische Gesundheitskasse
Sachbearbeiter: Markus Pichler'''
for line in body.split('\n'):
    d.text((90,y),line,font=f,fill=(15,15,15)); y+=34
page.save('letter_clean.png')
# Phone-photo simulation: background, rotation, perspective-ish shear, light gradient, blur, noise, jpeg
bg=Image.new('RGB',(1500,2000),(118,96,74))
rot=page.rotate(-2.6,resample=Image.BICUBIC,expand=True,fillcolor=(118,96,74))
bg.paste(rot,(120,95))
grad=Image.linear_gradient('L').resize(bg.size).rotate(35,expand=False)
shade=Image.new('RGB',bg.size,(40,35,30))
bg=Image.composite(bg,Image.blend(bg,shade,0.35),grad.point(lambda v:255-int(v*0.55)))
bg=bg.filter(ImageFilter.GaussianBlur(1.1))
px=bg.load()
for _ in range(60000):
    x,yy=random.randrange(bg.width),random.randrange(bg.height); r,g,b=px[x,yy]; n=random.randint(-18,18)
    px[x,yy]=(max(0,min(255,r+n)),max(0,min(255,g+n)),max(0,min(255,b+n)))
bg=ImageEnhance.Contrast(bg).enhance(0.9)
bg.save('letter_photo.jpg',quality=72)
