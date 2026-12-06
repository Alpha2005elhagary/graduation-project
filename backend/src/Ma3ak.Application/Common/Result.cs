namespace Ma3ak.Application.Common;

/// <summary>خطأ تطبيقي (code + message) — لا يُلقى، يُرجع.</summary>
public sealed record Error(string Code, string Message);

/// <summary>نتيجة عملية بدون قيمة (void).</summary>
public sealed class Result
{
    public bool IsSuccess { get; }
    public Error? Error { get; }

    private Result(bool isSuccess, Error? error)
    {
        IsSuccess = isSuccess;
        Error = error;
    }

    public static Result Success() => new(true, null);

    public static Result Failure(Error error) => new(false, error);

    public static Result Failure(string code, string message) =>
        new(false, new Error(code, message));
}

/// <summary>نتيجة عملية مع قيمة.</summary>
public sealed class Result<T>
{
    public bool IsSuccess { get; }
    public Error? Error { get; }
    public T Value { get; }

    private Result(bool isSuccess, T value, Error? error)
    {
        IsSuccess = isSuccess;
        Value = value;
        Error = error;
    }

    public static Result<T> Success(T value) => new(true, value, null);

    public static Result<T> Failure(Error error) => new(false, default!, error);

    public static Result<T> Failure(string code, string message) =>
        new(false, default!, new Error(code, message));
}
