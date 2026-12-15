# Denetim

VARSAYIM — Hedefler test edilmedi. Adetler eşzamanlıdır.

| Sistem | Adet veya sınır | Kanıt |
| --- | --- | --- |
| AI | 1 rakip, karar 10 Hz | Profil, 30 maç |
| Fizik | 2 karakter, 1 top, 60 Hz | Çarpışma izleri |
| Animasyon | Karakter başına 2 | Animator profili |
| Ses | 16 ses | Ses profili |
| VFX | 20 efekt, GPU farkı ≤1,20 ms | Açık ve kapalı iz |
| Menü | 3 ekran, geçiş ≤300 ms | Video |
| Kayıt | 1 profil, atomik sürümlü | 20 zorla kapatmada son tamamlanmış kayıtta sıfır kayıp |
| Gelir | Maç sonunda ödüllü kozmetik antrenman topu, geçiş 3 maç/10 dk | Yerleşim testi |
| Denge | Aynalanan AI, karakter başına ≥200 maç, galibiyet %45–55, beraberlik yarım | İlk hücum avantajı ≤5 yüzde puan, 30 elle maç |
| Kontrol | 2 dokunuş, gecikme p95 en çok 100 ms | 30 giriş videosu |

VARSAYIM — Kusurlar kaydedilip düzeltilir. Yeni kapsam kullanıcı onayı gerektirir.

| Öncelik | Örnek | Kapı koşulu |
| --- | --- | --- |
| P0 | Açılmama, kayıt kaybı | Sıfır açık |
| P1 | Yanlış skor, kilitlenme, çevrimdışı maç hatası | Sıfır açık |
| P2 | Kontrol veya performans hedefi kaçırma | Sıfır açık |
| P3 | Küçük görsel kusur | Kullanıcı onaylı liste |

VARSAYIM — Teslimde değişiklik, kanıt, kusur, model ve token raporlanır. Ölçülemeyen token bilinmiyor yazılır. Kullanıcı onaylar.
