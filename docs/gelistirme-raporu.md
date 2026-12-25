# Yıkım Kahramanı geliştirme raporu · Sürüm 154

[Güncel rapor · Kırılma Hattı](kirilma-hatti.md)

**Karşılaştırma sürümü** `cc6d2c3` · **Kapsam** Tarayıcı istemcisi, fizik işçisi ve tek dosyalık oyun

Bu sürümde uçuşun ağırlığı, rakiplerin okunabilirliği ve şehrin ışığı üzerinde çalıştık. En büyük ölçülebilir kazanım, Hollywood testinde kare başına çizilen üçgen sayısının %51,6 azalması oldu. Yazılımla çizim yapan bulut tarayıcısı hâlâ akıcı bir oyun deneyimi sunmuyor.

## Oyunda neler değişti?

### Arena’da savunma ve tekrar oynama

Rakibin üzerinde görünür hale gelen çizgi saldırıya ne kadar kaldığını gösterir. Çizgi turkuaza döndüğünde rakibe dönüp **Z** tuşuna, oyun kolunun sol yön tuşuna veya dokunmatik **KONTRA** düğmesine bas. Hamle 8 enerji harcar. 0,36 saniye içinde önden gelen ilk bot isabetini geri çevirir. Başarıda 16 enerji geri gelir, şok dalgası hemen kullanılabilir ve zırhsız saldırgan 12–34 hasar alıp bir saniye sersemler.

Savunma 120 derecelik alanı kapsar ve 1,8 saniyede yenilenir. Dronlar, arkadan gelen darbeler ve çevrimiçi rakipler kapsam dışıdır. Çevrimiçi paket biçimi aynı kaldı.

Zafer, üç başarılı kontra ve en fazla 120 saniyede bitirme birer yıldız getirir. Ek yıldızlar için zafer gerekir. Oyun, en hızlı zaferi tarayıcıda şehir, kahraman, zorluk ve dron seçimine göre ayrı tutar. Süre ve kontra sayacı maç içinde görünür.

### Hareket, görüntü ve efektler

- İleri, yan ve geri uçuş açısı artık hızın bakış yönüne göre bileşenlerinden hesaplanıyor. Bu açı aynı karede çarpışma gövdesine de uygulanıyor. İvme, fren ve yan kayma omuzlara, dizlere ve pelerine yansıyor. Yumruklar iki kol arasında değişiyor.
- İki omuzdan çıkan uçuş izleri kahramanın rengini izliyor. Darbe, cam kırılması, patlama ve özel güçlerde kıvılcımlar hız kaybederek düşüyor. Kamera darbesi bir sonraki takip konumuna eklenmiyor.
- **Ayarlar → Şehir ışığı** ile gerçekçi stilde gün batımı veya gündüz seçilebiliyor. Varsayılan gün batımı, gökyüzü tonunu, güneş açısını, sisi, pencere ışıklarını ve yol yansımalarını birlikte değiştiriyor. Cam ve asfalttaki şehir yansıması açılıştaki görüntüye dayanıyor. Yıkımı anlık olarak yansıtmıyor.

### Ses

Mevcut ses malzemesi kullanıldı. Yapıların kat sınırları, kaynakla kamera arasında engel olup olmadığını belirliyor. Sağlam cephe yüksek frekansları ve ses düzeyini daha çok azaltıyor. Hasarlı yapılarda tek tek deliklere bakılmadığı için etki yaklaşık. En yakın dronun yaklaşma veya uzaklaşma hızı perdesini değiştiriyor. Yardım çağrısı sırasında ortam ve darbe sesleri kısılıyor. **Çevre sesleri** kaydırıcısı şehir, kıyı, dron ve rüzgâr düzeyini ana sesten ayrı ayarlıyor.

## Performans

