# pia

ブラウザだけで動く、VSCode風のピクセルアートエディタ。

## 開発

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ に出力
npm run preview  # ビルド結果を確認
npm run lint
```

## 公開

`main` に push すると GitHub Actions が GitHub Pages にデプロイします。
（初回のみ リポジトリの Settings → Pages → Source を「GitHub Actions」に設定）
