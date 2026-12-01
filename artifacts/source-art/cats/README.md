# 猫猫 2.5D 源资产

本目录仅包含主角猫咪，不包含地图或建筑制作。六猫 ID：`orange`、`black`、`siamese`、`white`、`gray`、`calico`。

每猫源图：`master.png`（16 个方向/表情关键姿）、`run.png`（8 方向 × 8 个跑步帧）、`actions.png`（8 方向 × 8 个动作关键姿）、`hero.png`（4 个选人眨眼姿态）。24 张源图共 888 个原画单元。AI 图表间距不是严格网格，导出时按透明主体识别，不可简单等分裁切。

## 风格与身份约束

- 暖色绘本 2.5D，圆头四足小猫；左上暖主光，彩色阴影，柔和毛簇边缘。
- 橘猫：橘白虎斑、琥珀眼、厚实短腿；黑猫：深黑蓝紫高光、绿眼、较尖耳与修长体态。
- 暹罗：奶油躯干、巧克力重点色、大耳、蓝眼；白猫：乳白蓬松毛、金眼、圆脸与蓬松尾。
- 灰猫：蓝灰浓密毛、绿眼、厚脸颊；三花：白底、稳定的大块橘/炭黑色分区、奶油尾尖。
- 三花不能镜像换方向。玩家识别色仅用于地面环/编号/路线，不覆盖固定毛色。
- 保留真实透明通道。阴影独立绘制；不能把背景、棋盘格或烘焙地板带入图集。

## 复现导出

从仓库根目录运行：

```sh
npm install --prefix .tmp/art-tools --no-save --package-lock=false sharp @napi-rs/canvas
node scripts/build-cat-assets.mjs --self-test
node scripts/build-cat-assets.mjs
node scripts/validate-cat-delivery.mjs
node scripts/render-cat-preview.mjs
```

`production-config.json` 固定源图布局、方向修正、导出尺寸、帧数、版本及脚底锚点。`scripts/cat-motion.mjs` 是可编辑的局部二维动画源，负责头、胸、爪、耳与尾动作，不绘制新角色、不生成缺失方向。所有变形在导出阶段烘焙，游戏运行时只播放图集。

`manifest.json` 中 `sourceRecords` 与 `sourceMethod` 区分原始生成帧和关键姿态蒙皮，`files` 登记文件哈希，`animationCoverage` 登记真实方向与帧数。逻辑画布和实体透明裁切矩形分开；运行时必须同时使用 `trimOffset` 与 `pivot`。

正式选人、对局、画中画、结算共享 `core/catAssets.ts`。开发验收页为 `/dev/cat-art-review`，生产构建不注册此入口。离线联系表和动画预览只用于原画/图集检查，不能替代整场实机 FPS、移动设备或完整比赛流程验证。

提示词与生成工具记录见本目录两个 `*-generation-record.json` / `generation-record.json` 文件；使用依据见 `docs/art-licenses/cat-storybook-v1.md`。
