using Ma3ak.Domain.Entities;

namespace Ma3ak.Application.Common.Interfaces;

public interface IProfileRepository
{
    Task<Profile?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);

    Task AddAsync(Profile profile, CancellationToken cancellationToken = default);

    void Update(Profile profile);
}
