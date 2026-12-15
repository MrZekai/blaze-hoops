# Blender hattı

VARSAYIM — Özgün kaynaklar Art/Blender, Unity 6 URP içeriği Game/Assets/BlazeHoops/Content altındadır. Yalnız P01 stil renderı için deneme modeline izin vardır. Onaydan sonra dilim başlar.

| Varlık | Dilim | Tam oyun |
| --- | --- | --- |
| Karakter | P01 ve aynı modelin farklı forması | Beş özgün yetişkin model |
| Saha | C01 İzmir limanı | Beş özgün açık saha |
| Oyuncu rig ve klip | Ortak rig, 10 klip | Ortak rig, 40 klip |
| Çevre | Ölçülü fizik topu, pota, seyirci modeli | Aynı ortak nesneler ve seyirci modeli |
| Çevre animasyonu | Dört döngü, bir file tepkisi | Beş klip yeniden kullanılır |

VARSAYIM — Karakter LOD0 ≤12.000, LOD1 ≤6.000, LOD2 ≤3.000 üçgen, en çok iki malzeme ve 1024² atlas hedefler. Saha LOD0 ≤100.000 üçgen ve ≤12 malzemedir.

VARSAYIM — Ortak iskelet kök, kalça, omurga, baş, kol, el, bacak ve ayak kemiklerini içerir. Ağırlıklar normalize edilir ve köşe başına en çok dört kemik kullanılır. Blender IK denetimleri aktarılmaz, sonuçlar deformasyon kemiklerine 60 fps ile bake edilir. İki elde adlandırılmış top soketi vardır. Kök hareketi yerindedir.

VARSAYIM — FBX adı kimlik_tür_sürüm.fbx biçimindedir. Örnekler P01_Model_v01.fbx ve A01_Anim_v01.fbx. Top ve pota ölçüleri doğrulanır. Blender metre, +Z yukarı, -Y ileri kullanır. FBX +Y yukarı ve -Z ileri, ölçek 1 kullanır. Dönüşümler uygulanır. Unity birimi metredir, yeniden içe aktarma boy farkı ≤%1 olmalıdır.

VARSAYIM — Her modelin ön, yan, oyun kamerası görüntüsü ve her klibin kimlikli videosu ayrı onaylanır. Kaynak, yazar ve lisans kimlikle kaydedilir. Üçüncü taraf varlık için ticari kullanım hakkının kanıtı zorunludur.
