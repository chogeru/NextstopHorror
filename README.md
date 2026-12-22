# つぎ、とまります

海外旅行の夜、道に迷って乗ったバス。窓の外の異変が、少しずつ車内に入ってくる。
ブラウザで遊べる、一人称視点のホラーゲームです。

**遊ぶ:** https://chogeru.github.io/NextstopHorror/

- PC（マウスとキーボード）とスマートフォンに対応。イヤホンで遊ぶのがおすすめ
- 急に大きな音が鳴る場面と、光が明滅する場面があります。明滅は「操作と設定」で弱められます

## 操作（PC）

| 操作 | キー |
| --- | --- |
| 移動 | WASD |
| 視点 | マウス |
| 調べる | E・クリック（長押しもあり） |
| 翻訳カメラ | F・右クリック |
| 目を閉じる | Space 長押し |
| カード | Q（六章から） |

## 手元で動かす

ファイルを直接開いても動きません。簡易サーバーを使ってください。

```
python3 -m http.server 8000
```

ブラウザで http://localhost:8000 を開きます。

## 使っているもの

- [Three.js](https://threejs.org/) r170（MIT）
- 人体モデル: [MakeHuman](http://www.makehumancommunity.org/)（CC0）
- 書体: Google Fonts（Shippori Mincho、Zen Kaku Gothic New、Zen Kurenaido、Noto Sans Glagolitic）
