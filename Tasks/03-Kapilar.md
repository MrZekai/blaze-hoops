# Kapılar

VARSAYIM — Kapılar sırayla ilerler. Hiçbir test yapılmış veya onay alınmış sayılmaz. Her teslim model ve token raporu, kanıt, açık kusurlar ve kullanıcı onayı içerir. Ölçülemeyen token bilinmiyor olarak belirtilir.

| Kapı | Teslim kapsamı | Kanıt ve onay görevi |
| --- | --- | --- |
| G0 hazırlık | Kurallar, hedef cihaz, plan ve bütçeler | Belgeleri gözden geçir, kullanıcı onayı al |
| G1 stil | Yalnız P01 stil teslimi | Stil örneğini sun, kullanıcı onayı al |
| G2 oynanabilir dilim | Temel maç, kontroller, skor ve kayıt | Kural senaryoları ve hedef cihaz ön ölçümlerini sun, onay al |
| G3 tam içerik | Tüm onaylı içerik ve sistemler | Otuz maç, sınır durumları ve altı performans oturumunun kanıtını sun, onay al |
| G4 sürüm | Sürüm adayı ve teslim paketi | Boyut, çevrimdışı, kararlılık ve son regresyon kanıtını sun, onay al |

VARSAYIM — Her kapıda 15-Kabul ve 16-Denetim sınırları ilgili kapsam için uygulanır. P0, P1 ve P2 açıkken kapı geçilmez. P3 kusurları kullanıcı onaylı listeye alınır. Kanıt bulunmayan ölçüm başarılmış sayılmaz.

VARSAYIM — Kapı incelemesinde yeni özellik eklenmez. Yalnız saptanan kusurlar düzeltilir ve etkilenen kontroller yeniden çalıştırılır. Kapsam değişikliği için kullanıcı kararı alınır. Sürüm yayımlama ayrı bir kullanıcı kararıdır.
