# ひきざんボス戦

11月19日版の CodePen エクスポート `hikizan_boss_tap_result_fixed.zip` を GitHub Pages 用に移植したものです。

- 1戦15問、通常45問/日、4日間の出題サイクル
- 重点41問、その他85問、5段階のボス、誤答時の25マス補助
- 既存の画像URL、斬撃音、BGM、判定時間、勝敗画面を維持
- GoogleログインとFirebaseの学習記録同期（足し算ボス戦と同方式）
- Firestoreの同期先は `users/{uid}/apps/hikizan-boss`。他の学習アプリとは独立
- Homeメニューの旧CodePenリンクを取り除き、アプリ内Homeへ戻るように変更
- CodePenで保存済みの端末内記録はオリジンが異なるため自動移行されません

BGM・ファンファーレ：OtoLogic（https://otologic.jp/）

## 公開
GitHub Pages の Settings > Pages で Deploy from a branch、main、/(root) を選択してください。

## 確認状況
JavaScript構文、HTMLの参照ID、100回分のランダムな出題計画（4日×45問）、学習計画の保存・日付進行、同期キー分離をテスト済み。
ブラウザー実機、外部画像と音源、Googleログインと本番Firestore同期は未確認です。
