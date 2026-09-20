# 跑步骨骼样片 v1

这是可审阅的动作原型，不是已完成的游戏美术，也不是 Spine 编辑器工程。

## 查看

运行项目后访问 `/#/rig`。支持逐帧、半速、翻转、骨骼叠加以及原动图对照。
游戏对局仍引用原来的 `/run.webp`。

## 制作与来源

- `source.png`：本地原画 `kitten_run_ref.png` 的副本，原图朝左。
- `head.png`、`tail.png`：从原画拆出的透明图层，播放时分别围绕连接点旋转。
- `front.png`、`hind.png`：原画腿部切片，仅供参考；直接蒙皮试验的关节效果不佳，没有用于最终样片。
- `torso-guide.png`、`torso-mask.png`、`torso-repair.png`：胸腹补全引导、遮罩、本地 Illustrious XL 图生图结果。补图之后仍做了轮廓与接缝修整。
- `torso-workflow-api.json`：实际使用的 ComfyUI API 图。它不是可直接拖入的可视化工作流 JSON。
- `body.png`：修整后的躯干。四条腿目前使用骨骼驱动的重建曲线轮廓；脸和背部花纹没有逐帧重新生成。
- `rig.json`：自定义骨骼姿势数据，包含四条腿的根节点、关节、脚底目标与触地状态，不是 Spine JSON 格式。

运行 `scripts/build_cat_rig.py` 可以从保存的素材重新烘焙，不需要启动 AI。
依赖 Pillow、NumPy、OpenCV；本机可使用 `D:\Stable Diffusion\Python310\python.exe`。

重新调用 AI 的入口是 `scripts/prepare_cat_rig.py`。它需要 ComfyUI 在 8188 端口运行，且输入和输出目录分别指向本项目 `tmp/rig-comfy/input`、`tmp/rig-comfy/output`。生成结果必须人工检查，再更新已接受的 `torso-repair.png`，烘焙脚本不会自动选择最新生成结果。

## 导出规格

- 12 帧，512 × 316，朝右，RGBA；整套固定画布，不逐帧裁切。
- 基准播放速度 18 fps；WebP 每帧取整为 56 ms，总长约 0.672 秒。
- 脚底参考线 y = 256，左右方向可水平翻转。
- `frames/` 为独立 PNG，`run-sheet.png` 为横排精灵图，`run.webp` 供预览。
- 动作由两个骨段的逆向运动学和脚底轨迹计算，再烘焙成帧；不是对整张猫做拉伸。

## 尚需打磨

腿根线条、白爪形状、胸腹与脖子衔接仍是原型质量。需要确定步态和体型后再精修蒙皮与补画；再扩展待机、吃鱼和抢鱼。当前原地预览没有验证游戏移动速度与脚步匹配，不能据此宣称已消除对局中的滑步。
