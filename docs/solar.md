# Solar • Şafak

[Solar ile Kül Meydanı’nda oyna](https://aliozzkkan.github.io/yikim-kahramani/?mod=mahalle&hero=solar&isik=day&v=163) · [Serbest uçuşa geç](https://aliozzkkan.github.io/yikim-kahramani/?mod=serbest&harita=hollywood&hero=solar&isik=day&v=163) · [14 saniyelik videoyu izle](https://aliozzkkan.github.io/yikim-kahramani/docs/solar163.mp4) · [Blender dosyasını indir](https://github.com/aliozzkkan/yikim-kahramani/raw/refs/heads/main/tools/Solar.blend)

![Solar'ın miğferi, göğüs zırhı, omuz kanatçıkları ve katlı pelerini](solar163.jpg)

## Oyunda dene

**Kahramanlar** ekranında Solar’ı seç. Modeli sürükleyerek döndür ve **Yakın plan** ile miğferi incele. **Uçuş** kalkıştan frenlemeye kadar döner. **Lazer** düğmesi iki gözün nasıl tek hedefe baktığını gösterir.

- **Uçuş** için serbest modda yüksel, ileri git ve **V** ile hızlan. Tek kolla süzülme, iki kolla hızlanma ve frenleme arasında geçerken bacaklarla pelerinin birbirinden farklı zamanlarda toparlanmasını izle.
- **Yumruk** için **J** veya sol tık kullan. Kül Meydanı’nda yakın mesafede aynı rakibe art arda vur. Aparkatta dizler bükülür, gövde yukarı kalkar ve arka topuk yerden ayrılır.
- **Isı lazeri** için **F** veya sağ tık basılı tut. Vizördeki iki ışık nişan noktasında birleşir. Dışarıdan izlemek için **T** ile kamerayı değiştir. İlk yüzeydeki parlama ışın duvarı deldikten sonra da temas noktasını izler.
- **Güneş huzmesi** için **B** kullan. Omuzlardaki kanatçıklar açılır. Işın, miğferden dar çıkar ve halkaların içinden genişleyerek ilerler.

Can, zırh, hasar, enerji tüketimi, menzil, uçuş hızları ve bekleme süreleri önceki sürümle aynı. Videoda hareketleri incelemek için stüdyo ışığı, takip kamerası ve yavaş çekim kullanıldı.

## Model ve hareketler

[Blender 4.3 sahnesinde](../tools/Solar.blend) Şafak iskeletini seçip Action Editor’ı aç. 81 kemiğin 21’i pelerini hareket ettirir. [Oyun modeli](../assets/solar.glb) 23.512 üçgendir. Çizici, 12 malzemeyi tek gövde çiziminde birleştirir. Birinci şahısta aynı modelin kol, bilek ve parmakları kullanılır.

| Hareket | Blender klipleri | Oyunda ne belirliyor |
| --- | --- | --- |
| Duruş ve havada bekleme | Breath, Hover | Zemin teması |
| Kalkış ve uçuş | Takeoff, Cruise | İvme, hız ve gövde eğimi |
| Süper hız ve fren | Sunrush, Brake | Hız kademesi ve yavaşlama |
| Yumruk ve aparkat | Jab, Cross, Uppercut | Aktif kol ve yakın dövüş serisi |
| Isı lazeri | Focus, Ray | Tetiğin basılı kaldığı süre ve isabet noktası |
| Güneş huzmesi | Helios | Özel gücün zamanlayıcısı |

## Yeniden üretme

Node.js 22 veya üstü, npm ve Blender 4.3 ile proje kökünde çalıştır. Betik, oyun dosyasını yeniler ve düzenlenebilir sahnenin yeni bir kopyasını yazdırır.

```sh
npm --prefix tools ci
sh tools/solar.sh "$PWD/Solar-kopya.blend"
node --test tests/solar.test.mjs tests/titan.test.mjs
```
