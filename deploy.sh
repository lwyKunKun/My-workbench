#!/bin/bash
# deploy.sh —— 本地一键启动：PG → 后端(8080) → 前端(5173)
# 用法：./deploy.sh                开发模式：后台起前后端（5173 代理 8080）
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

if [ "$1" = "stop" ]; then
  for f in "$BACKEND_PID_FILE" "$FRONTEND_PID_FILE"; do
    [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null && rm "$f" && say "已停 $(basename "$f" .pid)"
  done
  exit 0
fi

# ── 生产模式：构建 + launchd 常驻 ──────────────────────────
if [ "$1" = "install" ]; then
  say "① 构建前端…"
  (cd frontend && npm run build)
  say "② 打包后端 fat jar…（clean 全量构建——增量构建的 target 会漏拷新资源文件，踩过三次）"
  (cd backend && mvn -B -q -pl wb-api -am -DskipTests clean package)
  [ -f "$JAR" ] || die "jar 未生成：$JAR"

  say "③ Docker 网络依赖自启（Docker Desktop 需在设置里勾选开机启动）"
  (cd deploy && docker compose up -d)

  say "④ 安装 launchd（登录自启 + 崩溃拉起）…"
  [ -f .env ] || die "缺少 .env（至少需要 DEEPSEEK_API_KEY 与 WB_* 路径）"
  mkdir -p "$HOME/Library/LaunchAgents"
  # 统一卸载新旧 label 的实例并清掉历史 plist 文件（避免双服务抢 8080）
  for f in "$HOME/Library/LaunchAgents"/com.*workbench.plist; do
    [ -f "$f" ] || continue
    launchctl unload "$f" 2>/dev/null || true
    rm -f "$f"
  done
  # 生成 plist：环境变量（DEEPSEEK_API_KEY + 全部 WB_*）从 .env 注入——本机真实路径不进 git
  python3 - "$PLIST_SRC" "$PLIST_DST" "$JAVA_HOME/bin/java" "$PWD/$JAR" "$PWD" << 'PY'
import sys
src, dst, java_bin, jar_path, root = sys.argv[1:6]
env_lines = []
for line in open('.env', encoding='utf-8'):
    line = line.strip()
    if not line or line.startswith('#') or '=' not in line:
        continue
    k, v = line.split('=', 1)
    v = v.strip().strip('"').strip("'")
    if k == 'DEEPSEEK_API_KEY' or k.startswith('WB_'):
        v = v.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
        env_lines.append(f'        <key>{k}</key>\n        <string>{v}</string>')
tpl = open(src, encoding='utf-8').read()
tpl = tpl.replace('__JAVA_BIN__', java_bin)
tpl = tpl.replace('__JAR_PATH__', jar_path)
tpl = tpl.replace('__PROJECT_ROOT__', root)
tpl = tpl.replace('<!--__WB_ENV_VARS__-->', '\n'.join(env_lines))
open(dst, 'w', encoding='utf-8').write(tpl)
print('plist 已生成（环境变量来自 .env）')
PY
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
  launchctl unload "$PLIST_DST" 2>/dev/null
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
  (cd deploy && docker compose up -d)
  sleep 5
else
  say "✓ PostgreSQL 已在跑"
fi

# ── 2) 后端（8080；LLM key 从项目根 .env 注入，不进 git）──
if curl -s -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1; then
  say "✓ 后端已在 8080"
else
  say "启动后端…（首次要编译一会儿）"
  (cd backend && while IFS= read -r l || [ -n "$l" ]; do \
      case "$l" in ''|\#*) continue ;; esac; \
      k="${l%%=*}"; v="${l#*=}"; v="${v%\"}"; v="${v#\"}"; \
      export "$k=$v" 2>/dev/null || true; \
    done < ../.env; \
    nohup mvn -B -q -pl wb-api spring-boot:run > /tmp/wb-api.log 2>&1 & echo $! > "$BACKEND_PID_FILE")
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
  (cd frontend && nohup npm run dev > /tmp/wb-web.log 2>&1 & echo $! > "$FRONTEND_PID_FILE")
  for i in $(seq 1 10); do
    sleep 2
    curl -s -m 2 http://127.0.0.1:5173/ >/dev/null 2>&1 && break
    [ "$i" = 10 ] && die "前端 20 秒未就绪，看 /tmp/wb-web.log"
  done
  say "✓ 前端就绪（5173）"
fi

say "🚀 打开 http://127.0.0.1:5173"
