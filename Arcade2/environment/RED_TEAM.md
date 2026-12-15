# Blaze Hoops • Dört saha değerlendirmesi

**Çevre ve kamera için 77/100. Hedef 85.** Bu puan, üretimi yapan modelin kullanıcı referanslarına göre eleştirel değerlendirmesidir. Dış denetçi veya alt ajan kullanılmadı. Tam oyunun puanı değildir.

| Ölçüt | Puan | Gerekçe |
|---|---:|---|
| Sanat yönetimi ve dört sahanın ayırt edilebilirliği | 18/20 | Renk, ışık, mimari ve çevre birbirinden ayrılıyor. |
| Yakın ve orta mesafe ayrıntısı | 15/20 | Yangın merdivenleri, klima, can simidi, banklar ve çanta 3D. Bazı cephe ve bitkilerde tekrar var. |
| Işık ve malzeme | 16/20 | Gerçek zamanlı zemin yansıması, pürüz, gölge ve cam var. Yaprak kümeleri kenardan bakıldığında düzleşebiliyor. |
| Kamera ve pota | 17/20 | İki yön, yakın inceleme ve köşe koruması var. Gerçek oyuncu hareketiyle her pozisyonda görüş henüz doğrulanmadı. |
| Canlılık ve oyuncu sunumu | 11/20 | Seyircilerde hafif hareket var. İki sabit örnek oyuncu aynı iskeletten geliyor. Geçici forma ve eller yakından zayıf. |

Brooklyn’de tuğla cephe ritmi ve tel örgü belirleyici. Sunset Coast’ta deniz, palmiye, gözetleme kulübesi ve tribünler kompozisyonu taşıyor. Neon District’te ıslak zemin ve vitrinler güçlü, renkli ışıklar bazı açılarda fazla yoğun. Skyline Rooftop’ta cam korkuluk ve dinlenme alanı başarılı, uzak kentteki derinlik hissi sınırlı.

## Doğrulama

Dört GLB tekrar açıldı. Her sahada iki yönde merkezden ve 6 cm sapmayla toplam 16 düşüş denendi. Her deneme tam bir kez sayı üretti. Sapmalı sekiz denemede file teması oldu. Tam merkezden yapılan sekiz denemede top ipe değmeden geçti. Çember üstü 3,05 m. Sekiz panonun görsel kutusu ile fizik kutusu arasındaki fark 0,01 mm toleransının altında. Kontrollü yükte her sahada 0,191 radyan civarı esneme ve yük kalkınca dönüş ölçüldü. Bu, smaç sırasında insan ağırlığının doğrulandığı anlamına gelmiyor.

| İlk takip görüntüsü | Çizim çağrısı | Gönderilen üçgen |
|---|---:|---:|
| Brooklyn Underground | 301 | 477.026 |
| Sunset Coast | 281 | 353.446 |
| Neon District | 298 | 311.554 |
| Skyline Rooftop | 271 | 278.030 |

Sayaçlar Chromium WebGL 2 mobil ekran emülasyonunda ana görünüm, yansıma ve gölge çizimlerini içerir. Brooklyn için daha önce görülen 371 bin ara sürüme aitti. Yeni forma ve Blender donanımı toplamı artırdı. Fiziksel Android cihazda FPS ölçülmedi. Bütün oyun sistemleri birleştiğinde ilk hedef kararlı 30 FPS, sonraki hedef 60 FPS.

## Dosyalar ve kapsam

Tek dosyalık HTML doğrudan WebGL 2 tarayıcıda açılır. Sağ üstten saha seçilir. Follow düğmesi açılar arasında geçer. Reverse hücum yönünü çevirir. Players oyuncu örneklerini gizler. Ball test topu serbest bırakır. Rim load çemberi kontrollü olarak yükler. Ekrandaki saha noktasına dokunmak kadrajı taşır.

ZIP içindeki runtime/binding.mjs canlı ortamın girişidir. Entegrasyon ayrıntıları INTEGRATION.md içinde. worlds klasöründeki GLB dosyaları statik inceleme kopyalarıdır. QA klasöründe ham ekran görüntüleri ve testler bulunur. Kaynak hakları SOURCES.md içinde kayıtlıdır. Maç yönetimi, gerçek top sürme, mocap, savunma yapay zekâsı ve maç sesi bu çevre demosunun kapsamı dışındadır.

