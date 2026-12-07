using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Habits;
using Ma3ak.Application.Features.State;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/habits")]
[Authorize]
public sealed class HabitsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IHabitService _habits;

    public HabitsController(ICurrentUser currentUser, IHabitService habits)
    {
        _currentUser = currentUser;
        _habits = habits;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] HabitDto habit, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.AddAsync(userId.Value, habit, ct)).ToActionResult();
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] HabitDto habit, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.UpdateAsync(userId.Value, id, habit, ct)).ToActionResult();
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.DeleteAsync(userId.Value, id, ct)).ToActionResult();
    }

    [HttpPost("{id}/checkins")]
    public async Task<IActionResult> AddCheckIn(string id, [FromBody] HabitCheckInDto checkIn, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.AddCheckInAsync(userId.Value, id, checkIn, ct)).ToActionResult();
    }

    public sealed record GoalRecommendationRequest(string? Category, string? Type, string? HabitName, string? Lang);

    /// <summary>
    /// Deterministic goal recommendation mirroring the client fallback rules, so the
    /// add-habit dialog has a server answer even without an AI provider configured.
    /// </summary>
    [AllowAnonymous]
    [HttpPost("goal-recommendation")]
    public IActionResult RecommendGoal([FromBody] GoalRecommendationRequest request)
    {
        var arabic = !string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase);
        var category = request.Category ?? "health";
        var quit = string.Equals(request.Type, "quit", StringComparison.OrdinalIgnoreCase);

        var (days, titleAr, titleEn, whyAr, whyEn) = category switch
        {
            "productivity" when quit => (21,
                "تجنب تصفح الهاتف أول 45 دقيقة",
                "No phone scrolling for first 45m",
                "ثلاثة أسابيع تساعدك على استعادة تركيز الصباح وتقليل التشتت الرقمي.",
                "Three weeks helps rewire morning focus triggers and cut digital distraction."),
            "productivity" => (14,
                "جلسة عمل عميق 25 دقيقة صباحاً",
                "25-minute distraction-free morning block",
                "أسبوعان يمنحانك زخم إنجاز سريع وقابل للقياس دون ضغط مفرط.",
                "14 days builds quick, measurable focus momentum without burnout."),
            "mind" => (21,
                "10 دقائق قراءة أو تدوين قبل النوم",
                "10 minutes of quiet journaling before bed",
                "21 يوماً تثبّت طقساً ذهنياً هادئاً يخفف التوتر المسائي ويحسّن النوم.",
                "21 days establishes a calming wind-down anchor that eases evening stress."),
            "social" => (14,
                "رسالة أو اتصال صادق مع صديق يومياً",
                "One meaningful check-in with a friend",
                "هدف 14 يوماً يجعل التواصل الاجتماعي خفيفاً ومستمراً وسهل الالتزام.",
                "A 14-day window keeps social connection light, consistent, and realistic."),
            _ when quit => (30,
                "استبدال السكر أو التدخين بمشروب عشبي",
                "Swap evening cravings for herbal tea",
                "30 يوماً تمنح جسمك وقتاً كافياً لتقليل التعلق الجسدي وبناء بديل صحي.",
                "30 days gives your body enough time to reset physical cues with a healthy swap."),
            _ => (21,
                "مشي سريع 20 دقيقة يومياً",
                "20-minute brisk walk every day",
                "21 يوماً هي المدة المثالية لترسيخ عادة صحية يومية دون إرهاق.",
                "21 days is an achievable baseline to anchor a new daily health routine."),
        };

        return Ok(new
        {
            recommendedDays = days,
            suggestedTitle = arabic ? titleAr : titleEn,
            rationale = arabic ? whyAr : whyEn,
        });
    }

    [HttpPost("verify-proof")]
    [AllowAnonymous]
    public IActionResult VerifyProof([FromBody] VerifyProofRequest request)
    {
        var lang = string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "ar";
        if (string.IsNullOrWhiteSpace(request.TaskTitle) || string.IsNullOrWhiteSpace(request.ImageBase64))
        {
            return BadRequest(new
            {
                error = lang == "ar"
                    ? "اسم المهمة والصورة مطلوبان للتحقق."
                    : "Task title and image are required for verification.",
            });
        }
        return Ok(new { localFallback = true });
    }

    public sealed record VerifyProofRequest(string? TaskTitle, string? RequirementNote, string? ImageBase64, string? MimeType, string? Lang);
}
