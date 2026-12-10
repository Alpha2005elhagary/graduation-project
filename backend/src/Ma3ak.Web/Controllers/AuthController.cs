using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Auth;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Hosting;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController : ControllerBase
{
    private readonly IAuthService _auth;
    private readonly ICurrentUser _currentUser;
    private readonly IResetCodeStore _codes;
    private readonly IEmailSender _email;
    private readonly IWebHostEnvironment _env;

    public AuthController(
        IAuthService auth,
        ICurrentUser currentUser,
        IResetCodeStore codes,
        IEmailSender email,
        IWebHostEnvironment env)
    {
        _auth = auth;
        _currentUser = currentUser;
        _codes = codes;
        _email = email;
        _env = env;
    }

    /// <summary>تسجيل دخول بالايميل وكلمة المرور عبر Supabase Auth.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        var result = await _auth.LoginAsync(request, ct);
        return result.ToActionResult();
    }

    /// <summary>
    /// يجدد الجلسة: التوكن القديم بيخلص بعد ساعة، والـ refresh token بيفضل شغال
    /// لحد تسجيل الخروج. كده الجلسة بتفضل مفتوحة طول اليوم.
    /// </summary>
    [HttpPost("refresh")]
    [AllowAnonymous]
    public async Task<IActionResult> Refresh([FromBody] RefreshRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            return BadRequest(new { error = "refreshToken is required" });
        }

        var result = await _auth.RefreshAsync(request.RefreshToken, ct);
        return result.ToActionResult();
    }

    /// <summary>إنشاء حساب جديد بالايميل (مؤكد تلقائياً) وإرجاع جلسة جاهزة.</summary>
    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request, CancellationToken ct)
    {
        var result = await _auth.RegisterAsync(request, ct);
        return result.ToActionResult();
    }

    /// <summary>
    /// يرسل كود تحقق من 6 أرقام لإعادة تعيين كلمة المرور عبر SMTP.
    /// الكود ما بيظهرش في الاستجابة لما الإيميل مضبوط — يظهر بس لو الإرسال
    /// مش متاح أصلاً في بيئة التطوير (عشان الاختبار المحلي يفضل ممكن).
    /// </summary>
    [HttpPost("forgot-password")]
    [AllowAnonymous]
    public async Task<IActionResult> ForgotPassword(
        [FromBody] ForgotPasswordRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Email))
        {
            return BadRequest(new { ok = false, error = "البريد الإلكتروني مطلوب." });
        }

        var user = await _auth.FindUserByEmailAsync(request.Email.Trim(), ct);
        if (!user.IsSuccess)
        {
            return NotFound(new { ok = false, error = "لا يوجد حساب بهذا البريد الإلكتروني." });
        }

        var email = request.Email.Trim();
        var code = _codes.Issue(email);
        var arabic = !string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase);

        var configured = _email.IsConfigured;
        var sent = configured && await _email.SendAsync(
            email,
            arabic ? "كود إعادة تعيين كلمة المرور — معاك" : "Your MA3AK password reset code",
            BuildResetEmail(code, arabic),
            ct);

        if (configured && !sent)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new
            {
                ok = false,
                emailSent = false,
                error = arabic
                    ? "تعذر إرسال الكود على بريدك. جرّب تاني بعد شوية."
                    : "Could not send the code to your inbox. Try again in a moment.",
            });
        }

        return Ok(new
        {
            ok = true,
            emailSent = sent,
            // Never echo the code when a real email went out (or when SMTP is set up).
            previewOtp = !configured && _env.IsDevelopment() ? code : null,
        });
    }

    /// <summary>يتحقق من كود OTP ويعيّن كلمة المرور الجديدة عبر Supabase.</summary>
    [HttpPost("reset-password")]
    [AllowAnonymous]
    public async Task<IActionResult> ResetPassword(
        [FromBody] ResetPasswordRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Otp))
        {
            return BadRequest(new { ok = false, error = "البريد الإلكتروني وكود التحقق مطلوبان." });
        }

        var otp = PasswordPolicy.NormalizeDigits(request.Otp).Trim();
        if (!_codes.Validate(request.Email.Trim(), otp))
        {
            return BadRequest(new { ok = false, error = "كود التحقق غير صحيح أو منتهي الصلاحية." });
        }

        var updated = await _auth.UpdatePasswordAsync(
            request.Email.Trim(), request.NewPassword, request.Lang, ct);
        if (!updated.IsSuccess)
        {
            return BadRequest(new
            {
                ok = false,
                error = updated.Error?.Message ?? "تعذر تعيين كلمة المرور الجديدة.",
            });
        }

        _codes.Consume(request.Email.Trim());
        return Ok(new { ok = true });
    }

    /// <summary>
    /// يغيّر كلمة المرور للمستخدم الحالي. لازم يبعت كلمة المرور القديمة،
    /// والسيرفر يتأكد منها بتسجيل دخول حقيقي قبل التغيير.
    /// </summary>
    [HttpPost("change-password")]
    [Authorize]
    public async Task<IActionResult> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken ct)
    {
        var arabic = !string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase);
        var email = _currentUser.Email;
        if (string.IsNullOrWhiteSpace(email))
        {
            return Unauthorized(new { ok = false, error = arabic ? "لازم تسجل دخول أول." : "Sign in first." });
        }

        if (string.IsNullOrWhiteSpace(request.CurrentPassword) || string.IsNullOrWhiteSpace(request.NewPassword))
        {
            return BadRequest(new
            {
                ok = false,
                error = arabic ? "كلمة المرور الحالية والجديدة مطلوبتان." : "Current and new password are required.",
            });
        }

        if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
        {
            return BadRequest(new
            {
                ok = false,
                error = arabic ? "كلمة المرور الجديدة لازم تكون مختلفة." : "The new password must be different.",
            });
        }

        var check = await _auth.LoginAsync(new LoginRequest(email, request.CurrentPassword), ct);
        if (!check.IsSuccess)
        {
            return BadRequest(new
            {
                ok = false,
                error = arabic ? "كلمة المرور الحالية غير صحيحة." : "The current password is wrong.",
            });
        }

        var updated = await _auth.UpdatePasswordAsync(email, request.NewPassword, request.Lang, ct);
        if (!updated.IsSuccess)
        {
            return BadRequest(new
            {
                ok = false,
                error = updated.Error?.Message ?? (arabic ? "تعذر تغيير كلمة المرور." : "Could not change the password."),
            });
        }

        return Ok(new { ok = true });
    }

    /// <summary>يتحقق من التوكن ويعيد هوية المستخدم — يثبت الـ authentication و authorization.</summary>
    [HttpGet("whoami")]
    [Authorize]
    public IActionResult WhoAmI()
    {
        return Ok(new
        {
            authenticated = _currentUser.IsAuthenticated,
            userId = _currentUser.Id,
            email = _currentUser.Email,
        });
    }

    private static string BuildResetEmail(string code, bool arabic) => arabic
        ? $"""
          <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;line-height:1.9">
            <h2>إعادة تعيين كلمة المرور</h2>
            <p>كود التحقق الخاص بك في تطبيق معاك هو:</p>
            <p style="font-size:30px;letter-spacing:8px;font-weight:bold">{code}</p>
            <p>الكود صالح لمدة 10 دقائق. لو مش انت اللي طلبته تجاهل الرسالة.</p>
          </div>
          """
        : $"""
          <div style="font-family:Arial,sans-serif;line-height:1.7">
            <h2>Reset your password</h2>
            <p>Your MA3AK verification code is:</p>
            <p style="font-size:30px;letter-spacing:8px;font-weight:bold">{code}</p>
            <p>This code expires in 10 minutes. Ignore this email if you did not request it.</p>
          </div>
          """;
}
