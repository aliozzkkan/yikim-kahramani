# Titan ve Kül Meydanı

[Titan ile oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=mahalle&hero=titan&isik=day&v=162) · [Hareketleri izle](https://aliozzkkan.github.io/yikim-kahramani/docs/titan162.mp4) · [Blender dosyasını indir](https://github.com/aliozzkkan/yikim-kahramani/raw/refs/heads/main/tools/Titan.blend)

![Titan’ın önden, çapraz ve arkadan görünüşü](titan162.jpg)

## Oyunda dene

**T** ile arkadan görünüme geç. Sıçrarken bacaklarını nasıl topladığına, inişte dizlerine binen yüke ve art arda yumruklarda gövdenin iki yana dönüşüne bak. **V** ile omuz darbesi yap. Tekrar birinci şahsa geçtiğinde aynı hareketi sağ kolunu siper ederek yaptığını görebilirsin. **F** ile kaya fırlat, **B** ile Fay kırığı kullan. Titan’ın yetenekleri, canı, hasarı, hareket hızı ve bekleme süreleri korunuyor.

Kül Meydanı’nda kemerli fırını, cumbalı fotoğrafçıyı ve geniş saçaklı sinemayı ara. Bir dükkânın camını kırdıktan sonra aynı binanın bir yanındaki zemin kat kolonlarına art arda vur. Taşıyıcılar yeterince zayıfladığında kopma hasarlı taraftan başlayarak diğer bölümlere ilerler. Katlar yere çarptıkça parçalanır. Düşen bir kat komşu yapıya da zarar verebilir.

## Model ve hareket

Blender 4.3’te oluşturulan modelde 53 kemik ve dokuz malzeme var. Koyu kaya plakaları, bronz kenarlar, metal omuzluk ve göğüsteki ışıklı çekirdek aynı iskelete bağlı. Oyun, sıkıştırılmış [GLB dosyasını](../assets/titan.glb) açıp dokuz yüzeyi tek çizim çağrısında birleştiriyor. Ana gövde 14.158 üçgen içeriyor. Birinci şahıs görünümü aynı modelin dirsek altındaki parçalarını kullanıyor.

| Blender klibi | Oyun içi kullanım |
| --- | --- |
| Breath | Nefes ve ağırlık aktarımı |
| Stride | Adım ritmine bağlı omuz ve kol salınımı |
| Leap | Yükselme, tepe ve düşüş |
| Brace | Yere basma ve toparlanma |
| Hammer | Sağ ve sol yumruklar |
| Cast | Kaya fırlatma |
| Ram | Omuz darbesi |
| Fault | Fay kırığı |

Önizleme videosu oyunun çizicisiyle stüdyo ışığında kaydedildi. Hareketleri incelemek için zaman yavaşlatıldı ve sıçrayış yüksekliği kadraja sığacak şekilde azaltıldı. Ayakların zemine oturması, darbe tepkileri ve araç tutuşu oyun sırasında hesaplanıyor.

## Yıkım ve efektler

Kül Meydanı’ndaki 20 binanın her birine bir dükkân, renk ve kat planı tanımlandı. Altı cephe tarzı ve dört çatı biçimi var. Kepenk, tente, söve ve balkonlar bağlı oldukları panelleri izliyor.

Taşıyıcı ağından ayrılan kat bölümleri Rapier’de kendi kütleleri ve dönme hızlarıyla düşüyor. Temasa en yakın elemanlar önce kırılıyor. Büyük parçalar fizik motorunda hesaplanıyor. Küçük beton ve tuğla parçaları, çizim maliyetini sınırlamak için iki ortak grupta yerçekimi, sekme ve yığılma hesabı kullanıyor. Bu küçük parçalar oyuncuyu engellemiyor. Yakıt patlamalarında ikincil alevler gecikmeli yükseliyor. Yere yakın patlamalar sokak tozunu çevreye yayıyor.

## Kaynak dosyalar

[Blender sahnesindeki](../tools/Titan.blend) Ocak iskeletini seçip Action Editor üzerinden sekiz hareketi inceleyebilirsin. Kaynaktan yeniden üretmek için Blender 4.3, Node.js 22 ve npm kurulu olmalı. Aşağıdaki komutlar betikten yeni bir Blender sahnesi üretir ve oyunun GLB dosyasını günceller. Çıktı sahnesi ayrı bir dosyaya yazılır.

```sh
npm --prefix tools ci
sh tools/titan.sh /tmp/Titan.blend
node --test tests/titan.test.mjs
node --test --test-name-pattern='taşıyıcı kaybı|Devrilen kat' tests/sim.test.mjs
```
