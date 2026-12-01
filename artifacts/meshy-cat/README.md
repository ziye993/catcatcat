# 橘猫白模资源（2026-09-21）

模型通过用户已登录的 Meshy 工作区生成、减面和绑定；动画在 Blender 5.2 中制作。两张用户参考图分别对应选人直立形态和游戏四足形态。当前使用统一白色材质，不含贴图。

- `../../apps/web/public/assets/cats/orange-cat/meshy-v1/selection-idle.glb`：3,118 三角面，Idle 循环 4 秒。
- `../../apps/web/public/assets/cats/orange-cat/meshy-v1/beast-run.glb`：4,396 三角面，Run 循环 0.8 秒；Idle 是停止移动时使用的静止姿势。

`selection-rigged-source.glb` 和 `beast-rigged-source.glb` 保留 Meshy 原始绑定结果；`beast-export.zip` 保留原始下载包。`selection-animated.blend`、`beast-animated.blend` 可继续调整骨骼与动画。`prepare_models.py` 整理原始模型，`animate_models.py` 制作并导出最终动画。

选人界面为橘猫加载 Idle；地图通过 catModelLayer 加载一次四足资源，为每只猫复制独立骨骼及动画播放状态，并同步位置和朝向。移动播放 Run，停止切回静止 Idle；加载失败保留原有精灵。当前没有制作跳跃、攻击或彩色贴图。

验证：前端生产构建通过；在内置浏览器检查选人模型、地图模型加载及实际比赛中的 running 状态，比赛正常完成。完整 TypeScript 检查仍受既有 worldModels.ts 的 Three 类型错误阻塞；本次新增模型层及选人预览未报告类型错误。build-final.log 与 typecheck-final.log 保留检查输出。
