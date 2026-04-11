#!/bin/bash
# ============================================================
# 望月李氏家谱 — 一键部署脚本
# 目标服务器: 21.214.75.44 (leoshixie-any1.devcloud.woa.com)
# 访问地址: http://leoshixie-any1.devcloud.woa.com/family-tree/
# 使用方式: bash deploy.sh
# ============================================================

set -e

# -------- 配置区 --------
CVM_IP="21.214.75.44"
CVM_PORT="36000"
CVM_USER="root"
REMOTE_DIR="/data/www/family-tree"
LOCAL_APP="/Users/leoshi/WorkBuddy/20260323190937/characters/genealogy-app"
DOMAIN="leoshixie-any1.devcloud.woa.com"
# ------------------------

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  望月李氏家谱 — 一键部署脚本${NC}"
echo -e "${GREEN}  目标: ${CVM_USER}@${CVM_IP}:${CVM_PORT}${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""

# Step 1: 构建
echo -e "${YELLOW}[Step 1/3] 构建项目...${NC}"
cd "$LOCAL_APP"
npx vite build
echo -e "  ✓ 构建完成，产物在 dist/"
echo ""

# Step 2: 上传文件
echo -e "${YELLOW}[Step 2/3] 上传到服务器...${NC}"
ssh -p ${CVM_PORT} ${CVM_USER}@${CVM_IP} "mkdir -p ${REMOTE_DIR}"
rsync -avz --delete --progress \
  -e "ssh -p ${CVM_PORT}" \
  "${LOCAL_APP}/dist/" \
  "${CVM_USER}@${CVM_IP}:${REMOTE_DIR}/"
echo -e "  ✓ 文件上传完成"
echo ""

# Step 3: 配置 Nginx
echo -e "${YELLOW}[Step 3/3] 配置 Nginx...${NC}"
ssh -p ${CVM_PORT} ${CVM_USER}@${CVM_IP} bash << 'REMOTE_SCRIPT'
set -e

# 安装 nginx（如已安装则跳过）
if ! command -v nginx &> /dev/null; then
  echo "  → 安装 Nginx..."
  yum -y install nginx
else
  echo "  ✓ Nginx 已安装"
fi

# 关闭防火墙
systemctl stop firewalld 2>/dev/null || true
systemctl disable firewalld 2>/dev/null || true
echo "  ✓ 防火墙已关闭"

# 写入 Nginx 配置（路径模式，无需申请子域名）
cat > /etc/nginx/conf.d/family-tree.conf << 'NGINX_CONF'
server {
    listen 80;
    server_name leoshixie-any1.devcloud.woa.com _;

    # 家谱页面 — 路径访问，无需申请域名
    location /family-tree/ {
        alias /data/www/family-tree/;
        index index.html;
        try_files $uri $uri/ /family-tree/index.html;
    }

    location ~* ^/family-tree/assets/ {
        alias /data/www/family-tree/assets/;
        expires 7d;
        add_header Cache-Control "public, no-transform";
    }

    access_log /var/log/nginx/family-tree_access.log;
    error_log  /var/log/nginx/family-tree_error.log;
}
NGINX_CONF

echo "  ✓ Nginx 配置已写入"

nginx -t
echo "  ✓ 配置语法检查通过"

systemctl enable nginx
systemctl restart nginx
echo "  ✓ Nginx 已重启"
REMOTE_SCRIPT

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  🎉 部署完成！${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "  📌 访问地址（无需申请域名，直接可用）:"
echo -e "     http://${DOMAIN}/family-tree/"
echo -e "     http://${CVM_IP}/family-tree/"
echo ""
echo -e "  📌 查看日志:"
echo -e "     ssh -p ${CVM_PORT} ${CVM_USER}@${CVM_IP} 'tail -f /var/log/nginx/family-tree_access.log'"
echo ""
