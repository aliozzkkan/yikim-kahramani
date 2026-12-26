# Kül Meydanı · Güçler ve birinci şahıs görünümü

[Oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=mahalle&hero=vega&v=161) · [Yetenekler ve kontroller](../README.md#kahramanlar)

## Aracı kaldırınca ne değişti?

**G** ile otomobili kaldır. İki el açılıp şasinin altına gelir. Araç eldeyken kameranın dönüşünü izler. Fırlatınca eller ileri uzanıp yeniden dövüş pozuna geçer. Görüş açısı 74 dereceyle başlar. Hız en fazla 11 derece ekler. Fırlatma anında fizik gövdesi ve görüntü aynı kamera dönüşümünü kullanır.

## Mahallede yıkım

Kül Meydanı’nda yapısal hasarın %36’sı kolonlara, %48’i kirişlere ve %65’i diğer taşıyıcılara işler. Cam ve duvarlar hâlâ daha kolay açılır. Hızlı geçişte delinen yol ve taşıyıcısı kaybolan katların çökmesi ayrı hesaplanır. Pencere önlerindeki saksılar, klima üniteleri, perdeler, balkon korkulukları ve asılı çamaşırlar ilgili cephe paneline bağlıdır.

## Denge deneyi

`node tools/denge.mjs` ile 28 eşleşme, üç uzaklık ve eşleşme başına iki yönlü 100 örnek oynatılır. Aşağıdaki değerler modeldeki ortalama kazanma yüzdeleridir. Oyun içi oyuncu verisi, performans puanı veya kalite değerlendirmesi değildir.

| Kahraman | 5 m | 19 m | 55 m | Ortalama |
|---|---:|---:|---:|---:|
| Solar | 41,2 | 44,1 | 57,5 | 47,6 |
| Titan | 76,6 | 47,2 | 25,0 | 49,6 |
| Vega | 46,5 | 50,7 | 51,4 | 49,6 |
| Volta | 61,9 | 43,9 | 46,9 | 50,9 |
| Vortex | 43,8 | 52,6 | 52,0 | 49,5 |
| Pulse | 51,8 | 55,1 | 51,4 | 52,8 |
| Eşik | 36,8 | 53,0 | 56,4 | 48,7 |
| Hüküm | 41,4 | 53,4 | 59,4 | 51,4 |

Titan’ın yakındaki gücü belirgin. Uçuş, sokak köşeleri, hareketli hedefler, salınım, itme sonucu konum değişimi ve üçüncü oyuncular modelin dışında kalıyor. Özellikle Titan’ın çatıdaki rakibe erişimini ve Eşik’in geçit dönüşünü gerçek maçta ayrıca değerlendirmek gerekir.

## Model ve efekt üretimi

Three.js ve Rapier mevcut çizim ve fizik görevlerini sürdürür. Web Audio, Pulse için ayrı mekanik ses ve Volta için elektrik akımı üretir. GLSL yüzeyleri Eşik’in geçitlerini, tekilliği ve Vortex’in kasırgasını çizer. Aynı türdeki etkiler ortak tamponlarda toplanır.

Titan’ın kayasını yeniden üretmek için Blender 4.3 ve Node.js kurulu bir bilgisayarda depo kökünden çalıştır.

```sh
npm --prefix tools ci
sh tools/boulder.sh
npm --prefix tools run build
```

Blender betiği kor çekirdeğini ve kırık bazalt yüzeylerini GLB olarak dışa aktarır. gltfpack geometriyi Meshopt ile sıkıştırır. Statik model yükleyicisi dosyayı her malzeme için tek bir örneklenmiş çizimle kullanır. Dosya açılana kadar basit kaya görünür. Sıkıştırılmış model taşınabilir HTML içinde de bulunur. Bu ilk üretim hattı statik nesneleri kapsar. İskeletli GLB aktarımı, hareket yakalama, KTX2, WebGPU ve TSL sonraki çalışmalar için açıktır.
