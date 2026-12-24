namespace ExpenseFlow.Application.Common;

/// <summary>
/// Tells everybody who listens that something about expenses or payments has changed. It never says what: each page
/// asks the server again and gets only what its person may see, so there is nothing here that could leak.
/// It lives in the memory of one server, which is enough for one company; two servers would need a shared queue.
/// </summary>
public sealed class LiveChanges
{
    private readonly Lock _gate = new();
    private TaskCompletionSource _next = NewSignal();

    /// <summary>A task that ends with the next change. Take it before you start waiting, so that no change is missed in between.</summary>
    public Task NextAsync()
    {
        lock (_gate)
        {
            return _next.Task;
        }
    }

    public void Announce()
    {
        TaskCompletionSource signal;
        lock (_gate)
        {
            signal = _next;
            _next = NewSignal();
        }

        signal.SetResult();
    }

    // Listeners go on in their own time, not inside the request that has saved the change
    private static TaskCompletionSource NewSignal() => new(TaskCreationOptions.RunContinuationsAsynchronously);
}
