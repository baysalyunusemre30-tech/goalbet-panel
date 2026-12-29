# GoalBet

Mobil öncelikli spor tahmin paneli ve PWA demo uygulaması.

## Geliştirme

```sh
npm ci
npm run dev
```

Üretim derlemesini yerelde doğrulamak için:

```sh
npm run build
npm run preview
```

## GitHub Pages

Uygulama `https://baysalyunusemre30-tech.github.io/goalbet-panel/` adresi için yapılandırılmıştır. `main` dalına gönderilen her değişiklik `.github/workflows/deploy.yml` ile build edilir ve GitHub Pages'e dağıtılır. Repository ayarlarında **Settings → Pages → Build and deployment → Source** seçeneğini **GitHub Actions** olarak ayarlayın.
