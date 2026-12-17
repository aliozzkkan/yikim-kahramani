# 🦸 Yıkım Kahramanı

**Tarayıcıda çalışan, her şeyin yıkılabildiği bir süper kahraman oyunu.**
Gerçek **Hollywood**, **İstanbul Boğazı** ya da **New York Manhattan** haritası üzerinde uç, binaları lazerle kes, süper hızla bir mahalleyi yerle bir et.
Tek başına Lois'i kurtar, serbest modda sadece yık ya da **çok oyunculu** modda arkadaşlarınla aynı şehirde Lois'i ilk bulan olmak için yarış.

### ▶️ Oyna: [Hollywood](https://aliozzkkan.github.io/yikim-kahramani/) · [İstanbul](https://aliozzkkan.github.io/yikim-kahramani/?harita=istanbul) · [Manhattan](https://aliozzkkan.github.io/yikim-kahramani/?harita=manhattan) · [👥 Çok oyunculu](https://aliozzkkan.github.io/yikim-kahramani/?mod=cok&harita=manhattan)

Kurulum gerekmez. Fare ve klavyeyle, **oyun koluyla** ya da telefonda **dokunmatik** düğmelerle oynanır; 3D ses için kulaklık önerilir.

![Yıkım Kahramanı](docs/kapak.jpg)

