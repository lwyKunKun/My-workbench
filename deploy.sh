#!/bin/bash
# deploy.sh —— 本地一键启动
# 用法：./deploy.sh docker            Docker 一键起全栈（PG+Redis+后端+Nginx前端，入口 5173）
#       ./deploy.sh docker-stop       停掉 Docker 前后端容器（保留 PG/Redis 与数据卷）
#       ./deploy.sh docker-down       停掉并移除全部 Docker 容器（保留数据卷）
#       ./deploy.sh docker-logs       跟踪 Docker 前后端日志
#       ./deploy.sh                开发模式：宿主机起后端(8080) + Vite 前端(5173)
#       ./deploy.sh stop           停掉开发模式前后端进程
#       ./deploy.sh install        生产模式：构建产物 + 装 launchd 常驻（登录自启+崩溃拉起）
#       ./deploy.sh uninstall      卸载 launchd 常驻
#       ./deploy.sh open           打开工作台（单端口 8080）

set -e
cd "$(dirname "$0")"

BACKEND_PID_FILE=/tmp/wb-backend.pid
FRONTEND_PID_FILE=/tmp/wb-frontend.pid
PLIST_SRC=deploy/launchd/com.workbench.plist
PLIST_DST="$HOME/Library/LaunchAgents/com.workbench.plist"

JAR=backend/wb-api/target/wb-api-0.1.0-SNAPSHOT.jar

