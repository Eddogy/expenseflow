using ExpenseFlow.TestBank.Payments;
using ExpenseFlow.TestBank.Scenarios;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.TestBank.Pages;

/// <summary>
/// Where a person sees what will be paid and confirms or cancels it. The long number in the address is the key to the
/// payment, as in real banks after signing in. Afterwards the person goes back to the program that sent the payment.
/// </summary>
public sealed class PayModel(PaymentBook book, IEnumerable<IScenario> scenarios, TimeProvider time) : BankPage
{
    public Payment Payment { get; private set; } = null!;
    public IReadOnlyList<IScenario> Scenarios { get; } = [.. scenarios];
    public bool IsOpen => Payment.IsOpen(time.GetUtcNow());
    public Uri ReturnUrl => Payment.Request.ReturnUrl;

    public IActionResult OnGet(string id) => Load(id) ? Page() : NotFound();

    public IActionResult OnPostConfirm(string id, string? scenario)
    {
        if (!Load(id))
        {
            return NotFound();
        }

        if (Scenarios.FirstOrDefault(s => s.Key == scenario) is not { } chosen)
        {
            return BadRequest();
        }

        // A second click changes nothing, so the answer is not checked: the program asks the bank for the truth anyway
        Payment.Confirm(chosen, time.GetUtcNow());
        return Redirect(ReturnUrl.ToString());
    }

    public IActionResult OnPostCancel(string id)
    {
        if (!Load(id))
        {
            return NotFound();
        }

        Payment.Cancel();
        return Redirect(ReturnUrl.ToString());
    }

    private bool Load(string id)
    {
        if (book.Find(id) is not { } payment)
        {
            return false;
        }

        Payment = payment;
        HttpContext.Items[SecurityHeaders.ReturnOrigin] = ReturnUrl.GetLeftPart(UriPartial.Authority);
        return true;
    }
}
