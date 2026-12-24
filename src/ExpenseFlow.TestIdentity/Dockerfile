# The test accounts. Built from the root of the project: docker build -f src/ExpenseFlow.TestIdentity/Dockerfile .
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/ExpenseFlow.TestIdentity/ src/ExpenseFlow.TestIdentity/
RUN dotnet publish src/ExpenseFlow.TestIdentity/ExpenseFlow.TestIdentity.csproj -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16
WORKDIR /app
COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "ExpenseFlow.TestIdentity.dll"]
