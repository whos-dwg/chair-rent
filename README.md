# 椅子房租計算機

你的椅子每月付多少房租？

**[打開來玩](https://whos-dwg.github.io/chair-rent/)**

![海報範例](poster-sample.png)

填月租和坪數，家具會按佔地面積分攤房租。可以在平面圖上拖家具，也可以用手機相機掃一圈，看每件東西該付多少，再存成圖片或錄成 30 秒內的影片分享。

- 房間可以是方形、L 形、凸形、凹形，也能自己加缺角和柱子。
- 相機會先判斷空間再命名，例如廚房的桌子叫餐桌、放電腦的叫書桌。它量不出大小，金額用常見尺寸估算，點價格牌可以改。
- 相機畫面和填寫的內容只在你的裝置上處理，不會上傳。
- 沒有後端，也不用安裝或編譯。在本機試掃描功能時，需要用本機伺服器開啟。

家具辨識使用 [D-FINE](https://github.com/Peterande/D-FINE)（Apache-2.0）和 [ONNX Runtime Web](https://github.com/microsoft/onnxruntime)（MIT），授權全文在 [scan/NOTICE.txt](scan/NOTICE.txt)。
