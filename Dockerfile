# ---------- 1) Build the React client ----------
FROM node:22-alpine AS client
WORKDIR /src/client
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY client/ ./
RUN npm run build

# ---------- 2) Build the .NET API with the client inside wwwroot ----------
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src/server
COPY server/SellsVisits.Api.csproj ./
RUN dotnet restore
COPY server/ ./
COPY --from=client /src/client/dist ./wwwroot
RUN dotnet publish -c Release -o /app --no-restore

# ---------- 3) Runtime ----------
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app ./
# Old SQL Server (2014) needs legacy TLS settings on Linux/OpenSSL 3.
COPY --from=api /src/server/openssl.cnf /app/openssl.cnf
ENV OPENSSL_CONF=/app/openssl.cnf
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
ENTRYPOINT ["dotnet", "SellsVisits.Api.dll"]
