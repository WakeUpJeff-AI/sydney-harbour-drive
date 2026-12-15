# 悉尼港开车 · Sydney Harbour Drive

一个在浏览器里玩的 3D 小游戏：从歌剧院边上出发，开上海港大桥，再钻进夜里的市区。躲开路障，也躲开翻垃圾桶的白鹮（悉尼人叫它 bin chicken，「垃圾桶鸡」）。

![游戏画面](docs/screenshot.jpg)

画面里的东西，车、桥、歌剧院、树、那只鸟，都是代码现场画出来的，没有用任何图片或模型文件。代码是 AI 写的。

**直接在网页上玩，不用装东西：https://wakeupjeff-ai.github.io/sydney-harbour-drive/**

## 怎么玩

- 电脑：← → 或 A / D 换道，P 暂停。
- 手机：点屏幕左边或右边换道，也可以左右滑。
- 每一排障碍都留着一条能走的道，金币就在那条道上。
- 金币可以换护盾（挡一次撞）和磁铁（吸旁边车道的金币）。

## 在自己电脑上跑

需要先装 [Node.js](https://nodejs.org) 18 或更新的版本。

```bash
npm start
```

然后打开 http://localhost:5173 。不用装别的依赖。直接双击 `index.html` 是打不开的，浏览器不允许。

想用手机玩，让手机和电脑连同一个 Wi-Fi，电脑上这样启动，再用手机打开 `http://电脑的局域网地址:5173`：

```bash
HOST=0.0.0.0 npm start
```

## 让 AI 帮你装

把这句话贴给 Claude Code 或 Codex：

> 帮我把 GitHub 上 WakeUpJeff-AI/sydney-harbour-drive 下载下来跑起来，按 README 的说明做，然后在浏览器里打开。

## 文件

| 文件 | 管什么 |
|---|---|
| `model.js` | 游戏规则：车道、障碍、金币、护盾 |
| `world.js` | 整个 3D 世界：路、桥、歌剧院、城市、天空、车 |
| `main.js` | 把规则和画面接起来，加上键盘、触屏和声音 |
| `model.test.js` | 规则测试，`npm test` 跑 |

想改的话，可以让 AI 从 `world.js` 下手，比如「把车换成红色」「加一只袋鼠」。

## 说明

- 需要支持 WebGL 2 的浏览器，近几年的都行。
- 存档只在你自己的浏览器里，不联网，不收集任何东西。
- 3D 引擎用的是 [three.js](https://threejs.org)（MIT），放在 `vendor/three/`。
- 许可证：MIT。
