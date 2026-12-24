using ExpenseFlow.Application.Common;

namespace ExpenseFlow.Tests.Unit;

public class LiveChangesTests
{
    [Fact]
    public void OneChange_IsHeardByEverybody_AndOnlyOnce()
    {
        var changes = new LiveChanges();
        var first = changes.NextAsync();
        var second = changes.NextAsync();

        changes.Announce();

        Assert.True(first.IsCompleted && second.IsCompleted);
        Assert.False(changes.NextAsync().IsCompleted); // the next one has not happened yet
    }

    [Fact]
    public void ChangeWhileThePageIsBusy_IsNotLost()
    {
        var changes = new LiveChanges();
        var next = changes.NextAsync(); // taken before the page goes to do something else

        changes.Announce();
        changes.Announce();

        Assert.True(next.IsCompleted);
    }
}
