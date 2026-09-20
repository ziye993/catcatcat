# 猫猫来了

浏览器多人策略小游戏：选起点、手绘路线、全员准备后服务端自动演算移动/补给/抢夺。

## 技术栈

- 前端：React + Vite + TypeScript + Canvas
- 后端：Node.js + Fastify + Socket.IO
- 数据库：**MySQL**（使用你已有的 MySQL 服务）

## 本地开发（不用 Docker）

1. 准备 MySQL，创建用户/库（或让服务启动时自动建库，需账号有权限）：

```sql
CREATE DATABASE IF NOT EXISTS catcatcat CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS 'catcatcat'@'%' IDENTIFIED BY 'catcatcat';
GRANT ALL ON catcatcat.* TO 'catcatcat'@'%';
FLUSH PRIVILEGES;
```

2. 复制环境变量并按需修改：

```bash
cp .env.example .env
```

3. 安装并启动：

```bash
npm install
npm run dev
```

- 大厅：http://localhost:5173
- API：http://localhost:3001
- 管理后台：http://localhost:5173/admin（默认密码见 `.env` 的 `ADMIN_PASSWORD`）

首次启动若库中无地图，会自动写入种子地图「暖阳草甸」。
首次启动若库中无用户，会自动写入演示邮箱账号（密码均为 `123456`）。

也可以直接在 MySQL 中执行整份 [`docs/schema.sql`](docs/schema.sql)（**全量表结构 + INSERT 演示数据**，可重复执行）。

覆盖：账号登录、用户资料、英雄、好友、对局结算、日榜、勋章、相册、冒险日记、设置等。

### 邮箱登录演示账号

| 邮箱 | 密码 | 昵称 |
|------|------|------|
| demo@catcatcat.dev | 123456 | 演示猫 |
| orange@catcatcat.dev | 123456 | 芝士片 |
| miaomiao@catcatcat.dev | 123456 | 小花猫 |
| luna@catcatcat.dev | 123456 | 月光 |
| admin@catcatcat.dev | 123456 | 管理员猫 |

登录页选择「邮箱登录」→ 输入邮箱和密码 → 调用 `POST /auth/login` 获取 JWT。

## 生产 Docker（连外部 MySQL）

```bash
cp .env.example .env
# 填好 MYSQL_* / ADMIN_PASSWORD / JWT_SECRET / CORS_ORIGIN
docker compose up -d --build
```

容器只跑应用；MySQL 指向你现有服务器。

## 玩法摘要

1. 输入昵称 → 进公共房间  
2. 选起点 → 手绘路线到终点（长度受初始鱼干限制）  
3. 全员准备 → 开局公开路线  
4. 猫咪自动移动，补给站领鱼，相遇抢夺  
5. 到达终点后按鱼干排名  
