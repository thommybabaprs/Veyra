![Veyra](docs/veyra.svg)

[English](README.md) · [Katkı rehberi](CONTRIBUTING.md)

Veyra, Windows sistem tepsisinden ses profillerini ve yerel proxy bağlantısını yönetir. Rust ile yazılan uygulama, arayüzü WebView2 içinde çalıştırır.

> **Bu depoda** masaüstü uygulamasının kaynak kodu, arayüz, 10 dil ve 35 ses profili bulunur. Access ve sistem ses motorları ayrı dağıtılır. Kaynak kodu derleyip arayüzü inceleyebilirsin. Bağlantı kurmak ve ses efektlerini duymak için uyumlu motorlar gerekir.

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
Copy-Item .\Veyra.ico .\target\release\
Copy-Item .\resources .\target\release\ -Recurse -Force
.\target\release\veyra.exe
```

Arayüz ve çeviriler derleme sırasında uygulamaya gömülür. Değişikliklerden sonra yeniden derle. Profil dosyası yoksa uygulama kaynakları derlemenin yapıldığı klasörde arar.

## Motorlar ve veriler

Access, [bağlantı kodunun](src/access.rs) beklediği komutları destekleyen bir `resources/access/VeyraAccess.exe` gerektirir. Windows proxy ayarlarını kullanmayan uygulamalar bu bağlantının dışında kalabilir.

Ses efektleri için uyumlu GZL Sound Audio kurulumu gerekir. Kurulum betiği, manifest ve üretici dosyaları bu depoya dahil değildir. Kurulum yönetici izni istediği için yalnızca güvendiğin bileşenleri kullan.

Ayarlar ve profiller `%APPDATA%\Veyra`, bağlantı durumu `%LOCALAPPDATA%\Veyra-Access` altında tutulur. Geliştirme sürümü de aynı ayarları kullanır. Farklı bir sürümü denemeden önce açık kopyadan tepsi menüsüyle çık.

## Lisans

Veyra [MIT lisansıyla](LICENSE) yayımlanır. Üçüncü taraf bağımlılıklar ve harici motorlar kendi lisanslarına tabidir.
