# Sunum

VARSAYIM — Bu sayfanın tüm değerleri ve tasarım kararları ölçümle doğrulanacak önerilerdir. Redmi Note 11 4G üzerinde 60 fps hedefi kare başına 16,67 ms toplam bütçe gerektirir. URP mobil kalite profili ve adaptif çözünürlük uzun maçta termal durum dahil ölçülür.

| VFX | GPU bütçesi | Sınır |
| --- | --- | --- |
| Top ateşi | 0,30 ms | Tek etkin efekt |
| Top izi | 0,20 ms | Kısa, düşük sayıda parçacık |
| Smaç | 0,40 ms | Aynı anda tek patlama |
| İsabet | 0,30 ms | Kısa ve havuzlanmış |

VARSAYIM — Eşzamanlı en kötü durum toplamı en fazla 1,20 ms GPU'dur. Aşımda parçacık sayısı ve çözünürlük azaltılır. Kamera yarı sahayı, topu ve iki oyuncuyu gösterir. UI skor, süre, atak sırası, iki ücretsiz tekrar hakkı ve alev serisi göstergesini gösterir. Alev HUD seviyesi yalnız MatchDirector seri olayından güncellenir. Dokunma alanları en az 48 dp hedefler.

| Olay | Seyirci sesi | Görsel tepki |
| --- | --- | --- |
| Iska | 0,5 saniye hafif uğultu | Kısa baş hareketi |
| Sayı | 1 saniye orta alkış | Seyircilerin yüzde 30'u ayağa kalkar |
| Smaç | 1,5 saniye yüksek tezahürat | Seyircilerin yüzde 60'ı ayağa kalkar |

VARSAYIM — Tepki olaydan en geç 100 ms sonra başlar ve 2 saniyede söner. Ses ve görsel eşzamanlılığı 100 ms içinde doğrulanır. Ses karışımında top, temas, çember ve buzzer önceliklidir. Ses kapatma ve titreşim ayarı yerel saklanır. Maçta ağ ve reklam bulunmaz.

VARSAYIM — Üçüncü ardışık isabette seyirci 1,5 saniye ritmik alkışlar ve alev HUD vurgulanır. Alevli top elde ve havada görünür, smaçta potaya ulaşırken ateş patlaması oluşur. Eşzamanlı tepkide smaç, seri, sayı ve ıska sırasıyla önceliklidir. Topun dış çizgisi ve konumu efektlerin üzerinde okunur kalır.
