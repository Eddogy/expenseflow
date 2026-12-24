# The SDK only compiles; the final image has no SDK or source code, so it is smaller and safer.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
# amd64 or arm64, given by Docker. Without it the image also gets the drawing libraries of Windows, macOS and phones: 600 MB.
ARG TARGETARCH
WORKDIR /src

# First only the project files: while they do not change, the restore layer comes from the cache.
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/ExpenseFlow.Api/ExpenseFlow.Api.csproj src/ExpenseFlow.Api/
COPY src/ExpenseFlow.Application/ExpenseFlow.Application.csproj src/ExpenseFlow.Application/
COPY src/ExpenseFlow.Infrastructure/ExpenseFlow.Infrastructure.csproj src/ExpenseFlow.Infrastructure/
RUN dotnet restore src/ExpenseFlow.Api/ExpenseFlow.Api.csproj -a $TARGETARCH

COPY . .
RUN dotnet publish src/ExpenseFlow.Api/ExpenseFlow.Api.csproj -c Release -a $TARGETARCH -o /app/publish --no-restore

# The image that runs has an exact, checked version and not "latest" (the SDK is not in it, so 10.0 is enough there).
FROM mcr.microsoft.com/dotnet/aspnet:10.0.16
WORKDIR /app
COPY --from=build /app/publish .
# Documents and data protection keys are in volumes (docker-compose.yml); the folders belong to a user who is not root.
RUN mkdir -p /app/data/receipts /app/data/keys && chown -R $APP_UID /app/data
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "ExpenseFlow.Api.dll"]
