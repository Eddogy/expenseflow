# SDK tik kompiliuoja; galutiniame atvaizde nėra SDK ir šaltinio kodo – jis mažesnis ir saugesnis.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Pirma tik projektų failai: kol jie nesikeičia, restore sluoksnis imamas iš talpyklos.
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/ExpenseFlow.Api/ExpenseFlow.Api.csproj src/ExpenseFlow.Api/
COPY src/ExpenseFlow.Application/ExpenseFlow.Application.csproj src/ExpenseFlow.Application/
COPY src/ExpenseFlow.Infrastructure/ExpenseFlow.Infrastructure.csproj src/ExpenseFlow.Infrastructure/
RUN dotnet restore src/ExpenseFlow.Api/ExpenseFlow.Api.csproj

COPY . .
RUN dotnet publish src/ExpenseFlow.Api/ExpenseFlow.Api.csproj -c Release -o /app/publish --no-restore

# Paleidimo atvaizdui – tiksli patikrinta versija, ne „latest“ (SDK į jį nepatenka, todėl jam pakanka 10.0).
FROM mcr.microsoft.com/dotnet/aspnet:10.0.13
WORKDIR /app
COPY --from=build /app/publish .
# Čekiai ir duomenų apsaugos raktai – tomuose (docker-compose.yml); aplankai priklauso ne root naudotojui.
RUN mkdir -p /app/data/receipts /app/data/keys && chown -R $APP_UID /app/data
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "ExpenseFlow.Api.dll"]
