# Kül Meydanı · Sürüm 160

[Hüküm ile oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=mahalle&hero=hukum&isik=dusk&v=160) · [Titan ile oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=mahalle&hero=titan&v=160) · [Eşik ile oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=mahalle&hero=esik&v=160)

**Tek oyuncu, yedi bot, tek can.** Diğer yedi kahraman kendi aralarında da savaşır. Son ayakta kalan kazanır. Mahalle arenası ayrı bir moddur. Büyük şehirler, düello ve üç dalgalı Arena menüde duruyor.

![Gün batımında Volta ile birinci şahıs görünümü](mahalle-pov.jpg)

## İlk maç

Bir hedefi görüş alanına getirip **L** ile kilitlen. **F** ile silahını, **B** ile özel gücünü kullan. Rakip yaklaştığında **J J K** ile seri vuruş ve tekme yap. Ekranda saldırı uyarısı yanınca son anda **Z** ile kontra dene. **V** kahramana özgüdür. Hüküm kalkan açar, Eşik geri dönebileceği bir geçit bırakır.

**T** ile birinci şahıs, omuz arkası ve uzak kamera arasında geçiş yap. Telefonda **KAMERA** düğmesini kullan. **M** ile açılan planda kırmızı noktalar yaşayan rakipleri, turuncu bloklar hasar almış yapıları gösterir. Harita açıkken maç durur.

![Çember daraldığında dokunmatik harita görünümü](mahalle-plan.jpg)

## Uygulanan 10 faz

| Faz | Oyunda ne değişti? | Nasıl kontrol edildi? |
|---|---|---|
| 1 · Mahalle | 120 × 120 metrelik alanda 20 yıkılabilir bina, iki ana cadde ve dört ara sokak var. Uçuş tavanı 38 metre. | Her binanın sınırlarını, doğma noktalarını ve yapıların kesişmediğini otomatik test denetliyor. |
| 2 · Sokak ve cepheler | Vitrin doğramaları, kollar, çizgili tenteler, saçaklar, çatı tabelaları, yangın merdivenleri ve kavşak mozaiği eklendi. Cephe parçaları bağlı oldukları panelle hareket ediyor. | Gündüz ve gün batımında sokak seviyesinden ve yıkım sırasında görüntüler incelendi. |
| 3 · Birinci şahıs | Sekiz kahramanın ön kolları, eldivenleri ve eldeki ekipmanı kendi modelinden geliyor. Her parmağın eklemleri kavrama ve atışa göre bükülüyor. | Her modelde üçgen seçimi, iskelet dönüşümleri, kamera değişimi ve asıl modelin korunması sınandı. |
| 4 · Hareket ve darbe | Yana gelen bir darbe omzu o yöne iter. Baş ve bilekler gecikmeli tepki verir. Karakterin yapısı toparlanma süresini etkiler. Adım, iniş ve yumruk birinci şahıs kamerasına yansır. | İki zıt yönden darbe, 30 ve 120 Hz animasyon adımlarıyla test edildi. |
| 5 · Serbest mücadele | Botlar mesafe, görüş, önceki hedef ve son saldırana göre karar verir. Alan saldırıları, zincirler ve mermiler diğer botları da vurabilir. | Botların birbirine hasar verdiği, başka birinin nakavtının oyuncuya yazılmadığı ve maçın bittiği doğrulandı. |
| 6 · Daralan alan | 15. saniyeden itibaren güvenli hacim daralır. Yüksekten uçmak da alan dışına çıkarabilir. 60. saniyede yarıçap 5 metreye iner. 75. saniyeden itibaren herkes can kaybeder. | Sınırda savrulma, dışarıda hasar, uyarı rengi, zafer ve elenme sıralaması sınandı. |
| 7 · Zincirleme yıkım | Devrilen katın eski ve yeni konumu arasındaki hacim, komşu binanın duvar ve taşıyıcılarıyla karşılaştırılıyor. Kırılma ve geri tepme temas hızına, dönmeye ve kütleye bağlı. | Rapier testinde dönen bir kat komşu yapıyı hasarladı. Uzak yapı ve ayrı kutular arasındaki boşluk korundu. |
| 8 · Ateş ve ses | Alevin dış yüzeyi dalgalanıp parçalanıyor. Yakındaki sağlam cephelere göre patlama yankısı gecikiyor. Çemberin kritik aşamalarında sesli uyarı var. | Görsel efektler tarayıcıda çalıştırıldı. Ses sistemi ve örneklerin yüklenmesi kontrol edildi. |
| 9 · Arayüz | Hedef uyarıları oyuncuya yönelen saldırıları ayırt ediyor. Son nakavtlar, kalan kişi sayısı, harita ve maç sonu sıralaması eklendi. En hızlı zafer kahraman ve zorluk başına kaydediliyor. | Masaüstünde ve dokunmatik görünümde mod seçimi, kamera, plan, sonuç ve rekor ekranları denendi. |
| 10 · Performans ve dağıtım | Mahalle kendi verisini üretiyor. Uzaktaki trafik, siviller ve dronlar devre dışı. Tabelalar bir doku paylaşıyor. Yanal çarpışmalar güncelleme başına en fazla 2.200 parça adayı inceliyor. | Oyun testleri, sunucu testleri, GitHub Pages alt dizinini taklit eden yerel sunucu ve çevrimdışı HTML paketiyle denendi. |

