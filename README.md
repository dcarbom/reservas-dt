Para desplegar tu aplicación en un servidor externo, necesitas configurar todo el entorno manualmente. Te proporciono una guía completa:

## 📋 Requisitos del Servidor

**Sistema Operativo:** Ubuntu 20.04+ (o similar)
**Mínimo recomendado:**
- 2 GB RAM
- 2 CPU cores
- 20 GB almacenamiento
- Puerto 80 (HTTP) y 443 (HTTPS) abiertos

## 🛠️ Instalación Paso a Paso

### 1. Conectar al Servidor y Actualizar Sistema

```bash
ssh usuario@tu-servidor.com

# Actualizar sistema
sudo apt update && sudo apt upgrade -y
```

### 2. Instalar Dependencias Base

```bash
# Python 3.11+
sudo apt install python3 python3-pip python3-venv -y

# Node.js y npm
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install nodejs -y

# MongoDB
wget -qO - https://www.mongodb.org/static/pgp/server-6.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/6.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-6.0.list
sudo apt update
sudo apt install mongodb-org -y

# Iniciar MongoDB
sudo systemctl start mongod
sudo systemctl enable mongod

# Nginx (servidor web)
sudo apt install nginx -y
```

### 3. Transferir tu Aplicación al Servidor

```bash
# Opción 1: Usando SCP desde tu máquina local
scp -r /ruta/local/app usuario@tu-servidor.com:/home/usuario/

# Opción 2: Usando Git
git clone tu-repositorio.git /home/usuario/app
```

### 4. Configurar Backend

```bash
cd /home/usuario/app/backend

# Crear entorno virtual
python3 -m venv venv
source venv/bin/activate

# Instalar dependencias
pip install -r requirements.txt

# Editar archivo .env
nano .env
```

**Archivo `/home/usuario/app/backend/.env`:**
```bash
MONGO_URL="mongodb://localhost:27017"
DB_NAME="booking_system"
CORS_ORIGINS="http://tu-dominio.com,https://tu-dominio.com"
JWT_SECRET_KEY="tu-clave-secreta-muy-segura-cambiala"
```

### 5. Configurar Frontend

```bash
cd /home/usuario/app/frontend

# Instalar dependencias
npm install

# Crear archivo .env
nano .env
```

**Archivo `/home/usuario/app/frontend/.env`:**
```bash
REACT_APP_BACKEND_URL=http://tu-dominio.com
```

```bash
# Construir para producción
npm run build
```

### 6. Configurar Supervisor para Backend

```bash
sudo apt install supervisor -y

# Crear configuración para backend
sudo nano /etc/supervisor/conf.d/booking-backend.conf
```

**Contenido de `booking-backend.conf`:**
```ini
[program:booking-backend]
command=/home/usuario/app/backend/venv/bin/uvicorn server:app --host 0.0.0.0 --port 8001
directory=/home/usuario/app/backend
user=usuario
autostart=true
autorestart=true
stderr_logfile=/var/log/booking-backend.err.log
stdout_logfile=/var/log/booking-backend.out.log
environment=PATH="/home/usuario/app/backend/venv/bin"
```

```bash
# Recargar supervisor
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl start booking-backend
```

### 7. Configurar Nginx

```bash
sudo nano /etc/nginx/sites-available/booking-app
```

**Contenido de `booking-app`:**
```nginx
server {
    listen 80;
    server_name tu-dominio.com www.tu-dominio.com;

    # Frontend (React build)
    location / {
        root /home/usuario/app/frontend/build;
        try_files $uri $uri/ /index.html;
        
        # Cache para assets estáticos
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:8001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
# Activar sitio
sudo ln -s /etc/nginx/sites-available/booking-app /etc/nginx/sites-enabled/

# Eliminar sitio default si existe
sudo rm /etc/nginx/sites-enabled/default

# Verificar configuración
sudo nginx -t

# Reiniciar nginx
sudo systemctl restart nginx
```

### 8. Configurar SSL/HTTPS (Opcional pero Recomendado)

```bash
# Instalar Certbot
sudo apt install certbot python3-certbot-nginx -y

# Obtener certificado SSL
sudo certbot --nginx -d tu-dominio.com -d www.tu-dominio.com
```

### 9. Verificar que Todo Funciona

```bash
# Ver logs del backend
sudo tail -f /var/log/booking-backend.out.log

# Ver estado de servicios
sudo systemctl status mongod
sudo systemctl status nginx
sudo supervisorctl status booking-backend

# Verificar puertos
sudo netstat -tulpn | grep -E ':80|:8001|:27017'
```

## 🔧 Comandos Útiles para Mantenimiento

```bash
# Reiniciar backend
sudo supervisorctl restart booking-backend

# Reiniciar nginx
sudo systemctl restart nginx

# Ver logs del backend en tiempo real
sudo tail -f /var/log/booking-backend.err.log

# Actualizar aplicación
cd /home/usuario/app
git pull  # si usas git
sudo supervisorctl restart booking-backend

# Rebuild frontend si cambió
cd /home/usuario/app/frontend
npm run build
```

## 🔒 Seguridad Adicional

```bash
# Configurar firewall
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw enable

# Cambiar contraseña admin en el código
nano /home/usuario/app/backend/server.py
# Línea 119: cambiar password="admin123" por una segura
```

## 📊 Monitoreo

```bash
# Instalar htop para monitoreo
sudo apt install htop -y
htop

# Ver uso de MongoDB
mongo
> show dbs
> use booking_system
> db.reservations.count()
```

## 🎯 Acceso a la Aplicación

- **URL Pública:** `http://tu-dominio.com`
- **Panel Admin:** `http://tu-dominio.com/admin/login`
- **API Backend:** `http://tu-dominio.com/api`

¿Necesitas ayuda con algún paso específico o tienes dudas sobre la configuración?
