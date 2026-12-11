using System.Security.Cryptography;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Infrastructure.Bank;

/// <summary>
/// Imituotas (bandomasis) bankas. Tikrų pinigų nesiunčia, bet elgiasi kaip bankas: patikrina gavėjo sąskaitą ir sumą,
/// ir priimtam pavedimui suteikia mokėjimo numerį. Kodėl imitacija: tikram bankui reikia sutarties ir licencijos, o
/// sistema su banku kalba per IBankGateway sąsają, todėl tikrą banką vėliau galima prijungti kita klase.
/// </summary>
public sealed class SimulatedBankGateway(TimeProvider time) : IBankGateway
{
    // Raidės ir skaitmenys numeriui; be panašių į kitus (O, 0, I, 1), kad perskaitant iš ekrano nesupainiotum
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public Task<BankTransferResult> SendTransferAsync(BankTransfer transfer, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();

        if (string.IsNullOrWhiteSpace(transfer.BeneficiaryName))
        {
            return Task.FromResult(BankTransferResult.Rejected("Bankas atmetė: nenurodytas gavėjas."));
        }

        if (transfer.Amount <= 0)
        {
            return Task.FromResult(BankTransferResult.Rejected("Bankas atmetė: suma turi būti didesnė už nulį."));
        }

        // Tikras bankas tikrina IBAN kontrolinį skaičių pats, nepasikliaudamas siuntėju. Mūsų sistema jį tikrina ir įvedant
        // darbuotoją, bet sename įraše (iki šios patikros) neteisingas IBAN dar gali būti – tada atmeta bankas
        if (!IbanValidator.IsValid(transfer.BeneficiaryIban))
        {
            return Task.FromResult(BankTransferResult.Rejected("Bankas atmetė: neteisinga gavėjo sąskaita (IBAN kontrolinis skaičius nesutampa)."));
        }

        // Numeris: BNK-data-6 atsitiktiniai ženklai (pvz., BNK-20261204-K7P2QX). Tinka mokėjimo Nr. šablonui (regex)
        var date = LtTime.Today(time).ToString("yyyyMMdd", System.Globalization.CultureInfo.InvariantCulture);
        var suffix = RandomNumberGenerator.GetString(Alphabet, 6); // kriptografinis atsitiktinumas – numerio neatspėsi
        return Task.FromResult(BankTransferResult.Ok($"BNK-{date}-{suffix}"));
    }
}