Kamera dışındaki yol kesimlerini, kaldırımları ve Hollywood bina kümelerini ayıkladık. Uzak araçların çizim modeli sadeleşti. Görünürlük değişmeden yol indisleri yeniden yüklenmiyor. Uçuş izleri sabit kapasiteli tampon kullanıyor. Yazılımla çizimde zemin için daha hafif malzemeler seçildi.

| Ölçüt | Önce | Sonra | Değişim |
|---|---:|---:|---:|
| Üçgen / kare, medyan | 109.746 | 53.090 | −%51,6 |
| Çizim çağrısı / kare, medyan | 39 | 39 | Aynı |
| Kare süresi, medyan | 193,15 ms | 182,20 ms | −%5,7 |
| Kare süresi, 90. yüzdelik | 233,8 ms | 203,7 ms | −%12,9 |
| Ortalama kare hızı | 5,15 FPS | 5,57 FPS | +%8,0 |

**Ölçüm yöntemi.** Chromium 156, SwiftShader, 1280 × 720 pencere, 0,58 çizim oranı, otomatik kalitenin en düşük seviyesi. Hollywood serbest yıkım başlangıcında Solar sabit durdu. İki sürümde de gündüz, 26 ayrıntılı bina, kapalı dronlar ve sessiz tarayıcı kullanıldı. Sıra eski, yeni, yeni, eski şeklindeydi. Her turda 10 ısınma karesinin ardından 36 kare aralığı ölçüldü. Her sürüm için 72 aralık alındı. Ortalama FPS, kare sayısının geçen süreye bölümüdür. 90. yüzdelik, ölçülen aralıkların %90’ının altında kaldığı süreyi gösterir.

Tek bir sabit sahne için kısa bir örneklem alındı. Araç dağılımı ve makine yükü turlar arasında değişebilir. Bu sonuçlar gerçek ekran kartında, toplu yıkımda veya telefonda beklenen kare hızını belirlemez.

## Doğrulama ve sonraki işler

74 oyun testi ve 4 ağ testi geçti. Chromium’da beş senaryo hatasız tamamlandı. Hollywood’da klavyeyle, İstanbul’da dokunmatik ekran öykünmesiyle kontra denendi. Manhattan’da uçuş ve özel güç, tek dosyalık sürümde ilk HTTP yüklemesinin ardından ağ kapalıyken oynanış ve son olarak yerel çok oyunculu sunucuya bağlantı doğrulandı.

Üç dalgalı zafer simülasyon testinde, üç yıldız ekranı ve rekor kaydı ise tarayıcıda kontrollü bir maç sonu durumuyla sınandı. Tarayıcı 24 mevcut ses örneğini yükledi. Testler sessiz çalıştığı için dinleme kalitesi, fiziksel oyun kolu ve gerçek telefon performansı henüz doğrulanmadı.

Otomatik testleri proje kökünde `node --test tests/*.test.mjs` ve `npm --prefix server test` ile çalıştır. `npm --prefix tools run build` tek dosyalık sürümü üretir. Kaynak sürümde F3 tuşu çizim ve fizik ölçümlerini gösterir.

1. **Önce gerçek cihaz bütçesi.** Aynı rotayı masaüstü ve telefonda en az 60 saniye kaydet. Hedef 60 FPS için 16,7 ms, 30 FPS için 33,3 ms. Uçuşu, zincirleme bina çöküşünü ve çok oyunculu sahneyi ayrı ölç.
2. **Temas ve yıkım.** Enkaz altında kaymayı azaltmak için ayak ve el temaslarını iskelet üzerinde çöz. Malzemeye göre kırık kenar ve kalıcı hasar izlerinin maliyetini ölç. Sonraki kalite artışını en pahalı sahnenin çizim süresine göre seç.
3. **Denge ve ses.** Her kahramanın kontra başarısını üç zorlukta gerçek oyuncularla ölç. Kulaklık ve telefon hoparlöründe yardım çağrısının anlaşılabilirliğini karşılaştır. Çevrimiçi kontrayı ancak gecikme telafisi ve iki istemcili doğrulama tasarlandıktan sonra ekle.
