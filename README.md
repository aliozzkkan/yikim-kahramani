# 🦸 Yıkım Kahramanı

**Tarayıcıda çalışan, her şeyin yıkılabildiği bir süper kahraman oyunu.**
Gerçek Hollywood haritası üzerinde uç, binaları lazerle kes, süper hızla bir mahalleyi yerle bir et.
Ama dikkat: şehirde bir yerde saklanan **Lois**'i yanlışlıkla öldürürsen kaybedersin.

### ▶️ [Hemen tarayıcında oyna](https://aliozzkkan.github.io/yikim-kahramani/)

Kurulum gerekmez. Masaüstü bilgisayarda, fare ve klavyeyle oynanır; 3D ses için kulaklık önerilir.

> Bir hafta sonu projesi olarak [Three.js](https://threejs.org) ve [Rapier](https://rapier.rs) ile yapıldı.
> Kurulum yok, derleme yok: düz HTML + JavaScript.

| | |
|---|---|
| ![Capitol Records kulesi](docs/capitol-records.jpg) | ![Chinese Theatre](docs/chinese-theatre.jpg) |
| ![El Capitan Theatre ve Hollywood Bulvarı](docs/el-capitan.jpg) | ![Hollywood sokakları](docs/sokak.jpg) |

---

## 🎮 Oyun

Lois şehirdeki binalardan birinde saklanıyor ve arada bir yardım için bağırıyor.
Sesi binalar yüzünden **boğuk ve parazitli** geliyor. Bina yıktıkça ses netleşiyor, ama yıktıkça onu öldürme riskin de artıyor.

- 🎧 **Kulaklık tak:** ses 3D (HRTF). Lois'in sağda mı solda mı, yukarıda mı aşağıda mı olduğunu kulağınla bulabilirsin.
- 🩻 **Röntgen** duvarların ardındaki insanları gösteriyor, ama Lois'i diğer sakinlerden ayırt etmek sana kalıyor.
- 💥 Lazerin ona değerse, süper hızla ona çarparsan, yakınında patlama olursa ya da bulunduğu kat çökerse **oyun biter**.

### Kontroller

| Tuş | Ne yapar |
|---|---|
| Fare | Etrafa bak / yön ver |
| W A S D | Uç |
| Boşluk / C | Yüksel / alçal |
| Shift | Süper hız (kolonları da kırar) |
| Sol tık | Süper yumruk |
| Sağ tık veya F (basılı) | Isı görüşü: duvarları bıçak gibi keser, arabaları patlatır |
| E | Şok dalgası |
| Q (basılı) | Röntgen: yakındaki tüm insanları duvar ardından gösterir |
| G | Araba ya da insan tut / fırlat (havadakileri yakalayabilirsin) |
| V | Süper hız modu: ses duvarını aşar, enerji bitene kadar geniş bir alanı yıkar |
| T | Kamera: normal / uzak takip / birinci şahıs |
| R | Şehri yeniden kur |
| Esc | Duraklat |

Lazer, röntgen, yumruk, şok dalgası ve fırlatma **enerji** harcar; enerji yavaşça dolar.

---

## ✨ Öne çıkanlar

- **Gerçek yapısal yıkım:** binalar kolon-kiriş iskeleti, döşeme ve tuğla/sıva/cam cephe panellerinden oluşuyor. Taşıyıcı kolonlar kırılmadıkça bina ayakta kalıyor. Kırılınca katlar sırayla üst üste çöküyor ve enkaz yığını oluşuyor.
- **Bıçak gibi kesen lazer:** ışın duvarları delip geçiyor ve süpürdüğün çizgi boyunca yapıyı kesiyor (300 m menzil).
- **Gerçek Hollywood haritası:** sokaklar, yollar, bina tabanları ve ağaçlar OpenStreetMap'ten geliyor. Walk of Fame yıldızları, palmiyeli bulvarlar, park alanları ve tepelerde dev bir şehir yazısı var.
- **Simgesel yapılar:** Capitol Records (yuvarlak kule, plak yığını güneşlikleri, kırmızı ışıklı anten), Chinese Theatre (pagoda çatı, dikilitaşlar), El Capitan, Pantages ve Roosevelt Hotel. Hepsi yıkılabilir.
- **Süper hız modu:** ses duvarı patlaması, arkada buhar izi ve geçtiğin koridordaki her şeyin savrulması.
- **Ayrı iş parçacığında fizik:** simülasyon bir Web Worker'da çalışıyor. Ağır yıkım anlarında bile kamera ve kahraman akıcı hareket ediyor.
- **Performans ayarları:** görüş alanı dışında kalan şehir parçaları hiç çizilmiyor. Uzak binalar tek kutu olarak çiziliyor, yakındakiler detaylı kuruluyor. FPS'e göre otomatik kalite ve "Görüş mesafesi" ayarı var.
- **İsteğe bağlı sivil halk:** kaldırımlarda yürüyen yayalar (ayarlardan açılır).

---

## 🚀 Çalıştırma

Oyun statik dosyalardan oluşuyor, ama tarayıcılar `file://` üzerinden modül ve Worker açmaya izin vermediği için basit bir yerel sunucu gerekiyor:

```bash
git clone https://github.com/aliozzkkan/yikim-kahramani.git
cd yikim-kahramani
python3 -m http.server 8765
```

Ardından tarayıcıda **http://localhost:8765** adresini aç.
(Node kullanıyorsan `npx serve .` da olur.)

Güncel bir Chrome, Edge ya da Firefox önerilir. Three.js ve Rapier CDN'den yüklendiği için ilk açılışta internet bağlantısı gerekiyor.

---

## 🧱 Nasıl çalışıyor?

```
index.html        arayüz, ayarlar, yükleme ekranı
game-mt.js        ana iş parçacığı: çizim (Three.js), ses (Web Audio), giriş, kamera, efektler
sim.js            Web Worker: fizik (Rapier), bina yapısı ve yıkım, oyun kuralları
city.json         OpenStreetMap'ten üretilmiş oyun haritası
data/             ham OSM verisi + harita üretme betiği (build_city.py)
sounds/           Lois'in ses kayıtları
```

- **İki iş parçacığı:** `sim.js` saniyede ~60 kez dünyayı günceller ve yalnızca *değişen* model satırlarını ana iş parçacığına gönderir. Ana iş parçacığı çizer, aradaki takılmaları hız tahminiyle yumuşatır.
- **Bina akışı:** her bina önce hafif bir kayıt olarak durur. Oyuncu yaklaşınca detaylı iskelet ve cephe kurulur, daha da yaklaşınca çarpışma kutuları kare başına bütçeyle eklenir. Uzaklaşınca bu adımlar tersine işler.
- **Hücre havuzları:** detaylı binalar 120 m'lik hücrelere ayrılır. Her hücre tek bir instanced çizim olduğu için görüş alanı ve gölge dışındaki hücreler hiç çizilmez.
- **Taşıyıcı analizi:** her hasardan sonra zemindeki kolonlardan başlayan bir arama, hangi elemanların hâlâ taşındığını bulur. Boşta kalanlar tek parça "çöken blok" olarak düşer ve altındakini ezer.

### Haritayı yeniden üretmek

`data/hollywood_osm.json` Overpass API'den indirilmiş ham OSM verisidir. Başka bir bölge için aynı biçimde veri indirip şunu çalıştırabilirsin:

```bash
cd data && python3 build_city.py
```

---

## 🗺️ Yol haritası (katkılara açık)

- [ ] Daha fazla görev türü: yangın söndürme, düşen araçları yakalama, zamana karşı kurtarma
- [ ] Puan / rekor sistemi ve zorluk seviyeleri
- [ ] Gece/gündüz döngüsü, bloom ve ortam gölgesi
- [ ] İskelet animasyonlu kahraman ve yaya modelleri (glTF)
- [ ] Müzik ve şehir ortam sesleri
- [ ] Ana menü, duraklatma menüsü, gamepad ve dokunmatik desteği

---

## 📜 Lisans

- **Kod:** [MIT](LICENSE). Dilediğin gibi kullan, değiştir, paylaş.
- **Harita verisi** (`city.json`, `data/hollywood_osm.json`): © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) lisanslı.
- **Kütüphaneler:** [Three.js](https://github.com/mrdoob/three.js) (MIT), [Rapier](https://github.com/dimforge/rapier.js) (Apache-2.0).
- **Sesler:** Lois'in sesi macOS konuşma sentezi ile üretildi. Efekt sesleri oyun içinde Web Audio ile sentezleniyor.

Bu proje hayran işi, ticari olmayan bir hafta sonu deneyidir; herhangi bir film, çizgi roman ya da şirketle bağlantısı yoktur. Gerçek mekân adları yalnızca konumları tarif etmek için kullanılır.
