# On fazda kahramanlar, dövüş ve görüntü

**Sürüm 157** · [Oyunu tarayıcıda aç](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&harita=hollywood&hero=pulse&v=157) · [Kontroller](../README.md#kontroller)

Önce **Kahramanlar** ekranını aç. **Uçuş**, **Vuruş** veya **Özel güç** seçiliyken portreler arasında geçiş yap. Aynı hareketi her modelde farklı açılardan görebilir, hareket düğmesine basarak sesini dinleyebilirsin. Oyunda **B** ile özel gücünü kullan.

![Volta'nın asa çevresindeki yıldırım dalları ve önizleme düğmeleri](volta-onizleme.jpg)

## 1. İskelet ve hareket geçişleri

Dönüş başlarken baş ve omuzlar yön değiştiriyor. Hız kesildiğinde dizler kırılıyor, pelerin öne taşıyor. Yere hızlı inildiğinde bacaklar düşüş hızına göre esniyor. Yakın dövüşte yüklenme, temas ve kolu geri çekme evreleri ayrı hesaplanıyor. Kısa bir darbe art arda gelen fizik güncellemeleri arasına sıkışırsa çizim en az bir temas pozu gösteriyor.

Altı kahramanın her birinin donanımı, hareketleri, güç ışığı, darbe ve hızlanma sesleri [ayrı bir dosyada](../heroes). Her donanım iki ayrıntı düzeyinde de ana iskelete bağlı. Hareketler kodla canlandırılıyor. Fizik motorunun hasar alanları, güç maliyetleri ve bekleme süreleri korunuyor.

## 2. Solar

[**Güneş huzmesini dene**](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&hero=solar&v=157) · [Model ve hareketler](../heroes/solar.js)

Omuzdaki altın kanatlar uçuşta geriye yatıyor, ateş anında açılıyor. Huzme başın dönüşünü izliyor. Işık halkaları göz hizasında büyüyor. Yumruk sırasında diğer kol göğsü koruyor. Hızlanma sesinin perdesi yükseliyor.

## 3. Titan

[**Fay kırığını dene**](https://aliozzkkan.github.io/yikim-kahramani/?mod=arena&hero=titan&v=157) · [Model ve hareketler](../heroes/titan.js)

Kaya plakaları omuzlarla dönüyor. Titan darbeden önce dizlerini büküp ağırlığını aşağı veriyor. Vuruşun temas noktası diğer karakterlerden daha geç geliyor. Fay kırığında turuncu çatlaklar çevreye yayılıyor. Bas darbesini kısa taş çarpışmaları izliyor.

## 4. Vega

[**Kancayı dene**](https://aliozzkkan.github.io/yikim-kahramani/?mod=arena&hero=vega&v=157) · [Model ve hareketler](../heroes/vega.js)

Sağ bileğindeki iki tırnak uçuşta kapanıyor. Kancayı atarken sol omuz geriye, sol diz yukarı gidiyor. Halat bilekten çıkıyor ve gerilirken sarkması azalıyor. Çapraz tekmede gövde yana yatıyor. Darbeye kısa bir metal çınlaması eşlik ediyor.

## 5. Volta

[**Zincir yıldırımı dene**](https://aliozzkkan.github.io/yikim-kahramani/?mod=arena&hero=volta&v=157) · [Model ve hareketler](../heroes/volta.js)

Kristaller asa ucunda dönüyor. Yıldırım önce asadan çıkıyor, ardından hedefler arasında dallanıyor. Volta darbe sonrası bileğini döndürüp asayı topluyor. Elektrik sesinde birbirinden kısa aralıklarla ayrılan deşarjlar duyuluyor.

## 6. Vortex

[**Sesüstü hücumu dene**](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&hero=vortex&v=157) · [Model ve hareketler](../heroes/vortex.js)

Sırt kanatları hız kesme ve yatış açısına tepki veriyor. Uçuşta çift sarmal iz oluşuyor. Hücumda izler güçleniyor. Yakın dövüşte ters kol hızla geriye açılıyor. Hızlanma iki kısa hava darbesiyle başlıyor.

## 7. Pulse

[**Füze salvosunu dene**](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&hero=pulse&v=157) · [Model ve hareketler](../heroes/pulse.js)

Üç füze omuzlardaki farklı namlulardan 56 milisaniye arayla ayrılıyor. Her gövde kendi yayının yönünde dönüyor. Varış noktasında yeşil bir parlama ve patlama sesi oluşuyor. Altıgen kalkan, üç saniyelik zırh süresi biterken sönüyor.

Ağdaki isabet kararı ateş anında veriliyor. Uçuş görseli ve patlama sesi bu kararı takip ediyor. Bir rakibe üç iz gitse bile hasar bir kez uygulanıyor. Normal atışlar ve kontralar salvo üretmiyor.

![Pulse'ın omuz silahları ve etkin zırhı](pulse-onizleme.jpg)

## 8. Patlamalar ve ışık

| Kaynak | Görüntü | Ses |
|---|---|---|
| Araç | Yukarı genişleyen sıcak gaz, koyu duman ve uygun zeminde yanık izi | Yakıt patlaması, sac ve enkaz |
| Zemin darbesi | Yassı basınç cephesi ve radyal toz | Bas ve taş kırılması |
| Füze | Yeşil çekirdek, sıcak gaz ve kıvılcımlar | Kısa, art arda duyulabilen patlamalar |
| Dron | Mavi elektrik parlaması, hızla dağılan sıcak gaz | Elektrik boşalması |
| Gemi | Büyük alev kümesi ve su buharı | Daha uzun gövde rezonansı |

Gaz kümeleri, büyüyüp soğuyan üç boyutlu yüzeyler kullanıyor. Dalga ve alevler aynı çizim çağrısında birleşiyor. Toplam kapasite yazılım çiziminde 30, diğer cihazlarda 84 yüzey. 250 metreden uzakta ayrıntılı yanma hesaplanmıyor.

Gerçekçi stilde **Yüksek** kaliteye çıkan uyumlu masaüstü cihazlar sahneyi 16 bit kayan noktalı renk kanallarıyla işliyor. Parlak bölgeler her eksende dörtte bir çözünürlükte yumuşatılıyor. Son aşamada kenarlar düzeltiliyor ve ACES ton eşleme uygulanıyor. Alt kademelerde bu dört ek çizim kapatılıyor ve ara tamponlar serbest bırakılıyor. HDR ekran gerekmiyor.

![Yüksek kalite doğrulamasında Pulse ve Hollywood üzerinde deneme patlaması](hollywood-yanma.jpg)

*Oyun kamerasından alınan bu karede test aracı görüş alanına bir yakıt patlaması ekledi. Bulut tarayıcısında donanım denetimi yalnızca bu görüntü testi için devre dışı bırakıldı.*

## 9. Ses ve önizleme

Ses bankası 24 örnekten 41'e çıktı. Dövüş efektleri 48 kHz, uzun şehir ve kıyı sesleri 24 kHz. Tek kanallı örnekler yaklaşık 11 MiB yer kaplıyor. Önizleme ve oyun aynı ses tamponlarını kullanıyor. Görünümden çıkınca, sesi kapatınca veya kahraman değiştirince önizleme sesi kesiliyor.

Kısa efektler için ayrılan 18 kanalın son dördünde oyuncu darbeleri ve yetenekleri öncelikli. Gecikme ve tiz kaybı kaynağın konumuna göre değişiyor. Yankı Manhattan'da daha güçlü, açık suya yaklaştıkça ve irtifa arttıkça zayıflıyor.

## 10. Performans ve doğrulama

Arazi karelere ayrıldı. Bir karenin tamamı kamera dışına çıkınca o bölümün üçgenleri çizimden çıkarılıyor. Kenarda kalan yarım kareler ve farklı yükseklikler hesaba katılıyor. Hollywood'daki uzak Capitol Records modeli 17 yerine tek çizim çağrısı kullanıyor.

### Ölçüm yöntemi

[Ölçüm aracı](../tools/measure-scene.py) iki sürümü ayrı yerel sunucularda çalıştırıyor. Sıra eski, yeni, yeni, eski. Her çalıştırmada önce sabit bir sokak, ardından görüş alanında aynı noktada 11 kare arayla patlatılan dört araç var. Her sahnede ilk yedi kare dışarıda kalıyor. Sürüm ve sahne başına 72 kare aralığı ölçülüyor. Patlama ölçümüne fizik işçisiyle mesajlaşma süresi de dahil.

- **Ortam** Chromium 156, SwiftShader yazılım çizimi, 1280 × 720 pencere, 0,58 çizim ölçeği, orta görüş mesafesi ve çok düşük kalite.
- **Sahne** Hollywood, Solar, Serbest yıkım, gündüz, açık hava, dronlar kapalı, 26 ayrıntılı bina.
- **Okuma** Ortanca süre tipik kareyi gösterir. P90, karelerin yüzde 90'ının altında kaldığı süredir. Düşük süre daha iyidir. Çizim çağrısı ve üçgen değerleri kare başına ortancadır.

| Sahne | Sürüm | Ortanca kare | P90 | Çizim çağrısı | Üçgen |
|---|---|---:|---:|---:|---:|
| Sokak | 156 | 216,25 ms | 300,0 ms | 40 | 75.410 |
| Sokak | 157 | 220,70 ms | 265,9 ms | 24 | 53.582 |
| Patlama | 156 | 222,90 ms | 270,1 ms | 43 | 76.388 |
| Patlama | 157 | 213,05 ms | 260,9 ms | 28 | 54.939 |

**Sonuç** Sokakta çizim çağrıları %40, patlama sırasında %35 azaldı. Ortanca kare süresi sokakta %2,1 yükseldi, patlamalarda %4,4 düştü. P90 süresi sokakta %11,4 ve patlamalarda %3,4 azaldı. İlk denemede patlamalar daha yavaştı. Sonrasında havada oluşan gereksiz zemin tozunu, tamamen saydam katmanları ve düşük kalitedeki doku okumalarını azalttık. Son ölçümde iki patlama turu da önceki sürümün iki turundan daha kısa sürdü.

Kısa örnekler ve değişken makine yükü nedeniyle küçük farklar tekrarlandığında değişebilir. Bulut ortamı WebGL'i işlemcide çalıştırıyor. Bu koşullarda her iki sürümde de kare süreleri akıcı oynanış için çok yüksek. Tablo, gerçek ekran kartındaki FPS'yi veya yüksek ayardaki HDR maliyetini göstermiyor. Gerçek cihaz doğrulamasında 60 FPS için 16,7 ms, 30 FPS için 33,3 ms kare bütçesi hedeflenmeli. Üç şehirde de yoğun yıkım ve çok oyunculu savaş sırasında uzun süreli donanım ölçümü hâlâ gerekli.

### Yeniden ölçme

Ölçüm aracı için Python, Playwright ve Chromium gerekiyor. Aşağıdaki komutlar Git geçmişinde [önceki sürümü](https://github.com/aliozzkkan/yikim-kahramani/commit/2dd016814098db2e35c5f90253d324996449ca39) içeren bir kopyada, proje kökünden çalışır. Oyunu oynamak için bu adımlar gerekmez.

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
onceki=$(mktemp -d)
git archive 2dd016814098db2e35c5f90253d324996449ca39 | tar -x -C "$onceki"
python3 tools/measure-scene.py "$onceki"
```

Yerel Chromium yolunu seçmek için ölçüm komutuna `--chromium /usr/bin/chromium` eklenebilir.

### Kontrol edilenler

- 110 oyun testi ve 4 ağ testi geçti. [Test komutları](../README.md#testler)
- Altı kahramanın özel gücü tarayıcıda tetiklendi. Tam ve sade iskeletler, vuruş evreleri, iniş, ışık tamponu, 41 ses dalgası ve tek hedefte tek hasar denetlendi.
- 1366 × 768 ekranda altı kahramanın dört önizleme düğmesi denendi. 390 × 844, 360 × 640 ve 844 × 390 ekranlarda Volta ile yerleşim kontrol edildi. Önizleme sonrası oyuna geçerken ses işçisinin ikinci kez başlamadığı doğrulandı.
- Hollywood Arena ve skor kaydı, dokunmatik İstanbul Arena, Manhattan serbest uçuşu, yerel çok oyunculu bağlantı ve ağ bağlantısı kesilmiş tek dosyalık sürüm denendi.
- Yüksek kalite denemesinde HDR açılışı, patlama, düşük kaliteye geçiş, pencere boyutu değişikliği ve yüksek kaliteye dönüş WebGL hatası vermedi. Ses doğrulaması örnek verileri ve tarayıcı oynatma çağrılarını kapsıyor. Hoparlör ve kulaklıkla dinleme testi yapılmadı.
