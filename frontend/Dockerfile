# --- Etapa 1: Build de la aplicación con Node ---
FROM node:20-alpine AS build

WORKDIR /app

# Instalar dependencias
COPY package.json ./
RUN npm install

# Copiar código fuente y compilar bundle para producción
COPY . .
RUN npm run build

# --- Etapa 2: Servir con Nginx ligero ---
FROM nginx:alpine

# Copiar configuración personalizada de Nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copiar build de Vite
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
