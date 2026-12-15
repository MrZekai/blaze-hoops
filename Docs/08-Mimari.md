# Mimari

VARSAYIM — Bu sayfadaki tüm tasarım ve sayısal değerler doğrulanacak önerilerdir. Oyun Android için özgün, çevrimdışı, dönüşümlü 1v1 yarı saha arcade deneyimidir. Unity 6 URP Android dağıtımı, araç ekosistemi ve ayarlanabilir mobil render hattı için seçilir. Performans hedef cihazda doğrulanır.

| Katman | Konum | Görev |
| --- | --- | --- |
| Çekirdek | Game/Assets/BlazeHoops/Core | Saf C# MatchDirector skor, süre ve serinin tek otoritesi |
| Çalışma | Game/Assets/BlazeHoops/Runtime | 60 Hz simülasyon, fizik köprüsü ve AI |
| Sunum | Game/Assets/BlazeHoops/Presentation | Kamera, UI, ses ve efektler |
| İçerik ve test | Game/Assets/BlazeHoops/Content ve Tests | Ayarlar, varlıklar ve testler |

VARSAYIM — Dokunma veya AI kararı zaman damgalı komuta dönüşür. Komut sabit adımda hareket ve teması işletir. MatchDirector olayları sunumu ve yerel kaydı günceller. Her atak benzersiz attemptId taşır ve aynı kimlikle en fazla bir kez sayı işlenir. Oyuncu ile AI aynı hareket, temas ve şut kurallarını kullanır.

VARSAYIM — AI gözlemlerine 180–260 ms gecikmeyle tepki verir ve gelecek bilgisi kullanmaz. Hücumda mesafe ve savunmacı açıklığına göre hareket veya şut seçer. Savunmada gözlenen top taşıyıcısına yaklaşır ve menzil içindeyse engelleme dener. Her iki durumda aynı hız ve bekleme sınırlarına tabidir.

VARSAYIM — Durumlar hazırlık, atak, Şut havada, sonuç, taraf değişimi ve maç sonudur. Şut havada durumunda buzzer öncesi bırakılan atış çözülene kadar beklenir. Yerel kayıt sürümlü ayarlar, ilerleme ve ödül işlemlerini atomik saklar. Kesilen maç iptal edilir. Maç sırasında ağ ve reklam çalışmaz. Her iki tarafın maç başına bir ücretsiz tekrarı vardır. Testler aynı komut dizisiyle sonuç, durum geçişi, yinelenen olay ve kayıt kurtarmayı doğrular.
