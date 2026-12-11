using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace ExpenseFlow.Api.Auth;

/// <summary>Programėlės žetonai: trumpas prieigos JWT ir atnaujinimo žetonas su rotacija. DB saugoma tik SHA-256 maiša;
/// įpėdinis išvedamas HMAC iš senojo žetono, todėl per malonės laiką galima grąžinti tą patį įpėdinį.</summary>
public sealed class TokenService(
    UserManager<IdentityUser> users,
    SignInGuard guard,
    IAppDbContext db,
    IOptions<JwtOptions> options,
    TimeProvider time)
{
    public async Task<TokenResponse> IssueAsync(IdentityUser user, CancellationToken ct)
    {
        var now = time.GetUtcNow().UtcDateTime;
        // Pasibaigusius žetonus išvalome, kitaip lentelė augtų be ribos
        await db.RefreshTokens.Where(t => t.UserId == user.Id && t.ExpiresAt < now).ExecuteDeleteAsync(ct);
        var refreshToken = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
        db.RefreshTokens.Add(NewToken(user.Id, Hash(refreshToken), now));
        await db.SaveChangesAsync(ct);
        return await ResponseAsync(user, refreshToken, now);
    }

    /// <summary>Rotacija: senas žetonas atšaukiamas, išduodama nauja pora. Per malonės laiką senas žetonas grąžina tą patį
    /// įpėdinį; vėliau arba jei įpėdinis jau panaudotas – atšaukiami visi naudotojo žetonai (galima vagystė).</summary>
    public async Task<TokenResponse?> RefreshAsync(string refreshToken, CancellationToken ct)
    {
        var now = time.GetUtcNow().UtcDateTime;
        var hash = Hash(refreshToken);
        var stored = await db.RefreshTokens.AsNoTracking().FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (stored is null)
        {
            return null;
        }

        var successor = Successor(refreshToken);
        var successorHash = Hash(successor);

        if (stored.RevokedAt is null)
        {
            if (stored.ExpiresAt <= now)
            {
                return null;
            }

            var user = await users.FindByIdAsync(stored.UserId);
            if (user is null || !await guard.IsAllowedAsync(user))
            {
                await db.RefreshTokens.Where(t => t.Id == stored.Id && t.RevokedAt == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, (DateTime?)now), ct);
                return null;
            }

            if (await TryRotateAsync(stored, successorHash, now, ct))
            {
                return await ResponseAsync(user, successor, now);
            }

            // Lygiagreti užklausa su tuo pačiu žetonu ką tik jį pakeitė – toliau kaip pakartotinis panaudojimas.
            stored = await db.RefreshTokens.AsNoTracking().FirstAsync(t => t.Id == stored.Id, ct);
        }

        return await ReuseAsync(stored, successor, successorHash, now, ct);
    }

    public async Task RevokeAsync(string refreshToken, CancellationToken ct)
    {
        var hash = Hash(refreshToken);
        var now = time.GetUtcNow().UtcDateTime;
        await db.RefreshTokens.Where(t => t.TokenHash == hash && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, (DateTime?)now), ct);
    }

    /// <summary>Atominė rotacija: tik viena užklausa gali atšaukti žetoną (WHERE RevokedAt IS NULL);
    /// atšaukimas ir įpėdinio įrašas – vienoje transakcijoje.</summary>
    private async Task<bool> TryRotateAsync(RefreshToken stored, string successorHash, DateTime now, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        var attempt = 0;
        return await strategy.ExecuteAsync(async () =>
        {
            if (attempt++ > 0)
            {
                db.ChangeTracker.Clear();
            }

            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var changed = await db.RefreshTokens
                .Where(t => t.Id == stored.Id && t.RevokedAt == null)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(t => t.RevokedAt, (DateTime?)now)
                    .SetProperty(t => t.ReplacedByHash, successorHash), ct);
            if (changed != 1)
            {
                await transaction.RollbackAsync(ct);
                return false;
            }

            db.RefreshTokens.Add(NewToken(stored.UserId, successorHash, now));
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return true;
        });
    }

    private async Task<TokenResponse?> ReuseAsync(
        RefreshToken stored, string successor, string successorHash, DateTime now, CancellationToken ct)
    {
        // Atšauktas atsijungiant, ne rotacijos: tai ne vagystė, todėl kitų įrenginių neatjungiame
        if (stored.ReplacedByHash is null)
        {
            return null;
        }

        var grace = TimeSpan.FromSeconds(options.Value.RefreshReuseGraceSeconds);
        var withinGrace = stored.ReplacedByHash == successorHash && stored.RevokedAt is { } revokedAt && now - revokedAt <= grace;
        if (withinGrace)
        {
            // Įpėdinis grąžinamas tik jei jis dar nepanaudotas ir neatšauktas (pvz., atsijungus).
            var next = await db.RefreshTokens.AsNoTracking().FirstOrDefaultAsync(t => t.TokenHash == successorHash, ct);
            var user = next is not null && next.IsActive(now) ? await users.FindByIdAsync(stored.UserId) : null;
            if (user is not null && await guard.IsAllowedAsync(user))
            {
                return await ResponseAsync(user, successor, now);
            }
        }

        await db.RefreshTokens.Where(t => t.UserId == stored.UserId && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, (DateTime?)now), ct);
        return null;
    }

    private async Task<TokenResponse> ResponseAsync(IdentityUser user, string refreshToken, DateTime now)
    {
        var jwt = options.Value;
        var roles = await users.GetRolesAsync(user);

        var claims = new Dictionary<string, object>
        {
            ["sub"] = user.Id,
            ["email"] = user.Email ?? string.Empty,
            ["jti"] = Guid.NewGuid().ToString("N"),
            // Pasikeitus saugos ženklui (deaktyvavimas, vaidmenys, slaptažodis), seni JWT nebegalioja (OnTokenValidated)
            ["stamp"] = await users.GetSecurityStampAsync(user),
        };
        if (roles.Count > 0)
        {
            claims["role"] = roles.ToArray();
        }

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = jwt.Issuer,
            Audience = jwt.Audience,
            Claims = claims,
            IssuedAt = now,
            NotBefore = now,
            Expires = now.AddMinutes(jwt.AccessTokenMinutes),
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key)), SecurityAlgorithms.HmacSha256),
        };
        var accessToken = new JsonWebTokenHandler().CreateToken(descriptor);
        return new TokenResponse(accessToken, jwt.AccessTokenMinutes * 60, refreshToken);
    }

    private RefreshToken NewToken(string userId, string tokenHash, DateTime now) => new()
    {
        UserId = userId,
        TokenHash = tokenHash,
        CreatedAt = now,
        ExpiresAt = now.AddDays(options.Value.RefreshTokenDays),
    };

    /// <summary>Įpėdinis = HMAC-SHA256(serverio raktas, senas žetonas): be rakto jo neapskaičiuosi,
    /// o tas pats senas žetonas visada duoda tą patį įpėdinį.</summary>
    private string Successor(string refreshToken) =>
        Base64Url.EncodeToString(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(options.Value.Key),
            Encoding.UTF8.GetBytes("refresh-successor:" + refreshToken)));

    private static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();
}
