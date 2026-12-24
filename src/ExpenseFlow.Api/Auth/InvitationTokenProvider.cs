using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Api.Auth;

/// <summary>
/// Links for people who have no password yet. A password reset has to be quick (24 hours), but an invitation may wait until
/// somebody comes back from holidays. The link dies with the first password, because the stamp of the account changes.
/// </summary>
public sealed class InvitationTokenProvider(
    IDataProtectionProvider protection, IOptions<InvitationTokenOptions> options, ILogger<DataProtectorTokenProvider<IdentityUser>> logger)
    : DataProtectorTokenProvider<IdentityUser>(protection, options, logger)
{
    public const string ProviderName = "Invitation";
    public const string Purpose = "FirstPassword";
}

public sealed class InvitationTokenOptions : DataProtectionTokenProviderOptions
{
    public InvitationTokenOptions()
    {
        Name = InvitationTokenProvider.ProviderName;
        TokenLifespan = TimeSpan.FromDays(14);
    }
}
