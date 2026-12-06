using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Proofs;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class ProofService : IProofService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public ProofService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Result<List<HabitProofRecordDto>>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var proofs = await _db.HabitProofs.AsNoTracking()
            .Where(p => p.UserId == userId)
            .ToListAsync(ct);

        return Result<List<HabitProofRecordDto>>.Success(proofs.Select(StateMappers.ToDto).ToList());
    }

    public async Task<Result<HabitProofRecordDto>> SubmitAsync(Guid userId, HabitProofRecordDto proof, CancellationToken ct = default)
    {
        if (!Guid.TryParse(proof.HabitId, out var habitId))
        {
            return Result<HabitProofRecordDto>.Failure("proof.invalid_habit", "Habit id is invalid.");
        }

        var ownsHabit = await _db.Habits.AnyAsync(h => h.Id == habitId && h.UserId == userId, ct);
        if (!ownsHabit)
        {
            return Result<HabitProofRecordDto>.Failure("habit.not_found", "Habit not found.");
        }

        var existing = await _db.HabitProofs
            .FirstOrDefaultAsync(p => p.HabitId == habitId && p.UserId == userId, ct);

        var entity = existing ?? HabitProof.Create(habitId, userId, _clock.UtcNow);
        var now = _clock.UtcNow;
        var detectedJson = proof.DetectedItems is null ? null : JsonSerializer.Serialize(proof.DetectedItems);
        entity.ImagePath = proof.ImageDataUrl ?? entity.ImagePath;

        switch (StateMappers.ParseProofStatus(proof.Status))
        {
            case ProofStatus.Verified:
                entity.SetVerified((decimal)(proof.AiConfidence ?? 1), proof.AiFeedback, detectedJson, now);
                break;
            case ProofStatus.Rejected:
                entity.SetRejected(proof.AiFeedback, now);
                break;
            default:
                entity.SetPending(proof.ImageDataUrl, now);
                entity.AiConfidence = proof.AiConfidence is null ? entity.AiConfidence : (decimal)proof.AiConfidence;
                entity.AiFeedback = proof.AiFeedback ?? entity.AiFeedback;
                entity.DetectedItemsJson = detectedJson ?? entity.DetectedItemsJson;
                break;
        }

        if (existing is null)
        {
            _db.HabitProofs.Add(entity);
        }

        await _db.SaveChangesAsync(ct);
        return Result<HabitProofRecordDto>.Success(StateMappers.ToDto(entity));
    }
}
