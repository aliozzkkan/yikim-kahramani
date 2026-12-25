# Yıkım Kahramanı · Anatomi, çevre ve yıkım fiziği

**v157 başlangıç puanı 60,3/100** · **v158 değerlendirmem 64,8/100** · [Tarayıcıda oyna](https://aliozzkkan.github.io/yikim-kahramani/?v=158) · [Resimli PDF](gelistirme-v158.pdf) · [Kontroller](../README.md#kontroller)

En belirgin gelişme, kahramanın yere basışı ve bir binanın hasara nasıl karşılık verdiği. Altı kahramanın elleri, omuzları ve ayakları hareket sırasında farklı davranıyor. Binalarda taşıyıcı kaybı, kalan kolonların üstlendiği yükü artırıyor. İstanbul'da bir mağazanın önüne inip vitrinle taşıyıcıya ayrı ayrı vurduğunda farkı görebilirsin.

## Puan kartı

Önce v157'yi değerlendirdim. Uygulamadan sonra aynı 20 başlığı eşit ağırlıkla tekrar puanladım. Sayılar görüntü, kod ve denemelere dayanan kişisel kalite değerlendirmem. Ölçülebilir test sonuçları aşağıda ayrı yer alıyor. 50, temel işlevi yerine getiren ama eksiği kolayca fark edilen bir sistemi temsil ediyor. 70, çoğu sahnede ikna edici bir sonucu, 90 ve üzeri ise yakın planda ve yoğun yük altında da tutarlı AAA üretim kalitesini ifade ediyor.

| Başlık | v157 | v158 | Gözlem |
|---|---:|---:|---|
| Vücut anatomisi | 48 | 64 | Omuz kuşağı, bel ve göğüs birlikte hareket ediyor. Eklem çevresi bazı açılarda hâlâ sert. |
| Yüz, eller ve ayaklar | 45 | 60 | Başparmak karşıya kapanıyor, taban zemine uyuyor. Solar’ın yüzü hâlâ stilize. |
| Animasyon geçişleri | 57 | 66 | İnişte diz bükülmesi, yavaş adım ve uçuş arasında geçiş var. |
| Karakterlerin ayırt edilebilirliği | 68 | 72 | Altı farklı oran ve tutuş profili var. |
| Çevre gerçekçiliği | 55 | 66 | Vitrin, korkuluk, çatı ekipmanı ve pencerelerde derinlik var. |
| Harita çeşitliliği | 60 | 62 | Üç şehrin dükkânları farklılaştı. Şehir planları aynı kaldı. |
| Işık ve atmosfer | 65 | 70 | Yakın temasta yumuşak gölge, ıslak zeminde yağmur izleri var. |
| Malzeme ve dokular | 57 | 64 | Ten, cam, güneş paneli, tente ve metal daha kolay ayırt ediliyor. |
| Yıkım fiziği | 55 | 69 | Taşıyıcı kaybı, devrilme, ilk temas ve kırılma yönü birlikte hesaplanıyor. |
| Patlama ve parçacıklar | 62 | 66 | Cam ve beton ayrı hareket ediyor. Tozun zemindeki keskin kenarı yumuşatıldı. |
| Ses tasarımı | 62 | 63 | Hasarlı kolon için ön uyarı ve darbe enerjisine bağlı çökme sesi var. Aynı ses bankası kullanılıyor. |
| Uçuş ve kontroller | 69 | 69 | Kontroller aynı. |
| Dövüş | 62 | 62 | Yeni vuruş kuralı eklenmedi. |
| Rakip davranışları | 52 | 52 | Rakipler yapısal tehlikeye göre yeni taktik seçmiyor. |
| Hikâye ve ilerleme | 55 | 55 | Bölüm ve ilerleme sistemi korundu. |
| Oyun modları | 68 | 68 | Mod sayısı aynı. |
| Çok oyunculu deneyim | 58 | 58 | Canlı internet gecikmesi altında büyük yıkım ayrıca ölçülmeli. |
| Performans | 61 | 61 | Donanımlı masaüstü ve telefon ölçümleri eksik. |
| Menü ve arayüz | 76 | 78 | Kahraman ekranında yakın inceleme var. |
| Mobil kullanım | 70 | 70 | Dokunmatik düzen tarayıcıda sınandı. Gerçek telefon ölçümü bekliyor. |
| **Ortalama** | **60,3** | **64,8** | **+4,5 puan** |

## Karakter anatomisi

### 1. Altı ayrı iskelet profili

[Anatomi ayarlarında](../heroes/anatomy.js) omuz ve kalça merkezleri, kol ve bacak kalınlıkları, parmakların dinlenme açısı ve üst gövde hareketliliği kahraman başına tanımlı. Omuz ve kalça değerleri modelin orta çizgisinden tek ekleme olan mesafeler. Karakterin sahnedeki genel ölçeği ayrıca uygulanıyor.

| Kahraman | Omuz / kalça | Oyunda görülen fark |
|---|---:|---|
| Solar | 244 / 96 mm | Dengeli omuz açıklığı, ışın sırasında göz ve kaş hareketi |
| Titan | 346 / 138 mm | Geniş basış, ağır omuzlar, yarı kapalı iri eller |
| Vega | 207 / 91 mm | Dar omuzlar, açık parmaklar ve daha hareketli üst gövde |
| Volta | 231 / 106 mm | Sağ elde asa tutuşu, diğer avuçta güç hareketi |
| Vortex | 234 / 88 mm | Dar kalça, çevik gövde dönüşü ve hız zırhlı botlar |
| Pulse | 277 / 110 mm | Geniş zırh, ateş sırasında açılan avuç ve eklem ışıkları |

![Vega yakın plan görünümü](vega-yakin.jpg)

### 2. Göğüs, bel, köprücük kemiği ve yüz

Pelvis, bel, göğüs ve boyun arasında modelin hangi kemiği ne kadar takip edeceği kademeli değişiyor. Vuruş tarafındaki omuz öne gelirken bel ters yönde dengeliyor. Solar’ın tenindeki kumaş deseni kaldırıldı. Göz, kaş ve çene hareketleri eyleme bağlandı. Azaltılmış hareket açıkken önizlemede gözler açık kalıyor.

### 3. Avuç ve parmaklar

Yakın modelde her elde dört parmağın üçer hareketli bölümü ve iki parçalı bir başparmak bulunuyor. Sade model her uzun parmak için tek eklem kullanıyor. [Kahramanlar ekranında](https://aliozzkkan.github.io/yikim-kahramani/?hero=volta&v=158) **Yakın plan** seçip modeli sürükleyerek döndür. **Vuruş** ve **Özel güç** arasında elin nasıl açılıp kapandığına bak.

### 4. Diz, ayak bileği ve taban

İki parçalı bacak için hedef yüksekliğinden kalça ve diz açıları çözülüyor. Ayak bileği dizin dönüşünü dengeliyor. Parmak ucu ayrı bükülüyor. Yavaş hareket sırasında iki ayağın adımları karşılıklı ilerliyor. Binaya iniş normalinden algılanan desteğin altındaki parça koparsa sabit duruş bırakılıyor.

![Titan'ın duruşu ve gölge teması](titan-durus.jpg)

## Çevre gerçekçiliği

### 5. Camın arkasında oda derinliği

Kameradan pencereye giden ışının oda içinde ilk ulaştığı yüzey hesaplanıyor. Yakından bakarken yan duvar, tavan, aydınlatma ve öndeki mobilyalar farklı hızlarda kayıyor. Uzakta ayrıntı 61 metreye kadar sönüyor. Bu, pencereye çizilen bir derinlik yanılsaması. İçeri girildiğinde gezilebilir mobilya, raf veya eşya fiziği bulunmuyor.

### 6. Mahalleler, balkonlar ve çatı ekipmanı

Üç şehre sekizer tabela eklendi. [İstanbul’da](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&harita=istanbul&hero=vega&v=158) Köşe Kahve, Buğday Fırını ve Sahaf gibi dükkânları görebilirsin. Çizgili tenteler, raflar, aralıklı balkon korkulukları ve farklı yüzeyler aynı bina çizimlerine katılıyor. Güneş panelleri, destekleri ve havalandırma üniteleri bağlı oldukları döşemeyle düşüyor.

![İstanbul'da yağmur altında iki dükkân ve işlenmiş korkuluklar](istanbul-vitrin.jpg)

### 7. Temas gölgeleri ve yağmur

Desteklenen masaüstü cihazlarda **Gerçekçi** stil ve **Yüksek** kaliteyle derinlik tamponundan yarım çözünürlüklü gölge üretiliyor. İnce kenarlarda ön ve arka yüzeyleri ayırmak için derinliğe göre ağırlık veriliyor. Gökyüzü ve 90 metreden uzak bölgelerde örnekleme atlanıyor. Düşük kademelerde bu geçiş devreden çıkar. Islak yollarda damla halkaları ve yakın camda süzülen yağmur izleri görülüyor.

## Yıkım fiziği

### 8. Malzeme, kütle merkezi ve dönme

[Kat hesabı](../structural.js) tuğla, kaplama, cam ve beton için hacimle etkin yoğunluğu çarpıyor. Kırılmış camların ve düşmüş kaplama parçalarının yükü çıkarılıyor. Her katın kütle merkezi ve üç eksendeki yaklaşık atalet momenti Rapier’e aktarılıyor. Bloktan ayrılan parçalar merkezin doğrusal hızına ek olarak dönüşten kaynaklanan teğetsel hız alıyor.

### 9. Gecikmeli kolon kaybı

Kat yükü yukarıdan aşağıya birikiyor. Sağlam kolon sayısı, kalan dayanım, kiriş üzerinden gelen destek ve yükün bir tarafa yığılması kritik kolonu belirliyor. Kalıcı aşırı yükte ilk çatırdama ve tozdan sonra kırılmaya kadar yaklaşık 0,24–1,30 saniye geçiyor. Destek durumu değişirse risk yeniden değerlendiriliyor. Bütün destekler doğrudan yok olduğunda kopma için ek süre gerekmiyor. Yuvarlak kuleler ve köprüler kendi bağlantı kurallarını kullanıyor.

### 10. Temas noktasından başlayan kırılma

Dönen bloğun dünya uzayındaki en düşük katı bulunuyor. Düz düşüşte kat merkezi, eğilmede kenar veya köşe, ters dönmede çatı önce temas edebiliyor. Çarpma hızındaki değişim ve katın kütlesi kopacak kat sayısını ve darbeyi etkiliyor. Parçalar temas noktasına yakınlık sırasıyla ayrılıyor. İnce cam ve taş farklı hızlarda yavaşlıyor, sekiyor ve arazinin yüksekliğini izliyor.

| Aynı bina, taşıyıcıları kesmeden önce | Çöküşten sonra |
|---|---|
| ![İstanbul’da beş katlı dükkânlı apartman](istanbul-tasiyicilar.jpg) | ![Enkaz ve tozun sokağa yayılması](istanbul-enkaz.jpg) |

*Görüntüler yerel oyun motorundan alındı. İstanbul testinde kamera aynı apartmana sabitlendi. Test aracı 16 zemin kat kolonunun 13’ünü kırdı ve bir vitrine darbe verdi. Kalan taşıyıcıların kaybı, kat hareketi ve enkaz simülasyondan geliyor. Yüksek kaliteyi sınamak için yalnızca test tarayıcısında yazılımsal çizim kısıtı kaldırıldı.*

Bu bir oyun fiziği yaklaşımı. Tek bir katın çarpışma sınırı kutuyla temsil ediliyor. Yük aktarımı ve dayanım eşikleri oynanışa göre ayarlandı. Küçük enkazın önemli bir kısmı performans için görsel olarak yere yerleşiyor. Gerçek yapı güvenliğinin hesabında kullanılamaz.

## Performans ölçümü

[Karşılaştırma aracı](../tools/measure-scene.py) Hollywood’da Solar ile aynı başlangıç noktasında çalıştı. Her sürüm iki kez açıldı. Sıra v157, v158, v158, v157 idi. Her sahne ve sürüm için toplam 72 kare alındı. Patlama sahnesinde her turda aynı konumda dört araç patlatıldı. Şehirde iki sürümde de ortanca 26 bina ayrıntılı kuruluydu.

| Sahne | v157 ortanca | v158 ortanca | v157 P90 | v158 P90 | Ortanca çizim çağrısı |
|---|---:|---:|---:|---:|---:|
| Sakin sokak | 133,25 ms | 121,95 ms | 165,4 ms | 146,6 ms | 24 → 24 |
| Araç patlamaları | 131,50 ms | 130,60 ms | 180,4 ms | 148,4 ms | 28 → 28 |

Daha kısa kare süresi daha iyi. P90 karelerin yüzde 90’ının tamamlandığı süreyi gösterir. Sakin sahnenin ortanca süresi yaklaşık %8,5 kısaldı. Patlamada ortanca farkı %1’in altında kaldı. Patlamanın P90 değeri bu örneklemde yaklaşık %17,7 azaldı. Kısa ölçümlerde denemeler arası oynama var.

İlk denemede patlama ortancası 132,55 ms’den 141,55 ms’ye kötüleşmişti. Ardından yazılımsal çizimde uzak ve düz bina yüzeylerinin aydınlatması köşelere taşındı. Görüş dışında kalan bina grupları daha dar hücrelerde elendi. Uzaktaki patlamaların küçük parçaları azaltıldı. Tabloda bu değişikliklerden sonra iki sürümle yeniden yapılan karşılaştırma var.

Ölçüm ortamı Chromium 156, SwiftShader, 1280 × 720 pencere, 0,58 piksel oranı, Çok düşük kalite, orta görüş mesafesi, açık hava ve gündüz. Otomatik kalite kapalıydı. Bu ortamda oyun hâlâ yavaş. Sonuçlar yüksek kalite gölge maliyetini, büyük bir kulenin çökme süresini veya bir telefonun kare hızını ölçmüyor.

```bash
onceki=$(mktemp -d)
git archive da10322 | tar -x -C "$onceki"
python3 tools/measure-scene.py "$onceki" --chromium /usr/bin/chromium
```

## Doğrulama

- 122 oyun testi ve 4 ağ testi geçti. [Komutlar](../README.md#testler) ve [yeni testler](../tests/realism.test.mjs) depoda bulunuyor.
- Altı kahraman, iki model ayrıntısı, taban konumu, dört uzun parmağın eklem zinciri, gövde ağırlıkları ve kavrama sınandı. Yavaş adım ve çatı yüksekliği Vega ile ayrıca denendi.
- Rapier testinde sağlam yapı korundu. Zemin taşıyıcılarının çoğu kırıldığında kolon hesaplanan bekleme süresinden önce dayanıp sürenin ardından kırıldı. Kütle ve hızlar denetlendi. Ters çevrilmiş iki katlı blok örneğinde ilk temas çatıda oluştu.
- Üç şehirde oyun açıldı. Yerel ağ sunucusuna bağlanma, klavye ve dokunmatik kontra, özel güç, tur sonu ve çevrimdışı 14,9 MiB paket tarayıcıda sınandı. Üç şehrin çevrimiçi sürümü için kullanılan alt dizin yerel sunucuda da denendi.
- Yüksek kalite testinde HDR, temas gölgeleri, patlama, kalite değiştirme ve yeniden boyutlandırma denendi. İstanbul’da yağmur ve bir binanın çökmesi izlendi. Tarayıcı testleri fiziksel telefon, gerçek ekran kartı veya yoğun internet trafiği altında yapılmadı.

## En büyük üç eksik

1. **Karakter oyunculuğu** için ifadeye göre hareket eden yüz kasları, bakış hedefi ve kumaşın eklem üstünde kırışması gerekiyor.
2. **Şehirde tekrar hissi** uzak cephelerde ve bina içlerinde belirgin. Elle tasarlanmış, girilebilir katlar ve mahalleye özel sokak kullanımı fark yaratır.
3. **Ağır yıkımda kararlılık** için birden fazla kulenin yan yana devrildiği uzun oturumları farklı ekran kartları ve telefonlarda ölçmek gerekiyor. Büyük boşluklu katların tek kutuyla temsili de çarpışma hassasiyetini sınırlıyor.
