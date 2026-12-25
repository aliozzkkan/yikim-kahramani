# Yıkım Kahramanı · Yeni mahalleler ve uçuş sınırları

**Sürüm 156** · [Tarayıcıda oyna](https://aliozzkkan.github.io/yikim-kahramani/?v=156) · [Kontroller](../README.md#kontroller) · [Önceki sürüm](kirilma-hatti.md)

## Üç şehri keşfet

Tablodan bir şehir seçip **Oyna** düğmesine bas. Bağlantılar serbest yıkım modunu açar. **M** tuşuyla veya harita simgesiyle şehir planına geç. Listedeki bir konumu seçtiğinde ekrandaki ok yönü ve kalan yatay mesafeyi gösterir.

| Şehir | Genişlik × derinlik | Uçuş alanı | İrtifa tavanı | Yeni yıkılabilir bina | Merkeze yeni yol bağlantısı |
|---|---:|---:|---:|---:|---:|
| [Hollywood](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&harita=hollywood&v=156) | 3.520 × 2.380 m | 8,4 km² | 700 m | 803 | 51 |
| [İstanbul](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&harita=istanbul&v=156) | 4.040 × 3.540 m | 14,3 km² | 820 m | 1.223 | 39 |
| [Manhattan](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&harita=manhattan&v=156) | 3.100 × 4.110 m | 12,7 km² | 950 m | 1.338 | 64 |

Alan hesabı oyun sınırlarının yatay izdüşümünü kapsar. İstanbul Boğazı ve Hollywood tepeleri de bu ölçüme dahildir. Merkezlerdeki bina ve yol verileri © OpenStreetMap katkıcılarından gelir. Yeni çevre mahalleleri, spor tesisleri ve yer adları oyun için tasarlanmış temsili alanlardır. Sınırların ötesindeki uzak yapılar yalnızca manzarayı tamamlar.

![Hollywood şehir planı, uçuş alanı ve konum listesi](ucus-haritasi.jpg)

- **Hollywood** — Bulvardan güneye dön ve Günbatımı Spor Parkı’ndaki tribünlerin arasından geç. Stüdyo Meydanı’ndaki bakır anıta uğra. Kuzeyde Yıkımwood Tepesi’nden şehre bak.
- **İstanbul** — Avrupa Spor Parkı’ndan köprüye uç, Boğaz’ı geçip Anadolu Meydanı’na git. Kuzey Heliportu ile Koru Kortları arasında uzun bir uçuş dene.
- **Manhattan** — Times Square’den Central Park’ın güney çayırına git. İki beyzbol sahasının etrafındaki patikaları takip et. Rıhtımdaki ağaç sıraları boyunca güneye in.

![Günbatımı Spor Parkı’nda koşu pisti, tribünler ve aydınlatma direkleri](gunbatimi-spor-parki.jpg)

## Sınıra yaklaşırken

Kesik turkuaz çizgi haritanın sınırını gösterir. Fare tekerleği, iki parmak veya **+** ve **−** düğmeleriyle 5 kata kadar yakınlaştır. Haritayı sürükleyerek gez. Hedef simgesi konumuna döner, dört köşeli çerçeve tüm şehri gösterir. Taralı alana işaret bırakılamaz.

Uçuşta sınıra yaklaşınca yarı saydam bir ızgara, mesafe ve dönüş oku belirir. Hızın arttıkça uyarı daha erken başlar. Dışarı yönelen hızın azalır. Sınıra vurduğunda süper hız kapanır. Kenara paralel uçabilir veya doğrudan şehre dönebilirsin. İrtifa tavanında **C** tuşuyla alçalabilirsin.

![Manhattan’da doğu sınırına 54 metre kala görünen uyarı](ucus-siniri.jpg)

## Teknik notlar ve doğrulama

- Fizik motoru, hareket tahmini ve harita aynı sınırları kullanır. Savrulma, hücum ve yeniden doğma sırasında da konum denetlenir.
- Yeni mahallelerde simülasyon ve çizim aynı parselleri üretir. Kaynak binaların ve köprü parçalarının kimliklerini korumak için çevre yapıları sona eklenir. Toplam **3.364 yeni bina** ve **154 bağlantı** üç şehrin toplamıdır.
- Tribün, kale, file, anıt, bank ve aydınlatmalar fizik nesneleridir. Aynı modelin kopyaları birlikte çizilir. Uzak ağaçlarda daha az üçgen kullanılır. Hollywood’da görüş mesafesi irtifayla birlikte artar.
- `node --test tests/flight-zone.test.mjs tests/sim.test.mjs` komutu araziyi, yolları, saha nesnelerini, yüksek hızda sınır denetimini ve diğer simülasyon senaryolarını çalıştırır. Sınır hesapları 10, 20, 60 ve 120 Hz adımlarla sınanır. Bunlar fizik adımı sıklıklarıdır.
- Ekran görüntüleri Chromium’da yazılımsal WebGL ile alındı. Dokunma ve iki parmakla yakınlaştırma tarayıcıda benzetildi. Fiziksel telefonlarda kare hızı ölçülmedi.
