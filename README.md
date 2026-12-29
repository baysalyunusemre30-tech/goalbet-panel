# GoalBet

API-Football v3'ten günün fikstürünü, canlı skorları ve API planının sunduğu oran pazarlarını gösteren mobil PWA. Tahminler geçmiş sonuçlardan oluşturulan Poisson modelidir; oranlar tahmin modeline girdi değildir. Bu ürün gerçek bahis/para işlemi yapmaz ve sonuç garantisi vermez.

## Yerel geliştirme

```sh
npm ci
npm run dev
npm test
npm run build
```

Canlı veri için Worker'ı yayınlayın, ardından yerelde `VITE_API_BASE_URL` değişkenini Worker'ın `https://<worker>.<account-subdomain>.workers.dev` adresine ayarlayın. API anahtarını Vite değişkenine koymayın.

## Cloudflare Worker ve GitHub Secrets

1. Repository **Settings → Secrets and variables → Actions → New repository secret** altında `API_FOOTBALL_KEY`, `CLOUDFLARE_API_TOKEN` ve `CLOUDFLARE_ACCOUNT_ID` secret'larını ekleyin. Cloudflare token'ında Worker dağıtma ve secret yazma izinleri olmalı. Secret değerlerini sohbete veya kaynak koda koymayın.
2. Secret'lar hazır olduğunda GitHub **Actions → Deploy GoalBet API Worker → Run workflow** adımını `main` branch'i için çalıştırın. Bu workflow yalnızca elle tetiklenir; test/typecheck yapar, Worker'ı yayınlar ve `API_FOOTBALL_KEY` değerini Worker secret'ına aktarır.
3. Repository **Settings → Secrets and variables → Actions → Variables** altında `VITE_API_BASE_URL` adlı variable oluşturup Worker adresini (`https://goalbet-panel-api.<account-subdomain>.workers.dev`) yazın.
4. **Settings → Pages → Build and deployment → Source** ayarını **GitHub Actions** yapın ve **Deploy to GitHub Pages** workflow'unu yeniden çalıştırın. `main` push'ları Pages uygulamasını build edip dağıtır.

Worker yalnızca GitHub Pages origin'ine ve yerel Vite geliştirme origin'ine CORS izni verir. Cache TTL'leri canlı skor/oranlarda kısa, fikstür ve geçmiş takım maçlarında uzundur; cache API kotasını azaltır ama sağlayıcı kotasını ortadan kaldırmaz. Worker `PREDICTION_SCAN_LIMIT` varsayılan olarak bugünkü fikstürün ilk sayfasından eşit aralıklı en fazla 10 maçı tarar; veri sayfası kapsamı panelde gösterilir. İstatistik örneklemi yetersiz maçlara tahmin uydurmaz. API-Football planında bulunmayan lig, bahis şirketi veya market sağlanamaz.

## GitHub Pages

Site: <https://baysalyunusemre30-tech.github.io/goalbet-panel/>.
