# MA3AK — web app + API in one container (used by Render/Railway/Fly).

# 1) React app
FROM oven/bun:1 AS web
WORKDIR /src/web
COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile
COPY web/ ./
RUN bun run build

# 2) .NET API
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY backend/ ./backend/
RUN dotnet publish backend/src/Ma3ak.Web/Ma3ak.Web.csproj -c Release -o /out

# 3) Runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /out ./
# The build output may carry a stale copy of the SPA; ship the fresh one.
RUN rm -rf ./wwwroot/app
COPY --from=web /src/web/dist/ ./wwwroot/app/
COPY --from=web /src/web/dist/audio/ ./wwwroot/audio/
COPY --from=web /src/web/dist/assets/aistudio ./wwwroot/assets/aistudio

ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

# Hosts like Render provide $PORT; bind to it on all interfaces.
CMD ["sh", "-c", "dotnet Ma3ak.Web.dll --urls http://0.0.0.0:${PORT:-8080}"]
