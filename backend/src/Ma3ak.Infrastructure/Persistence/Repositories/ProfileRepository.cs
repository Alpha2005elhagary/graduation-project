using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence.Repositories;

public sealed class ProfileRepository : IProfileRepository
{
    private readonly AppDbContext _db;

    public ProfileRepository(AppDbContext db) => _db = db;

    public Task<Profile?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        _db.Profiles.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);

    public async Task AddAsync(Profile profile, CancellationToken cancellationToken = default) =>
        await _db.Profiles.AddAsync(profile, cancellationToken);

    public void Update(Profile profile) => _db.Profiles.Update(profile);
}
