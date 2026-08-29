# 一扇窗 · ESP32-S3 离线版

这个 Arduino 工程把网页、灯带和 BOOT 按钮整合到一块 ESP32-S3 上。开发板会建立名为 `YiShanChuang` 的无密码 Wi-Fi，手机不需要公网即可打开 `http://192.168.4.1/`。

## 已按现有硬件设置

- ESP32-S3
- WS2812B 数据脚：GPIO3
- LED 数量：8
- BOOT 按钮：GPIO0
- 灯带库：Adafruit NeoPixel

## Arduino IDE 烧录

1. 用 Arduino IDE 打开 `yishanchuang_esp32s3.ino`。
2. 选择开发板 `ESP32S3 Dev Module`。
3. Flash Size 选开发板的实际大小（工程最低按 4 MB 设计）。
4. Partition Scheme 选 `Custom`，使用同目录的 `partitions.csv`。
5. 先上传主程序。
6. 再把 `data` 目录上传到 LittleFS。Arduino IDE 2 需要 ESP32 LittleFS Data Upload 工具；也可直接烧录本工程产生的 `littlefs.bin`。
7. 重启开发板，手机连接 `YiShanChuang`，浏览器打开 `http://192.168.4.1/`。

## 声音

声音文件位于 `data/assets/audio/`，已与网页一起离线保存。由于 iPhone 和 Android 浏览器禁止网页自动播放声音，观众首次轻触画面或点击右下角声音按钮后才会播放。

## 现场测试

- 按 BOOT：灯带在森林绿和月光蓝之间平滑切换，手机网页在约 0.6 秒内同步。
- 网页上下轻扫：网页状态会反向控制灯带。
- 手机显示“此 Wi-Fi 无互联网”是正常现象，请选择仍然保持连接。
- 如系统的联网弹窗限制声音，请改用 Safari/Chrome 打开 `http://192.168.4.1/`。

## 容量

`data` 内容约 2.0 MB，默认 1.5 MB 文件系统分区不够。本工程自带 4 MB Flash 的自定义分区：1.25 MB 应用程序 + 2.625 MB LittleFS。
