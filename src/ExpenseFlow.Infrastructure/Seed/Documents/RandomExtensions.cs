namespace ExpenseFlow.Infrastructure.Seed.Documents;

internal static class RandomExtensions
{
    public static float Between(this Random random, float min, float max) => min + random.NextSingle() * (max - min);
}
