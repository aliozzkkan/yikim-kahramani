# Yıkım Kahramanı • v164

[Kül Meydanı’na Vega ile gir](https://aliozzkkan.github.io/yikim-kahramani/?mod=mahalle&hero=vega&isik=day&v=164) · [22 saniyelik hareket videosu](https://aliozzkkan.github.io/yikim-kahramani/docs/kadro164.mp4) · [Vortex ile Titan’a karşı oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=arena&harita=hollywood&hero=vortex&rakip=titan&v=164)

![Soldan sağa Vega, Volta, Vortex, Pulse, Eşik ve Hüküm](kadro164.jpg)

## Kadroyu dene

**Kahramanlar** menüsünde portreyi seç. Modeli döndürüp altı hareket düğmesini dene. **Yakın plan** özellikle Volta’nın tacını, Eşik’in dönen halkalarını ve Hüküm’ün miğferini görmek için kullanışlı. Maçta **T** ile üçüncü şahıs kamerasına geç. Silah için **F**, hareket veya savunma için **V**, özel güç için **B** kullan.

| Kahraman ve Blender kaynağı | Düelloda denenecek hareket | Tasarım ve hareket ayrıntısı |
|---|---|---|
| [Vega](../tools/Vega.blend) | Kancayı bir çatıya tak, salınımdan çıkıp Çapraz infaz kullan. | Çatallı kanca bilekten açılıyor. İki kesiş izi gövdenin çapraz dönüşünü izliyor. |
| [Volta](../tools/Volta.blend) | Süzülürken akımı tut, rakipler bir araya gelince Zincir yıldırım kullan. | Arklar asanın kristalinden çıkıyor. Çift kuyruklu pelerin 21 eklemle dönüşü gecikmeli takip ediyor. |
| [Vortex](../tools/Vortex.blend) | Koşarak Vakum burgusu gönder, havadan Siklon dalışı yap. | Sırttaki kanatlar yatıyor. Burgu elden genişleyen bir sarmalla çıkıyor. |
| [Pulse](../tools/Pulse.blend) | Jetle yüksel, taramayı kesip Füze salvosu ile korun. | Döner namlu, jet çıkışları ve omuz yuvaları ayrı hareket ediyor. Üç ateşleme art arda görülüyor. |
| [Eşik](../tools/Esik.blend) | Çift geçitle yaklaş, Tekillik aç, beş saniye içinde geri dön. | El mührü yıldız çizerken sırttaki iki halka ters yöne dönüyor. |
| [Hüküm](../tools/Hukum.blend) | Kalkanla rakibi it, Parça topu ile vur, kaçış yoluna Demir kafes kur. | Sol koldaki kalkan ile sağ koldaki top farklı konumlarda. Atışta omuz geriye yüklüyor. |

Yeni altı modelin her birinde yedi Blender hareketi bulunuyor. Duruş, hava pozu, atılma, vuruş, silah, özel güç ve gard hareketleri karaktere ayrı ayrı işlendi. Oyun vuruşu sağ veya sol kola yansıtıyor, güçleri simülasyonun zamanıyla eşliyor ve adım, parmak, denge kaybı ile darbe tepkilerini ekliyor. [Solar’ın 12](solar.md) ve [Titan’ın 8](titan.md) hareketiyle toplam 62 klip var. Video oyun modellerini ve animasyon kodunu stüdyo ışığında, hareketleri daha kolay incelemek için yavaşlatarak gösteriyor.

## Dövüş dengesi

Can, ana hareket türleri, menziller, enerji bedelleri ve bekleme süreleri korundu. Titan ve Vortex’in hasarı aynı kaldı. Solar’ın **F** lazeri ve yumruğu da değişmedi.

| Kahraman | Hasar ayarı | Önce | Sonra | 5 m | 19 m | 55 m |
|---|---|---:|---:|---:|---:|---:|
| Solar | B 66 → 71 | %46,55 | %49,74 | %44,9 | %46,7 | %57,6 |
| Titan | Aynı | %48,03 | %48,12 | %73,4 | %46,9 | %24,1 |
| Vega | B 68 → 66 | %50,80 | %50,38 | %45,7 | %52,2 | %53,3 |
| Volta | B 72 → 70 | %50,17 | %49,52 | %60,3 | %42,5 | %45,8 |
| Vortex | Aynı | %50,15 | %50,54 | %44,4 | %53,5 | %53,7 |
| Pulse | B 69 → 63 | %53,12 | %50,02 | %48,3 | %52,6 | %49,1 |
| Eşik | Yumruk 27 → 30 | %48,56 | %50,55 | %41,4 | %52,7 | %57,6 |
| Hüküm | F 32 → 30 | %52,61 | %51,13 | %41,7 | %52,8 | %58,8 |

Her sürüm için 28 eşleşme × 3 mesafe × 600 başlangıç dizisi × 2 yön = **100.800 düello**. Tablonun son üç sütunu v164 sonuçlarını gösteriyor. Aynı rastgele diziler iki tarafa da verildi. Beraberlikler yarım galibiyet sayıldı. En açık eşleşme, üç mesafenin ortalamasında %57,63 ile Vega’nın Solar’a karşı üstünlüğüydü. Titan’ın yakın mesafe avantajı ve uzaktaki zayıflığı sürüyor. Kaya hasarını bir puan yükselten denemede bir eşleşme %59,5’e çıktı, bu ayar kullanılmadı.

[Kontrollü düello deneyi](../tools/denge.mjs) isabet, savunma, enerji, gecikmiş darbe ve bekleme sürelerini modelliyor. Haritadaki siperleri, takım etkisini, serbest hareketi ve insan tercihlerini ölçmüyor. Sekiz ayrı tam maç testi de Kül Meydanı’nın gerçek fizik işçisinde oynatıldı. Bu sekiz maç teknik kontrol için kullanıldı.

## Işık, yıkım ve kamera

- Zırhın kenar ışığı güneşin yönüyle değişiyor. Islak metal daha keskin yansıyor. Gölge kamerası ışığın düzleminde tam piksele oturuyor. Yakın ayakların teması ve gövde gölgeleri tek çizim çağrısını paylaşıyor.
- Kül Meydanı’nda bir katın kopma anında kalan bağlantılar yeniden taranıyor. Birbirinden ayrılmış parçalar bağımsız düşüyor. İlk dönme hızı, kırılmaya yakın bağlantının kütle merkezine uzaklığı ve katın ataletiyle hesaplanıyor.
- Beton, sıva, sac, donatı ve tuğla farklı yoğunluk, sürtünme ve sekme değerlerine sahip. Yakındaki parçalar patlama basıncıyla yeniden savruluyor. Basınç uzaklıkla azalıyor ve geniş, hafif parçalara daha fazla hız kazandırıyor. Darbe başına en fazla 32 gövdeye itki uygulanıyor.
- Çarpan köşenin hızı önce yere yakın tozu yönlendiriyor. Arkasından kalın bir bulut yükseliyor. Kıvılcımlar zeminde sekiyor, sıcak gazlar kıvrılıyor ve yakındaki duman aydınlanıyor. Yakın saydam bulutların ekranı kaplama miktarı kaliteye göre sınırlanıyor.
- Dar sokaklarda kamera bir küreyle sınanıyor. Kamera duvara yaklaşınca sarsıntı azalıyor. Karakter kameranın içine girecek kadar yakınsa gövde geçici olarak gizleniyor.

## Ölçümler

Aşağıda sekiz karakterin tümü aynı ayrıntı düzeyinde oluşturuldu. Bir maçta seçilen oyuncu ve haritaya bağlı olarak bu düzeylerin karışımı kullanılır. Kahraman ekranı seçilen modeli istek üzerine yükler.

| Sekiz hafif model | v163 | v164 | Değişim |
|---|---:|---:|---:|
| Üçgen | 75.540 | 38.763 | −%48,7 |
| Köşe | 59.967 | 44.366 | −%26,0 |
| GLB dosyaları, bayt | 820.156 | 760.880 | −%7,2 |

Tam ayrıntıda toplam üçgen sayısı 153.274’ten 121.550’ye düştü. Ayrı yüzeyler ve keskin kenarlar nedeniyle köşe sayısı 99.678’den 115.092’ye çıktı. Önceki sürümde altı karakter tarayıcıda üretiliyordu. Sekiz tam modelin GLB toplamı 820.156 bayttan 2.481.364 bayta yükseldi. Blender kaynakları oyun açılışında indirilmez.

Node.js 24.22.3 ile sekiz hafif iskeleti aynı adımda güncelleme süresi bir ölçümde 0,154 ms’den 0,217 ms’ye çıktı. Bu ölçüm çizim ve fizik içermiyor. Oyunda 38 m ötesindeki sakin botlar saniyede en çok 30, 90 m ötesindekiler 15 kez poz güncelliyor. Hareket ve isabet konumları her karede izleniyor.

### Tarayıcıda kare süresi

Aynı bilgisayarda Chromium 156 ve SwiftShader ile Hollywood serbest oyununda Solar kullanıldı. Pencere 1280 × 720, piksel oranı 0,58, kalite en düşük düzeyde ve ayrıntılı bina sayısı 26 idi. Ölçümler eski, yeni, yeni, eski sırasıyla tekrarlandı. Her sürümde sokak ve araç patlamaları için ayrı ayrı 72 kare ölçüldü.

| Sahne | Ortanca süre v163 → v164 | 90. yüzdelik v163 → v164 | Ortanca üçgen v163 → v164 | Çizim çağrısı |
|---|---|---|---|---:|
| Sokak | 186,15 → 158,80 ms | 217,7 → 262,1 ms | 69.643 → 52.151 | 24 |
| Araç patlaması | 191,55 → 190,25 ms | 266,2 → 264,1 ms | 70.526 → 53.022 | 28 |

Düşük süre daha iyi. Sokakta ortanca süre yaklaşık %15 azaldı ancak en yavaş %10’luk dilimin sınırı 44,4 ms yükseldi. Patlamalarda süre farkı küçük. Yazılımsal WebGL, gerçek ekran kartları ve telefonlar için bir kare hızı garantisi vermiyor. Haritanın rastgele ayrıntıları ve sistem yükü ölçümler arasında değişebiliyor.

### Doğrulama

- Oyun ve içerik testlerinde 188, ağ testlerinde 5 kontrol geçti. Bu sayıya sekiz kahramanın ayrı ayrı oynadığı Kül Meydanı maçları dahil.
- Chromium’da karakter değiştirme, yakın dövüş, silah, taktik hamle ve özel güç düğmeleri denendi. Dokunmatik görünümde kamera ve harita geçişleri ile maç sonu kontrol edildi.
- Tek HTML paketi bağlantı kesilerek denendi. Kül Meydanı’nda Pulse ve yedi rakibin hafif modelleri birlikte yüklendi. Ayrı bir çalıştırmada Hüküm’ün top animasyonu ve patlama efektleri kontrol edildi.

## Tekrar üretme

Blender 4.3.2, Node.js 24 ve gltfpack 0.24 kullanıldı. Kaynakları yeniden üretmek için proje dizininde aşağıdaki komutları çalıştır. İlk komut araç bağımlılıklarını kurar. İkinci komut altı Blender sahnesini ve oyun varlıklarını yeniden yazar. Elle değiştirdiğin Blender sahnelerini önce ayrı kaydet.

```sh
npm --prefix tools ci
tools/roster.sh
node tools/measure-roster.mjs
node --input-type=module -e "import {compare} from './tools/denge.mjs'; console.table(compare(600).stats)"
YIKIM_TUM_KAHRAMANLAR=1 node --test tests/*.test.mjs
npm --prefix server test
npm --prefix tools run build
```

Tek karakteri üretmek için örneğin `tools/roster.sh Volta` kullan. [Geometri](../tools/roster.py), [hareketler](../tools/gestures.py), [hafif yüzeyler](../tools/lod.py) ve [testler](../tests/roster-assets.test.mjs) birlikte sürümleniyor. Karşılaştırma için v163 kodunu ayrı bir dizine çıkarıp bu dizini `node tools/measure-roster.mjs` ve `python3 tools/measure-scene.py` komutlarına son argüman olarak ver. Tarayıcı ölçümü Python Playwright ve Chromium gerektiriyor.
