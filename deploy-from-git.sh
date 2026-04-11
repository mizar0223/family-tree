#!/bin/bash
# ================================================================
# 望月李氏家谱 — 从工蜂仓库一键部署脚本
# 流程：SSH 到 CVM → 拉取工蜂 main 分支 → 服务器端构建 → 部署 → nginx 重载
# 前提：服务器 SSH 公钥已添加到工蜂账号
#       https://git.woa.com/-/profile/keys
# 使用方式：bash deploy-from-git.sh
# ================================================================

set -e

# -------- 配置区（按需修改）--------
# SSH 方式克隆（需要服务器公钥已添加到工蜂）
GIT_REPO="git@git.woa.com:leoshixie/family-tree.git"
GIT_BRANCH="main"
CVM_IP="21.214.75.44"
CVM_PORT="36000"
CVM_USER="root"
REMOTE_DIR="/data/www/family-tree"
DOMAIN="leoshixie-any1.devcloud.woa.com"
# 服务器上的临时构建目录
REMOTE_BUILD_DIR="/tmp/family-tree-build"
# -----------------------------------

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}================================================================${NC}"
echo -e "${GREEN}  望月李氏家谱 — 工蜂仓库一键部署${NC}"
echo -e "${GREEN}  仓库：https://git.woa.com/leoshixie/family-tree  分支：${GIT_BRANCH}${NC}"
echo -e "${GREEN}  目标：${CVM_USER}@${CVM_IP}:${CVM_PORT}${NC}"
echo -e "${GREEN}================================================================${NC}"
echo ""

echo -e "${YELLOW}[Step 1/3] SSH 到服务器，拉取代码并构建...${NC}"
ssh -p ${CVM_PORT} ${CVM_USER}@${CVM_IP} bash << REMOTE_SCRIPT
set -e

# 加载 nvm 环境
export NVM_DIR="\$HOME/.nvm"
[ -s "\$NVM_DIR/nvm.sh" ] && . "\$NVM_DIR/nvm.sh"

echo "  → Node: \$(node -v)"
echo "  → npm:  \$(npm -v)"

# 信任 git.woa.com 主机（首次连接自动接受）
ssh-keyscan -H git.woa.com >> ~/.ssh/known_hosts 2>/dev/null

# 拉取最新代码
echo "  → 拉取工蜂仓库（SSH）..."
rm -rf ${REMOTE_BUILD_DIR}
git clone --depth=1 --branch ${GIT_BRANCH} ${GIT_REPO} ${REMOTE_BUILD_DIR}
echo "  ✓ 代码拉取完成"

# 安装依赖 + 构建
cd ${REMOTE_BUILD_DIR}
echo "  → 安装依赖..."
npm install --silent
echo "  → 构建项目..."
npx vite build
echo "  ✓ 构建完成"

# 部署到 web 目录
echo "  → 部署到 ${REMOTE_DIR}..."
mkdir -p ${REMOTE_DIR}
rsync -a --delete ${REMOTE_BUILD_DIR}/dist/ ${REMOTE_DIR}/
echo "  ✓ 文件部署完成"

# 清理
rm -rf ${REMOTE_BUILD_DIR}
echo "  ✓ 临时目录已清理"

# 重载 nginx
nginx -t && systemctl reload nginx
echo "  ✓ nginx 已重载"
REMOTE_SCRIPT

echo ""
echo -e "${GREEN}================================================================${NC}"
echo -e "${GREEN}  🎉 部署完成！${NC}"
echo -e "${GREEN}================================================================${NC}"
echo ""
echo -e "  📌 访问地址："
echo -e "     http://${DOMAIN}/family-tree/"
echo ""
echo -e "  📌 查看访问日志："
echo -e "     ssh -p ${CVM_PORT} ${CVM_USER}@${CVM_IP} 'tail -f /var/log/nginx/leoshixie_access.log'"
echo ""
