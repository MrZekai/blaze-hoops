# Dikey Dilim İşleri

VARSAYIM — İşçilik GPT-6.1 Terra yüksek ve denetim baş mimar tarafından yürütülür. Her model ve klip için Docs 13 ve 14 görsel kanıt standardı ve açık onay gerekir. Kapılar geçilmeden sonraki aşamaya başlanmaz.

| ID | Önceki bağımlılık | Teslim | Sayısal kabul |
| --- | --- | --- | --- |
| T01 | Yok | G0 hazırlık onayı | 1 paket ve 1 açık onay |
| T02 | T01 | G1 P01 Blender tek stil renderı | 1 model kanıt seti ve 1 açık onay |
| T03 | T02 | Unity proje, gerçek ölçek ve P01 rig | 1 proje, 1 metre ölçek kontrolü, 1 rig ve onaylı kanıt seti |
| T03a | T03 | P01 farklı forma ve AI rakip | 1 model, 2 forma görünümü, her görünüm için 1 kanıt seti ve onay |
| T03b | T03 | C01 saha, top ve pota modelleri | 3 modelin her biri için 1 kanıt seti ve 1 onay |
| T03c | T03 | Core skor, alev ve ekstra top | 3 kural için toplam en az 20 geçen sınır testi |
| T03d | T03 | Girdi ve hareket | 1 kol ve 3 eylem cihazda doğrulanır |
| T03e | T03b, T03c ve T03d | Fizik ve top devri | Docs 09 tüm sınırlar geçer, 1000 atışta 0 çift sayım |
| T03f | T03a, T03e ve T04 | AI hücum ve savunma | 2 rol için 1'er oynanış testi geçer |
| T04 | T03a | A01, D01 ve destek klipleri | 2 hareket ve 8 destek, toplam 10 klibin her biri için 1 kanıt seti ve 1 onay |
| T04a | T03b | Seyirci ve file | 4 seyirci ve 1 file klibi için ayrı kanıt seti ve onay |
| T04b | T03c, T03d ve T04a | HUD, ses ve VFX | 1 HUD, 1 ses seti ve 1 VFX seti Docs 10 süre ve bütçelerine göre doğrulanır |
| T05 | T03f, T04 ve T04b | Bütünleşik Android APK | 1 APK cihazda açılır, uçak modunda 1 maç ve 1 yerel ayar geri yükleme testi tamamlanır |
| T06 | T05 | G2 cihaz testi ve onay | 1 Android cihazda 6 oturum, 1 rapor ve 1 açık G2 onayı |
