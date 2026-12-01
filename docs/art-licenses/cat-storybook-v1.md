# 猫咪资产来源记录

版本：`storybook-v1`。生成日期：2026-09-21；整理与验证日期：2026-09-29。

## 来源与使用依据

六只猫的 24 张透明源图均由本任务调用 OpenAI 内置 `image_gen` 生成。橘猫先作为原创设定生成，其余图片只使用本任务生成的图作参考；提示词未指定第三方角色、商标或在世艺术家。未从其他用户的素材库或临时 CDN 取得角色图片。

OpenAI [Terms of Use — Content](https://openai.com/policies/terms-of-use/#content)（2026-01-01 生效，2026-09-29 查阅）规定，在用户与 OpenAI 之间、适用法律允许的范围内，输出权利归用户；同时说明输出不保证唯一。此处登记该使用依据，不将 AI 输出标注为 CC0、独占版权或人工逐帧绘制。最终使用仍适用账户实际服务条款。

## 可追溯证据

- `artifacts/source-art/cats/generation-record.json`：六猫角色设定图的完整提示词与原始生成路径。
- `artifacts/source-art/cats/animation-generation-record.json`：跑步、选人眨眼与八方向动作图的完整提示词与原始生成路径。
- `artifacts/source-art/cats/{heroId}/{master,run,hero,actions}.png`：原始透明输出，已完整保存在项目中。
- `apps/web/public/assets/cats/{heroId}/storybook-v1/manifest.json`：源图与运行时文件的 SHA-256、加工方法、动作和方向覆盖。
- `docs/art-licenses/asset-register.csv`：六猫逐项来源台账。

## 加工记录

导出程序识别完整透明主体，去除孤立噪点，按躯干与脚底对齐，切分图集，生成头像、卡面、剪影和加载失败回退。Run 和选人眨眼使用实际生成的不同原画帧；其他动作使用方向关键姿态与本项目编写的局部二维蒙皮动画。对称毛色猫的个别错误方向可按配置镜像修正并记录；三花禁止镜像。所有运行时图片均在本地版本目录，不依赖生成工具临时链接。

美术来源登记与游戏性能验收分开记录；不因源文件齐全就宣称动作观感或目标设备帧率已通过。
