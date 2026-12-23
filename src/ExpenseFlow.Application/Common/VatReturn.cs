namespace ExpenseFlow.Application.Common;

/// <summary>What happens to the VAT of one expense.</summary>
/// <param name="Reclaimable">The part the company gets back.</param>
/// <param name="Lost">The part it would have got back with the right document. Half of the VAT on client entertainment
/// is not here: no document would bring it back.</param>
/// <param name="Reason">Why something is missing.</param>
public readonly record struct VatReturn(decimal Reclaimable, decimal Lost, VatLoss Reason);
