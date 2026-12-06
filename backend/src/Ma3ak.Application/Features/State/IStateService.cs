namespace Ma3ak.Application.Features.State;

/// <summary>التزامن الكامل للحالة (bulk) — عمليات الكيانات المصغّرة لها خدمات مستقلة.</summary>
public interface IStateService
{
    Task<PersistedStateDto> GetStateAsync(Guid userId, CancellationToken ct = default);
    Task SaveStateAsync(Guid userId, PersistedStateDto state, CancellationToken ct = default);
    Task ImportAsync(Guid userId, PersistedStateDto state, CancellationToken ct = default);
}
