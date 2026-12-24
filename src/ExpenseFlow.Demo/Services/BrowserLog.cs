namespace ExpenseFlow.Demo.Services;

/// <summary>Writes warnings and errors to the console of the browser. The usual console log needs a second thread, and a browser gives only one.</summary>
public sealed class BrowserLog : ILoggerProvider, ILogger
{
    public ILogger CreateLogger(string categoryName) => this;

    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

    public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Warning;

    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
    {
        if (IsEnabled(logLevel))
        {
            Console.WriteLine($"{logLevel}: {formatter(state, exception)}{(exception is null ? string.Empty : $"\n{exception}")}");
        }
    }

    public void Dispose()
    {
        // Nothing is open
    }
}
