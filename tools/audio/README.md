# 音（BGM・効果音）の作り方

`npm run audio` で `client/public/assets/audio/` に書き出します（Python 3・numpy・scipy・gcc・ffmpeg が必要）。

- `music.py` … BGM。拠点（safe）・ハザード（hazard）・ダンジョン（dungeon）・戦闘の層（combat）
  - hazard / dungeon / combat は同じテンポ・和音・長さ。ゲーム中は combat を重ねて音量だけ変える
  - 曲の終わりの残響を頭に重ねているので、継ぎ目なくループする
- `sfx.py` … 効果音31種類を1つのファイル（sfx.mp3）にまとめる。位置は sfx.json
- `instruments.py` … 楽器の音色、`synth.py` … 波形・フィルター・残響、`dsp.c` … 重い処理（C）