say() { printf '\033[36m%s\033[0m\n' "$*"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$*"; exit 1; }

export JAVA_HOME="${JAVA_HOME:-$HOME/opt/jdk21/Contents/Home}"
export PATH="$JAVA_HOME/bin:$HOME/opt/maven/bin:$PATH"
command -v mvn >/dev/null || die "找不到 mvn（预期在 ~/opt/maven）"
command -v docker >/dev/null || die "找不到 docker"

# 生成 launchd plist（参数：keepalive true/false，日志路径）；环境变量全部从 .env 注入，不进 git
write_plist() {
  python3 - "$PLIST_SRC" "$PLIST_DST" "$JAVA_HOME/bin/java" "$PWD/$JAR" "$PWD" "$1" "$2" << 'PY'
import sys
src, dst, java_bin, jar_path, root, keepalive, log_path = sys.argv[1:8]
env_lines = []
for line in open('.env', encoding='utf-8'):
    line = line.strip()
    if not line or line.startswith('#') or '=' not in line:
        continue
    k, v = line.split('=', 1)
    v = v.strip().strip('"').strip("'")
    v = v.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    env_lines.append(f'        <key>{k.strip()}</key>\n        <string>{v}</string>')
tpl = open(src, encoding='utf-8').read()
tpl = tpl.replace('__JAVA_BIN__', java_bin)
tpl = tpl.replace('__JAR_PATH__', jar_path)
tpl = tpl.replace('__PROJECT_ROOT__', root)
tpl = tpl.replace('<!--__WB_ENV_VARS__-->', '\n'.join(env_lines))
if keepalive != 'true':
    # 开发模式不自动拉起，方便 ./deploy.sh stop 和改代码重启
    tpl = tpl.replace('<key>KeepAlive</key>\n    <true/>', '<key>KeepAlive</key>\n    <false/>')
    tpl = tpl.replace('<string>-Xmx512m</string>', '<string>-Xmx1024m</string>')
tpl = tpl.replace('/tmp/wb-api-launchd.log', log_path)
open(dst, 'w', encoding='utf-8').write(tpl)
print('plist 已生成（环境变量来自 .env，KeepAlive=' + keepalive + '）')
PY
}

if [ "$1" = "stop" ]; then
  # 后端由 launchd 托管时优先卸载（避免留着 plist 下次开机自启）
  launchctl bootout "gui/$(id -u)/com.workbench" 2>/dev/null && say "已停后端 launchd 服务" || true
  launchctl unload "$PLIST_DST" 2>/dev/null || true
  [ -f "$PLIST_DST" ] && rm -f "$PLIST_DST"
  for f in "$BACKEND_PID_FILE" "$FRONTEND_PID_FILE"; do
    if [ -f "$f" ]; then
      pid="$(cat "$f")"
      kill -TERM -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
      rm -f "$f" && say "已停 $(basename "$f" .pid)"
    fi
  done
  exit 0
fi

# ── Docker 一键全栈模式（PG + Redis + 后端 + Nginx 前端）─────────
COMPOSE=(docker compose -f deploy/docker-compose.yml --env-file .env)

if [ "$1" = "docker" ]; then
  [ -f .env ] || die "缺少 .env"
  say "① 停掉宿主机后端/前端，避免与容器抢 8080、5173 端口…"
  launchctl bootout "gui/$(id -u)/com.workbench" 2>/dev/null || true
  launchctl unload "$PLIST_DST" 2>/dev/null || true
  # 移除宿主机常驻 plist，防止下次开机自启抢占 Docker 的 8080
  [ -f "$PLIST_DST" ] && rm -f "$PLIST_DST"
  rm -f "$BACKEND_PID_FILE"
  if lsof -tiTCP:5173 -sTCP:LISTEN >/dev/null 2>&1; then
    lsof -tiTCP:5173 -sTCP:LISTEN | xargs kill 2>/dev/null || true
    sleep 2
  fi

  say "② 预拉基础镜像（docker pull 走镜像加速器；本地已有则跳过，避免 BuildKit 直连 docker.io 元数据失败）…"
  for img in maven:3.9-eclipse-temurin-21 eclipse-temurin:21-jre-jammy node:22-bookworm-slim nginx:1.27-alpine; do
    docker image inspect "$img" >/dev/null 2>&1 || docker pull "$img" || die "基础镜像拉取失败：$img"
  done

  say "③ Docker 构建并启动四个容器（首次编译下载依赖约 3~8 分钟）…"
  DOCKER_BUILDKIT=1 "${COMPOSE[@]}" up -d --build

  say "④ 等待前端与后端接口就绪…"
  for i in $(seq 1 60); do
    sleep 3
    if curl -s -m 3 http://127.0.0.1:5173/captchaImage | grep -q '"code":200'; then
      say "✅ Docker 全栈就绪："
      say "   场景工作台：http://127.0.0.1:5173/"
      say "   管理后台：  http://127.0.0.1:5173/admin/login"
      say "   查看日志：  ./deploy.sh docker-logs"
      exit 0
    fi
  done
  "${COMPOSE[@]}" ps
  die "120 秒内服务未就绪，执行 ./deploy.sh docker-logs 查看原因"
fi

if [ "$1" = "docker-stop" ]; then
  "${COMPOSE[@]}" stop frontend backend
  say "已停 Docker 前后端容器（PG/Redis 仍在跑，数据卷未动）"
  exit 0
fi

if [ "$1" = "docker-down" ]; then
  "${COMPOSE[@]}" down   # 故意不带 -v：绝不删除 pgdata/redis 数据卷
  say "已移除 Docker 容器（数据卷 wb-pgdata / wb-redis 已保留）"
  exit 0
fi

if [ "$1" = "docker-logs" ]; then
  exec "${COMPOSE[@]}" logs -f --tail=100 backend frontend
fi

# ── 生产模式：构建 + launchd 常驻 ──────────────────────────
if [ "$1" = "install" ]; then
  say "① 构建前端…"
  (cd frontend && npm run build)
  say "② 打包后端 fat jar…（clean 全量构建——增量构建的 target 会漏拷新资源文件，踩过三次）"
  (cd backend && mvn -B -q -pl wb-api -am -DskipTests clean package)
  [ -f "$JAR" ] || die "jar 未生成：$JAR"

  say "③ Docker 网络依赖自启（Docker Desktop 需在设置里勾选开机启动）"
  (cd deploy && docker compose up -d postgres redis)

  say "④ 安装 launchd（登录自启 + 崩溃拉起）…"
  [ -f .env ] || die "缺少 .env（至少需要 DEEPSEEK_API_KEY 与 WB_* 路径）"
  mkdir -p "$HOME/Library/LaunchAgents"
  # 统一卸载新旧 label 的实例并清掉历史 plist 文件（避免双服务抢 8080）
  for f in "$HOME/Library/LaunchAgents"/com.*workbench.plist; do
    [ -f "$f" ] || continue
    launchctl unload "$f" 2>/dev/null || true
    rm -f "$f"
  done
  write_plist true /tmp/wb-api-launchd.log
  launchctl load "$PLIST_DST"

  say "⑤ 等服务就绪…"
  for i in $(seq 1 40); do
    sleep 3
    curl -s -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break
    [ "$i" = 40 ] && die "launchd 服务 120 秒未就绪，看 /tmp/wb-api-launchd.log"
  done
  say "✅ 生产模式就绪：http://127.0.0.1:8080（单端口：界面 + API）"
  say "   PWA/Dock 图标：Chrome/Edge 打开该地址 → 菜单「投射、保存和分享」→「在应用窗口中打开」"
  exit 0
fi

if [ "$1" = "uninstall" ]; then
  launchctl bootout "gui/$(id -u)/com.workbench" 2>/dev/null || true
  launchctl unload "$PLIST_DST" 2>/dev/null || true
  rm -f "$PLIST_DST"
  say "已卸载 launchd 常驻"
  exit 0
fi

if [ "$1" = "open" ]; then
  open "http://127.0.0.1:8080"
  exit 0
fi

# ── 环境（与 ~/.zshrc 一致；脚本内自持，不依赖 shell 配置）──
export JAVA_HOME="${JAVA_HOME:-$HOME/opt/jdk21/Contents/Home}"
export PATH="$JAVA_HOME/bin:$HOME/opt/maven/bin:$PATH"
command -v mvn >/dev/null || die "找不到 mvn（预期在 ~/opt/maven）"
command -v docker >/dev/null || die "找不到 docker"

# ── 1) PostgreSQL ──
if ! docker ps --format '{{.Names}}' | grep -q '^wb-postgres$'; then
  say "启动 PostgreSQL…"
  (cd deploy && docker compose up -d postgres redis)
  sleep 5
else
  say "✓ PostgreSQL 已在跑"
fi

# ── 2) 后端（8080；LLM key 从项目根 .env 注入，不进 git）──
if curl -s -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1; then
  say "✓ 后端已在 8080"
else
  say "启动后端…（打包 fat jar，由 launchd 托管启动）"
  (cd backend && mvn -B -q -pl wb-api -am -DskipTests package)
  # 交给系统 launchd 直接托管：父进程是 launchd（PID 1），不在 Claude/Orca 会话进程树里，
  # 避免会话闲置回收时把后端一起杀掉（之前因此多次出现 8080 消失、验证码 502）。
  mkdir -p "$HOME/Library/LaunchAgents"
  launchctl bootout "gui/$(id -u)/com.workbench" 2>/dev/null || true
  launchctl unload "$PLIST_DST" 2>/dev/null || true
  rm -f "$BACKEND_PID_FILE"
  write_plist false /tmp/wb-api.log
  : > /tmp/wb-api.log
  launchctl load "$PLIST_DST"
  for i in $(seq 1 40); do
    sleep 3
    curl -s -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break
    [ "$i" = 40 ] && die "后端 120 秒未就绪，看 /tmp/wb-api.log"
  done
  say "✓ 后端就绪（8080）"
fi

# ── 3) 前端（5173）──
if curl -s -m 2 http://127.0.0.1:5173/ >/dev/null 2>&1; then
  say "✓ 前端已在 5173"
else
  say "启动前端…"
  python3 - "$PWD/frontend" "$FRONTEND_PID_FILE" << 'PY'
import subprocess, sys
cwd, pid_file = sys.argv[1], sys.argv[2]
log = open('/tmp/wb-web.log', 'ab', buffering=0)
p = subprocess.Popen(['npm', 'run', 'dev'], cwd=cwd, stdin=subprocess.DEVNULL,
                     stdout=log, stderr=log, start_new_session=True)
open(pid_file, 'w').write(str(p.pid))
PY
  for i in $(seq 1 10); do
    sleep 2
    curl -s -m 2 http://127.0.0.1:5173/ >/dev/null 2>&1 && break
    [ "$i" = 10 ] && die "前端 20 秒未就绪，看 /tmp/wb-web.log"
  done
  say "✓ 前端就绪（5173）"
fi

say "🚀 打开 http://127.0.0.1:5173"
