namespace ExpenseFlow.Demo.Services;

/// <summary>The list of sample documents that tools/make-samples.cs drew: the day it was done and what every file is like.</summary>
public sealed record SampleFiles(DateOnly MadeOn, IReadOnlyDictionary<string, SampleFileInfo> Files);

public sealed record SampleFileInfo(long Size, string Sha256);
