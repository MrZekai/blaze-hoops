# Fizik

VARSAYIM — Bu sayfadaki tüm değerler ve davranışlar prototip önerisidir. Simülasyon 60 Hz sabit adımda çalışır. Kontrollü sekmede top konumu elde tutma ve sektirme eğrisiyle belirlenir. Serbest bırakma ve yakalama adım sınırında gerçekleşir. Serbest topa konum ve hız devredilir, CCD etkin fizik uygulanır.

| Ölçü | Öneri | Kontrol |
| --- | --- | --- |
| Yarı saha | 15 × 14 m | Sınırlar ve kamera |
| Yay yarıçapı | 6,75 m | Çember merkezi yatay izdüşümünden |
| Top çapı | 24 cm | Çarpıştırıcı eşleşmesi |
| Çember ve file | 45 cm iç çap, 3,05 m yükseklik, 40 cm file | Geçiş açıklığı ve sahne ölçeği |

VARSAYIM — Yerçekimi 9,81 m/s² aşağı yönlüdür. Hedef noktası p1, bırakma noktası p0, uçuş süresi T ve yerçekimi vektörü g için ilk hız v0 = (p1 − p0 − 0,5 g T²) / T olarak hesaplanır. Örnek T 0,8 saniyedir. Smaçta top çember üstünde serbest bırakılır ve aynı sensör kuralıyla değerlendirilir.

VARSAYIM — HoopSensor önceki ve güncel merkez arasında çember düzlemini yukarıdan aşağı süpürür. Kesişim merkezi iç yarıçap eksi top yarıçapı içinde ve attemptId henüz sayılmamışsa sayı verilir. Iska top oyun alanı dışına çıktığında, zemine değdiğinde veya bırakmadan 4 saniye sonra kesinleşir. Skor ve ıska aynı atakta yalnız bir kez çözülür. File görseldir.

VARSAYIM — Buzzer öncesi bırakılan atış çözülene dek beklenir. Sıfırda veya sonra bırakılan geçersizdir. Testlerde 20 m/s üstten geçiş bir sayı, alttan geçiş sıfır sayı, yinelenen geçiş toplam bir sayı vermelidir. Buzzer öncesi ve sonrası birer adım, çember kenarı, 4 saniye zaman aşımı ve sahiplik devri ayrıca sınanır.
