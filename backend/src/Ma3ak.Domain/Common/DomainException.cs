namespace Ma3ak.Domain.Common;

/// <summary>
/// يُرمى عند خرق قاعدة من قواعد المجال (مثل مزاج خارج 1..10).
/// الطبقة الخارجية تحوّله إلى نتيجة 400 وليس 500.
/// </summary>
public sealed class DomainException : Exception
{
    public DomainException(string message) : base(message)
    {
    }
}
