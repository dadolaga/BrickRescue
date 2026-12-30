# --- Web pages ---
FROM node:24.24.0-alpine AS web
WORKDIR /src
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# --- Server ---
FROM mcr.microsoft.com/dotnet/sdk:10.0.405 AS server
WORKDIR /src
COPY server/Directory.Build.props ./
COPY server/Riordina.Domain/Riordina.Domain.csproj Riordina.Domain/
COPY server/Riordina.Api/Riordina.Api.csproj Riordina.Api/
RUN dotnet restore Riordina.Api/Riordina.Api.csproj
COPY server/Riordina.Domain/ Riordina.Domain/
COPY server/Riordina.Api/ Riordina.Api/
RUN dotnet publish Riordina.Api/Riordina.Api.csproj -c Release -o /app --no-restore

# --- Final image ---
FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-alpine3.24
WORKDIR /app
COPY --from=server /app ./
COPY --from=web /src/dist ./wwwroot
USER $APP_UID
ENTRYPOINT ["dotnet", "Riordina.Api.dll"]
