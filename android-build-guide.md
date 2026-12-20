# ENDoffice Android APK Oluşturma Rehberi

## Yöntem 1: GitHub Actions ile Otomatik APK (Önerilen)
Projeye **`.github/workflows/android-apk.yml`** eklendi. Android Studio kurmanıza gerek kalmadan GitHub bulutunda otomatik `.apk` derlenir:

1. AI Studio'daki **GitHub** düğmesiyle projeyi `numan067/Endoffice` reposunun `main` dalına gönderin.
2. GitHub'da **Actions** sekmesine girin → **Build Android APK** iş akışı otomatik başlar (isterseniz sağdan **Run workflow** ile manuel başlatabilirsiniz).
3. İşlem tamamlandığında (~2-3 dakika) sayfanın altındaki **Artifacts → ENDoffice-Android-APK** bağlantısından (veya manuel çalıştırdıysanız **Releases** sekmesinden) **`ENDoffice.apk`** dosyasını indirip telefonunuza kurun.
4. Yeni bir APK çıktığında Releases linkini uygulama içindeki **Yönetim → Güncelleme Yayınla & APK** alanına yapıştırın; tüm kullanıcılar **APK İndir** düğmesiyle günceller.

## Yöntem 2: PWABuilder ile Kodsuz APK
1. AI Studio sağ üstteki **Publish** menüsünden güncel sürümü yayınlayın.
2. https://www.pwabuilder.com adresine gidin ve şu URL'yi yapıştırın:
   `https://ais-pre-bi5jx7kmxtwonhumetbw4h-765772929105.europe-west1.run.app`
3. **Package for stores → Android → Download** adımlarını izleyin.

## Yöntem 3: Capacitor + Android Studio (Yerel Derleme)
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
