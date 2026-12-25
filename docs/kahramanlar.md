# Yıkım Kahramanı v159 · Sekiz kahraman ve bire bir düello

[Eşik olarak oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=arena&harita=hollywood&hero=esik&rakip=hukum&v=159) · [Hüküm olarak oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=arena&harita=hollywood&hero=hukum&rakip=esik&v=159) · [Resimli rapor](gelistirme-v159.pdf) · [Tüm kontroller](../README.md#kontroller)

![Eşik ve Hüküm için Arena seçim ekranı](menu.jpg)

**Önceki sürüm 64,8/100 · Bu sürüm 69,0/100 · Hedef 95/100**

Puan, [önceki 20 başlığın](gercekcilik.md) eşit ağırlıklı kişisel değerlendirmesidir. En büyük ilerleme karakterlerin oynanışında. El yapımı animasyon kalitesi, çevre çeşitliliği, çevrimiçi denge ve cihaz performansı hâlâ hedefin gerisinde.

## İki farklı oyun planı

**Eşik** ile **L** tuşuyla kilitlen. **F** ile rakibi yavaşlatıp **B** ile çekim alanına al. Merkezden kaçabilen rakip 0,84 saniye sonraki kapanış darbesinden kurtulur. Bombardıman başlarken **V** ile konum değiştir. Üç saniye içinde tekrar basarsan yol açıksa eski konumuna dönersin. Geçit en fazla 31 metre ileri açılır.

**Hüküm** ile rakibin çekim alanına girmeden önce **V** ile kalkan aç. İki saniye içinde en fazla 42 hasar emer. Havanın mermisi kavis çizer. Hareketli hedefin önüne nişan al. **B** ile işaretlenen alandaki vuruşların yarıçapı 11, 8 ve 5 metredir. Son vuruştan kaçmak için alanın dışına koş.

![Hüküm'ün Kale kalkanı](kale-kalkani.jpg)

## Uygulanan on adım

1. Sekiz kahramanın hız, sıçrama, dayanıklılık, silah ve güç değerleri ortak kadro dosyasında toplandı.
2. Yürüyüş, koşu, tek ve çift sıçrama, hızlı düşüş, jet yakıtı, süzülme ve sınırsız uçuş ayrıldı.
3. Çatılarda ayağın yeni konumu denetleniyor. Taşıyıcı parça ayrılınca karakter düşüyor.
4. Solar’ın sürekli lazeri korundu. Diğer yedi silahın mermisi her fizik adımında duvar, gemi, zemin ve hedeflere karşı taranıyor.
5. Eşik için dönüş noktalı geçit, yavaşlatan mühür, çekim ve kapanış hasarı eklendi.
6. Hüküm için havan, hasar emen kalkan ve daralan üçlü bombardıman eklendi.
7. İki yeni iskelet donanımı, hareket ve atış pozları, dönen mühürler, kalkan çizgileri ve özel sesler hazırlandı.
8. Duvar hasarı vuruş yönüne ve uzaklığa bağlandı. Kopan katlar boşluk oranına göre bir ile dört temas kutusu kullanıyor. Dört saniye dolunca havada kendiliğinden parçalanma kaldırıldı.
9. Arena’ya rakip seçimi, dronsuz bire bir karşılaşma ve ayrı süre rekoru eklendi. Hikâye hedefleri yerdeki kahramanlara uyarlandı.
10. Atış, zırh, kaçış, bina çarpışması, düello ve ağ mesajları test edildi. İki sürüm aynı sahnede karşılaştırıldı.

## Denge deneyi

| Kahraman | 5 m | 19 m | 55 m | Ortalama |
|---|---:|---:|---:|---:|
| Solar | %44,4 | %43,9 | %56,1 | %48,1 |
| Titan | %75,6 | %52,6 | %21,5 | %49,9 |
| Vega | %38,0 | %53,8 | %62,3 | %51,4 |
| Volta | %59,1 | %46,1 | %51,3 | %52,2 |
| Vortex | %45,9 | %48,5 | %58,4 | %50,9 |
| Pulse | %52,0 | %54,5 | %45,4 | %50,7 |
| Eşik | %39,0 | %51,9 | %55,4 | %48,8 |
| Hüküm | %46,0 | %48,6 | %49,5 | %48,0 |

Her hücre, ilgili mesafede diğer yedi rakibe karşı modellenen kazanma payıdır. Beraberlik yarım puan sayılır. 28 eşleşme × 3 mesafe × 100 ayrı rastgele sayı dizisi çifti × 2 taraf değişimi toplam 16.800 deneme eder. Eşik, Hüküm’e karşı üç mesafe birlikte değerlendirildiğinde %49,75 pay aldı.

İlk modelde Pulse’ın ortalaması %77,9, Eşik’inki %25,3 idi. Pulse’ın zırhı ilk 0,45 saniyede %75, kalan 2,55 saniyede %22 hasar azaltıyor. Eşik’in canı ve mühür hasarı yükseltildi. Diğer kahramanlarda da can ve atış hasarı ayarlandı.

Model [oyunun sayısal değerlerini](../roster.js) kullanır. İsabet ihtimali, kaçış, enerji molası ve atış sıklığı için yaklaşık kurallar uygular. Fizik, haritalar, uçuşla mesafe değiştirme, grup çatışması ve ağ gecikmesi bu modelin dışında. Titan’ın yakın ve uzak sonuçları arasındaki büyük fark, ortalamanın tek başına yeterli olmadığını gösterir. Gerçek oyuncularla maç verisi toplanmadı.

Deneyi tekrarlamak için proje kökünde `node tools/denge.mjs --pairs` çalıştır. [Simülasyon testleri](../tests/sim.test.mjs) ayrıca gerçek oyun işçisinde her kahramanın **F**, **V** ve **B** eylemlerini ve iki yöndeki düelloyu deniyor.

## Kare süresi

| Hollywood | v158 ortanca | v159 ortanca | v158 / v159 90. yüzdelik | Çizim çağrısı |
|---|---:|---:|---:|---:|
| Sokak | 122,05 ms | 118,70 ms | 221,0 / 144,3 ms | 24 / 24 |
| Araç patlamaları | 122,00 ms | 123,25 ms | 147,7 / 151,5 ms | 28 / 28 |

[Ölçüm betiği](../tools/measure-scene.py) Chromium 156 ve SwiftShader yazılımsal WebGL ile çalıştırıldı. 1280 × 720 pencere, 0,58 çizim ölçeği, en düşük kalite, gündüz ve Solar kullanıldı. İki geçişte sürüm ve sahne başına 72 kare ölçüldü. Sürelerin düşük olması daha iyi. Sokak biraz hızlandı, patlama sahnesi biraz yavaşladı. Bu ölçüm GPU’lu masaüstü veya telefon performansını doğrulamıyor.

## 95 puana kalan işler

- Gerçek cihazlarda yoğun yıkım, eşzamanlı alan etkileri ve uzun oturumlar için kare süreleri ve bellek kullanımı ölçülmeli.
- Gerçek maçlarda uçan rakiplerin menzil üstünlüğü ve bire bir taktiklerin karşı hamleleri izlenmeli.
- Yüz ifadeleri, sıçrama geçişleri, ayak kayması, yapıların iç mekânları ve enkazın komşu yapılara yük aktarması geliştirilmeli.
- İki oyunculu yerel röle test edildi. Canlı WebSocket sunucusunun yeni mesajları kabul etmesi için aynı sürümün dağıtılması gerekiyor.

## Puan kartı

| Başlık | v158 | v159 |
|---|---:|---:|
| Vücut anatomisi | 64 | 64 |
| Yüz, eller ve ayaklar | 60 | 60 |
| Animasyon geçişleri | 66 | 73 |
| Karakterlerin ayırt edilebilirliği | 72 | 86 |
| Çevre gerçekçiliği | 66 | 66 |
| Harita çeşitliliği | 62 | 62 |
| Işık ve atmosfer | 70 | 70 |
| Malzeme ve dokular | 64 | 64 |
| Yıkım fiziği | 69 | 74 |
| Patlama ve parçacıklar | 66 | 70 |
| Ses tasarımı | 63 | 68 |
| Uçuş ve kontroller | 69 | 78 |
| Dövüş | 62 | 78 |
| Rakip davranışları | 52 | 61 |
| Hikâye ve ilerleme | 55 | 57 |
| Oyun modları | 68 | 74 |
| Çok oyunculu deneyim | 58 | 59 |
| Performans | 61 | 61 |
| Menü ve arayüz | 78 | 82 |
| Mobil kullanım | 70 | 72 |
| **Ortalama** | **64,8** | **69,0** |