## Ölçümün kapsamı

Tam maç denemesinde simülasyon 60 Hz adımlarla çalıştırıldı. Otomatik kontrol en yakın hedefe dönüp silahı ve hazır yetenekleri kullandı. Maç saatine ve can değerlerine müdahale edilmedi. Her kahraman için aynı başlangıç tohumuyla normal zorlukta bir maç çalıştırıldı. İlk denemede sekiz maçın tamamı ilk 40 saniye içinde bitti. Alanın daha erken daralması ve oyuncunun karşılık verebilmesi için daralma başlangıcını 15. saniyeye aldık. Mahalledeki doğrudan savaş hasarını tüm kahramanlar için yüzde 26 azalttık. Çember hasarı bu ayarın dışında kaldı.

| Kahraman | Süre | Sıra | Kişisel nakavt | Yıkılan bina |
|---|---:|---:|---:|---:|
| Solar | 25 sn | 1 | 5 | 14 |
| Titan | 48 sn | 2 | 2 | 8 |
| Vega | 23 sn | 4 | 3 | 6 |
| Volta | 25 sn | 5 | 2 | 4 |
| Vortex | 25 sn | 4 | 2 | 4 |
| Pulse | 20 sn | 7 | 0 | 8 |
| Eşik | 39 sn | 1 | 3 | 6 |
| Hüküm | 30 sn | 1 | 3 | 8 |

Bu tablo tek bir otomatik oyun tarzıyla alınan örnek sonuçları gösterir. Kazanma oranlarını tahmin etmek için farklı oyuncularla daha fazla maç gerekir.

Sekiz maçı tekrar çalıştırmak için aşağıdaki komutu kullan.

```bash
YIKIM_TUM_KAHRAMANLAR=1 node --test --test-name-pattern='tam maç' tests/sim.test.mjs
```

Hüküm maçında aynı anda en çok 12 hareketli blok kaydedildi. Simülasyon, taşıyıcı ve cephe parçalarının yüzde 60’ından azı yerinde kalan yapıyı yıkılmış sayıyor.

Yıkım bir oyun fiziği yaklaşımıdır. Çarpışmalarda katlar sınırlı sayıda kutuyla temsil edilir. Çok yoğun göçmelerde işlem bütçesi bazı ikincil temasların atlanmasına yol açabilir. Tarayıcı denemeleri Chromium ve yazılımsal WebGL ile yapıldı. 60 Hz simülasyon adımı gerçek cihazdaki görüntü hızını ölçmez.

Testleri çalıştırmak için proje kökünde `node --test tests/*.test.mjs`, `npm --prefix server test` ve `npm --prefix tools run build` komutlarını kullan.
