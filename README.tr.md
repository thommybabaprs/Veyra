![Veyra](docs/veyra.svg)

[English](README.md) · [Katkı rehberi](CONTRIBUTING.md)

Veyra, Windows sistem tepsisinden ses profillerini ve yerel proxy bağlantısını yönetir. Rust ile yazılan uygulama, arayüzü WebView2 içinde çalıştırır.

[Windows x64 için indir](https://github.com/thommybabaprs/Veyra/releases/latest)

## Windows x64 kurulumu

[GitHub Releases](https://github.com/thommybabaprs/Veyra/releases) sayfasında **Assets** altındaki `Windows-x64-Setup.exe` ile biten dosyayı seç. Eski Veyra açıksa önce tepsiden çık. Kurulum kullanıcı hesabına yapılır. WebView2 Runtime gereklidir.

- **Access** yerel proxy ile birlikte gelir. Mevcut bir Windows proxy yapılandırması varsa onu değiştirmez.
- **4.2.1** ile Windows proxy ayarı GİB ve alt alanlarına doğrudan bağlanır. Discord ses ve yayın bağlantılarında `*.discord.media` için ek TLS portları desteklenir. Hızlı Katıl, ayar indirmede takılan gizli Roblox tepsi işlemini yeniden başlatabilir.
- **Roblox Hızlı Katıl** için Access’e bağlan ve Roblox düğmesine bas. Veyra son oynadığın deneyimi yerel Player kayıtlarından bulur ve boş yeri olan herkese açık sunucular arasında en düşük ping değerini bildiren sunucuyu dener. Bölge ve gerçek gecikme değişebilir. Roblox istek sınırına ulaşılırsa normal eşleştirme devreye girer.
- **Sound → Motoru kur** resmî Equalizer APO 1.4.2 yükleyicisini indirip SHA-256 değerini doğrular. Yönetici izni verip varsayılan klasörü ve doğru ses çıkışını seç. Yeniden başlatmayı Veyra profil bağlantısını tamamlayana kadar ertele. Ardından Windows’u yeniden başlatıp efektleri aç.
- Mevcut bir Equalizer APO kurulumu varsa önce yapılandırmanı yedekle. Veyra varsayılan klasördeki `config.txt` sonuna `Include: veyra.txt` ekler. Kaldırmadan önce efektleri kapat. Equalizer APO bağımsız kurulur ve Veyra kaldırıldığında sistemde kalır.

## Arayüz

| Access | Ses stüdyosu |
| :---: | :---: |
| [![Access bağlantı durumu ve sayaçlar](docs/access-tr.png)](docs/access-tr.png) | [![Normal Müzik profili ve on bantlı ekolayzır](docs/sound-tr.png)](docs/sound-tr.png) |

Ekran görüntülerinde örnek bağlantı ve motor verileri kullanıldı. Tam boyutta görmek için görsele tıkla.

## İlk kullanım

- **Sound** sekmesinde bir profil seç. Örneğin monitör hoparlöründe müzik dinlerken Normal Müzik ile başla. On frekans bandını, ses seviyesini ve yoğunluğu ayarlayıp kendi profilini kaydet. Ses motoru etkinse karşılaştırma düğmesine basılı tutarak farkı dinle.
- **Otomasyon** bölümünde Windows ile başlamayı, Access’e otomatik bağlanmayı ve bağlantıdan sonra Discord’u açmayı ayrı ayrı seç.
- **Ayarlar** içinden dili değiştir. Otomatik seçeneği Windows bölge ve dil ayarlarını kullanır.
- **Çarpı** pencereyi kapatır ve uygulamayı tepside çalışır durumda bırakır. Tamamen kapatmak için tepsi simgesine sağ tıkla ve Çıkış’ı seç.

## Windows’ta derleme

64 bit Windows, [Rust](https://rustup.rs/), MSVC için Visual Studio C++ derleme araçları, Windows SDK ve [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) gerekir. Proje klasöründe PowerShell aç.

```powershell
cargo build --locked --release
New-Item -ItemType Directory -Force .\target\release\resources\access | Out-Null
Copy-Item .\target\release\veyra-access.exe .\target\release\resources\access\VeyraAccess.exe
Copy-Item .\Veyra.ico .\target\release\
Copy-Item .\resources\sound .\target\release\resources\ -Recurse -Force
.\target\release\veyra.exe
```

React arayüzünü değiştirdiysen Rust derlemesinden önce UI klasöründe çalıştır.

```powershell
cd ui
npm ci
npm run typecheck
npm run build
cd ..
```

Arayüz ve çeviriler derleme sırasında uygulamaya gömülür. Değişikliklerden sonra yeniden derle. Dinamik WebView2 derlemesinde x64 WebView2Loader.dll dosyasını uygulamanın yanına koy.

Kurulum paketi için üç EXE dosyasını ve x64 WebView2Loader.dll dosyasını `packaging/stage` klasörüne kopyala. `packaging/installer.iss` dosyasını Inno Setup 6.7.3 ile derle. Kurulum Başlat menüsüne **Roblox (Veyra)** kısayolunu ekler. Önce Access’e bağlan. Kısayol, kurulu Player’ın imzasını doğrular ve proxy ayarını yalnızca o sürece iletir.

## Motorlar ve veriler

Access, Windows otomatik proxy ayarını kullanan uygulamalarda HTTPS bağlantılarını (443) yerel bir proxy üzerinden aktarır. Genel HTTPS alan adları Google DNS’e HTTPS üzerinden gönderilir. Sorgu başarısız olursa sistem DNS’i kullanılır. Access önceki yerel port boşsa onu tekrar kullanır. Düz HTTP, UDP ve proxy ayarını yok sayan oyun trafiği kapsam dışındadır. Her siteye erişim garantisi yoktur.

Sound, Equalizer APO filtrelerini kullanır. Eski GZL DSP eklentisine özel efektleri içermez. Kurulum klasörünün yazılabilir olması gerekir. Ses çıkışı değişirse Equalizer APO Device Selector ile yeni cihazı seç.

Ayarlar ve profiller `%APPDATA%\Veyra` altında tutulur. Geliştirme sürümü de aynı ayarları kullanır. Farklı bir sürümü denemeden önce açık kopyadan tepsi menüsüyle çık.

## Lisans

Veyra [MIT lisansıyla](LICENSE) yayımlanır. Üçüncü taraf bağımlılıklar ve harici motorlar kendi lisanslarına tabidir.