> Bir hafta sonu projesi olarak [Three.js](https://threejs.org) ve [Rapier](https://rapier.rs) ile yapıldı.
> Kurulum yok, derleme yok: düz HTML + JavaScript.

| | |
|---|---|
| ![Hollywood: Capitol Records kulesi](docs/hollywood.jpg) | ![İstanbul: Boğaz ve köprü](docs/istanbul.jpg) |
| ![Capitol Records kulesi (gerçekçi stil)](docs/capitol-records.jpg) | ![Chinese Theatre (gerçekçi stil)](docs/chinese-theatre.jpg) |
| ![El Capitan Theatre ve Hollywood Bulvarı](docs/el-capitan.jpg) | ![Hollywood sokakları](docs/sokak.jpg) |

### 🇹🇷 İstanbul haritası

| | |
|---|---|
| ![Ortaköy kıyısı ve Boğaziçi Köprüsü](docs/istanbul-bogaz.jpg) | ![Boğaz'da konteyner gemisi ve dümen suyu](docs/istanbul-gemi.jpg) |
| ![Asya yakası mahalleleri ve tepelere uzanan şehir](docs/istanbul-asya.jpg) | ![Askıları kesilen köprüden düşen tabliye](docs/istanbul-kopru.jpg) |

Ortaköy ile Beylerbeyi arası, gerçek OpenStreetMap verisiyle:

- **Boğaziçi (15 Temmuz Şehitler) Köprüsü:** gerçek güzergâhında. 165 m kuleleri, ana kabloları ve zikzak askı halatları var. Yıkılabilir: askıları kesersen tabliyenin o bölümü Boğaz'a düşer.
- **Boğaz'da gemi trafiği:** tankerler, konteyner gemileri ve sarı bacalı şehir hatları vapurları iki yönde ilerliyor. Lazerle, yumrukla, süper hızla ya da üstüne araba fırlatarak vurursan gemi patlıyor, yan yatıp batıyor. Bir süre sonra yenisi geliyor.
- **Çırağan ve Beylerbeyi sarayları**; Ortaköy, Beşiktaş, Beylerbeyi ve Kuzguncuk sokakları.
- **Kiremit çatılı apartmanlar**: balkonlar, demir korkuluklar, pencere denizlikleri. Çatılar da yıkılabilir.
- **Ufka uzanan şehir:** harita dışındaki yamaçlarda binlerce çatı ve koru. Yalnızca görüntü oldukları için tek seferde çiziliyorlar.
- **Deniz:** üç katmanlı dalga dokusu, kıyıda sığ su rengi ve köpük, gemilerin arkasında dümen suyu. Kıyı boyunca bağlı tekneler, Boğaz üzerinde martılar, köprü kulelerinde ikaz lambaları. Suyun altına dalınca görüş değişiyor.
- OSM'de eksik girilmiş mahalleler (özellikle Asya yakası) boş arsalara yerleştirilen yıkılabilir apartmanlarla dolduruldu.

Haritayı başlangıç ekranındaki **Ayarlar → Harita** menüsünden ya da adrese `?harita=istanbul` ekleyerek seçebilirsin.

### 🗽 New York: Manhattan (Midtown)

![Bryant Park ve Midtown Manhattan, gerçekçi görünüm](docs/manhattan-midtown.jpg)

Manhattan ilk açılışta **Gerçekçi** stili kullanır. Daha önce **Stilize** seçtiysen Ayarlar → Görsel stil bölümünden değiştirebilirsin. Bina cepheleri, camlar ve gün batımı ışığı bu haritaya özeldir. Uzak trafikteki araçlar ve ek park ağaçları yalnızca görseldir. Düşük kalite ayarlarında uzak trafik çizilmez.

Yüksek uçuşta her iki stilde de Hudson ve East River kıyıları görünür. New York kıyıları [NYC Department of City Planning, Borough Boundaries](https://data.cityofnewyork.us/d/gthc-hcne) verisinden çizildi. New Jersey kıyısı, park içindeki ayrıntılar ve oyun alanının dışındaki yapılar temsili. Bu alanlar yalnızca manzara için kullanılır.

Gerçekçi stilde camlar, başlangıçta alınan şehir görüntüsünü bakış yönüne göre yansıtır. Camdaki şehir görüntüsü yıkımla birlikte güncellenmez. Uzak gölgeler hasarla birlikte yenilenir. Yüksek uçuşta sağlam binaların iç katları gizlenir, yıkım fiziği aynı kalır.

Times Square, Bryant Park, Grand Central, Empire State ve Chrysler çevresi: OpenStreetMap'teki **gerçek bina yükseklikleriyle** 4.000'den fazla bina.

- Manhattan'ın cadde ızgarası 29° dönük olduğu için harita bu açıyla çevrildi; bloklar ve binalar sokaklara tam oturur.
- **Empire State** kademeli gövdesi ve anteniyle, **Chrysler** paslanmaz çelik taç halkaları ve sivri tepesiyle; One Vanderbilt ve Bank of America Tower antenleriyle.
- **Times Square** çevresindeki cephelerde renkli dev ekranlar, sokaklarda sarı taksiler, harita dışında ufka uzanan New York silueti.
- Gökdelenler kolon-kiriş iskeletiyle tamamen yıkılabilir. Bellek ve akıcılık için ayrıntılı iskelet en fazla 70 kata kadar kurulur, en yüksek kuleler süslemeyle tamamlanır. Büyük kuleler ancak yaklaşınca ayrıntılı kurulur.

---

## 🕹️ Oyun modları

Başlangıç ekranındaki mod kartlarından ya da adres çubuğundan (`?mod=`) seçilir. Üç harita da her modda oynanabilir.

| Mod | Adres | Ne yapıyorsun? |
|---|---|---|
| **Görev** (varsayılan) | — | Lois'i parazitli sesinden yararlanarak bul ve kurtar; onu öldürürsen kaybedersin. |
| **Serbest yıkım** | `?mod=serbest` | Lois yok, görev yok, oyun sonu yok. Yıktıkça puan, ara vermeden yıkarsan kombo çarpanı. |
| **Yıkım yarışı** | `?mod=yaris` | 2 dakikada en çok puan. Kombo ×10'a kadar çıkar, araba patlatmak +60, dron düşürmek +300. Rekorun tarayıcıda saklanır. |
| **Çok oyunculu** | `?mod=cok` | Siteye giren herkes aynı şehirde doğar. Lois'i **ilk bulan +100 puan** alır, sonra Lois yeni bir yere saklanır. Senin yüzünden ölen her sivil **−10**, Lois'i öldürürsen **−50**. |

### 👥 Çok oyunculu nasıl çalışıyor?

- **Röle sunucusu:** oyun GitHub Pages'ten yayınlanır, oyuncular ise kendi sunucumuza (`wss://vps.appnor.io/yikim`, kodu `server/`) WebSocket ile bağlanır. Sunucu yalnızca odaları tutar ve mesajları iletir; oyun mantığı tarayıcılarda kalır. Doğrudan bağlantı gerekmediği için katı ağlarda da çalışır.
- **Yedek yol:** sunucuya birkaç saniyede ulaşılamazsa oyun eski sunucusuz yola düşer: tarayıcılar birbirini [Trystero](https://github.com/dmotz/trystero) ile herkese açık Nostr röleleri üzerinden bulur ve veri doğrudan **tarayıcıdan tarayıcıya (WebRTC)** akar (`net-p2p.js`).
- **Lobiler:** her haritanın sürekli açık tek bir lobisi var, en fazla 10 kişi. Menüde her lobide kaç kişi olduğu görünür. Lobi doluysa tek başına oynarken sırada beklersin, yer açılınca otomatik girersin. Sağ üstteki tabloda oyuncular, puanlar ve gecikme görünür. İsmini ayarlardan değiştirebilirsin.
- **Fizik her bilgisayarda yerel çalışır:** ağdan yalnızca oyuncu konumları ve hareketler gelir (yumruk, lazer, süper hız, araba tutma ve fırlatma). Başkasının yıktığı bina senin ekranında da aynı fizikle yıkılır; uçuşan küçük enkaz her ekranda biraz farklı düşebilir.
- **Ev sahibi:** odadaki en eski oyuncu Lois'in yerini seçer ve "ilk bulan" kararını verir. O çıkarsa görev bir sonrakine geçer.
- **Sonradan katılan oyuncu** şehrin o anki yıkık hâlini ev sahibinden alır.
- **Sınırlar:** sunucu yalnızca ileti aktarır, oyunu denetlemez; bu yüzden hileye açıktır. Yedek (sunucusuz) yolda çok katı ağlarda bağlantı kurulamayabilir.
- **Yerel deneme:** `cd server && npm install && npm start`, sonra oyunu `?mod=cok&sunucu=ws://localhost:8300` ile aç.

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
| X | Yere çakıl: havadan dümdüz aşağı dalar; ne kadar yüksekten başlarsan şok dalgası o kadar geniş (en yüksekten bir mahalleyi siler) |
| V | Her basışta süper hız artar (150 → 300 → 450 m/sn). Dördüncü basışta veya enerji bitince kapanır. |
| T | Kamera: normal / uzak takip / birinci şahıs |
| R | Şehri yeniden kur |
| Esc | Duraklat |
| F3 | Performans bilgisini göster / gizle |

Lazer, röntgen, yumruk, şok dalgası ve fırlatma **enerji** harcar; enerji yavaşça dolar.

**Oyun kolu:** Start ile başla. Sol çubuk uçuş, sağ çubuk bakış, A/B yüksel-alçal, X yumruk, Y şok dalgası, RT lazer, LT hızlı uçuş, RB süper hız, LB röntgen.
**Dokunmatik:** solda uçuş çubuğu, ekranı sürükleyerek bakış, sağda yetenek düğmeleri.

### Zorluk, dronlar ve rekorlar

- **Zorluk** (görev modu): Kolay (süre sınırı yok), Normal (7 dakika, 2 dron), Zor (4 dakika, 4 dron, enerji daha yavaş dolar).
- **Düşman dronlar** çevrende döner ve enerjini emen ışın atar; hızlı uçarsan ıskalarlar. Yumruk, lazer, şok dalgası, süper hız ya da patlamayla düşürülür. Ayarlardan kapatılabilir.
- En iyi görev süren ve yarış rekorun harita başına tarayıcında saklanır ve menüde görünür.
- Çok oyunculuda yumruğun ve şok dalgan diğer oyuncuların enerjisini azaltır.

---

## ✨ Öne çıkanlar

- **Gerçek yapısal yıkım:** binalar kolon-kiriş iskeleti, döşeme ve tuğla/sıva/cam cephe panellerinden oluşuyor. Taşıyıcı kolonlar kırılmadıkça bina ayakta kalıyor. Kırılınca katlar sırayla üst üste çöküyor ve enkaz yığını oluşuyor.
- **Bıçak gibi kesen lazer:** ışın duvarları delip geçiyor ve süpürdüğün çizgi boyunca yapıyı kesiyor (300 m menzil).
- **Gerçek Hollywood haritası:** sokaklar, yollar, bina tabanları ve ağaçlar OpenStreetMap'ten geliyor. Walk of Fame yıldızları, palmiyeli bulvarlar, park alanları ve tepelerde dev bir şehir yazısı var.
- **Simgesel yapılar:** Capitol Records (yuvarlak kule, plak yığını güneşlikleri, kırmızı ışıklı anten), Chinese Theatre (pagoda çatı, dikilitaşlar), El Capitan, Pantages ve Roosevelt Hotel. Hepsi yıkılabilir.
- **Süper hız modu:** ses duvarı patlaması, arkada buhar izi ve geçtiğin koridordaki her şeyin savrulması.
- **Ayrı iş parçacığında fizik:** simülasyon bir Web Worker'da çalışıyor. Ağır yıkım anlarında bile kamera ve kahraman akıcı hareket ediyor.
- **İki görsel stil:** *Stilize* (Hollywood ve İstanbul’da varsayılan) ve *Gerçekçi* (Manhattan’da varsayılan). Stilize stilde üç bantlı toon ışıklandırma, ressamsı fırça lekeli çimen ve arazi, sıcak bir palet, el yapımı gökyüzü ve çizgi film tarzı dalga köpükleri var. Gerçekçi stilde fiziksel tabanlı (PBR) malzemeler ve gökyüzü yansımaları kullanılıyor. Seçim yalnızca görünümü değiştirir, fizik ve oyun kuralları aynı kalır (Ayarlar → Görsel stil).
- **Performans ayarları:** görüş alanı dışında kalan şehir parçaları hiç çizilmiyor. Uzak binalar basit şekillerle toplu olarak çiziliyor, yakındakiler ayrıntılı kuruluyor. FPS'e göre otomatik kalite ve "Görüş mesafesi" ayarı var.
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
terrain.js        arazi ve deniz (iki iş parçacığının ortak kullandığı)
city.json         Hollywood haritası (OpenStreetMap'ten üretildi)
istanbul.json     İstanbul / Boğaz haritası (deniz ızgarası, köprü, gemi rotaları dahil)
manhattan.json    New York / Midtown Manhattan haritası (gerçek bina yükseklikleri)
midtown.js        Manhattan ışığı, cepheleri ve uzak manzarası
assets/           Manhattan görsel dokuları ve uzak binaların konumları
net.js            çok oyunculu ağ katmanı (VPS röle sunucusu, WebSocket)
net-p2p.js        yedek ağ katmanı (Trystero / WebRTC, sunucusuz)
server/           çok oyunculu röle sunucusu (Node.js + ws)
data/             ham OSM verisi + harita üretme betikleri (build_city.py, build_istanbul.py, build_manhattan.py)
sounds/           Lois'in ses kayıtları
```

- **İki iş parçacığı:** `sim.js` saniyede ~60 kez dünyayı günceller ve yalnızca *değişen* model satırlarını ana iş parçacığına gönderir. Ana iş parçacığı çizer, aradaki takılmaları hız tahminiyle yumuşatır.
- **Bina akışı:** her bina önce hafif bir kayıt olarak durur. Oyuncu yaklaşınca detaylı iskelet ve cephe kurulur, daha da yaklaşınca çarpışma kutuları kare başına bütçeyle eklenir. Uzaklaşınca bu adımlar tersine işler.
- **Hücre havuzları:** detaylı binalar 120 m'lik hücrelere ayrılır. Her hücre tek bir instanced çizim olduğu için görüş alanı ve gölge dışındaki hücreler hiç çizilmez.
- **Taşıyıcı analizi:** her hasardan sonra zemindeki kolonlardan başlayan bir arama, hangi elemanların hâlâ taşındığını bulur. Boşta kalanlar tek parça "çöken blok" olarak düşer ve altındakini ezer.

### Haritayı yeniden üretmek

`data/` altındaki `*_osm.json` dosyaları Overpass API'den indirilmiş ham OSM verisidir. Haritaları yeniden üretmek için:

```bash
cd data && python3 build_city.py        # Hollywood -> city.json
cd data && python3 build_istanbul.py    # İstanbul  -> istanbul.json
cd data && python3 build_manhattan.py   # Manhattan -> manhattan.json
```

İstanbul betiği kıyı çizgilerinden (OSM kuralı: kara solda, deniz sağda) 8 m'lik bir deniz ızgarası çıkarır. Ayrıca Boğaz'ın orta hattından iki gemi rotası hesaplar.

---

## 🗺️ Yol haritası (katkılara açık)

- [x] Puan / kombo / rekor sistemi ve zorluk seviyeleri
- [x] Ana menü, duraklatma, oyun kolu ve dokunmatik desteği
- [x] Arka plan müziği, toz bulutları, düşman dronlar
- [ ] Daha fazla görev türü: yangın söndürme, düşen araçları yakalama
- [ ] Gece/gündüz döngüsü, bloom ve ortam gölgesi
- [ ] İskelet animasyonlu kahraman ve yaya modelleri (glTF)
- [ ] Oynanış videosu

---

## 📜 Lisans

- **Kod:** [MIT](LICENSE). Dilediğin gibi kullan, değiştir, paylaş.
- **Harita verisi** (`city.json`, `istanbul.json`, `manhattan.json`, `data/`): © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) lisanslı.
- **Kütüphaneler:** [Three.js](https://github.com/mrdoob/three.js) (MIT), [Rapier](https://github.com/dimforge/rapier.js) (Apache-2.0), [Trystero](https://github.com/dmotz/trystero) (MIT).
- **Sesler:** Lois'in sesi macOS konuşma sentezi ile üretildi. Efekt sesleri oyun içinde Web Audio ile sentezleniyor.

Oyunda her şey yıkılabildiği için ibadet yerleri (cami, kilise, sinagog, tapınak, türbe) haritalara bilerek alınmadı; o parsellere bina konmaz.

Bu proje hayran işi, ticari olmayan bir hafta sonu deneyidir; herhangi bir film, çizgi roman ya da şirketle bağlantısı yoktur. Gerçek mekân adları yalnızca konumları tarif etmek için kullanılır.
