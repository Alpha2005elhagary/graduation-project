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
    private readonly IWebHostEnvironment _env;

    public AuthController(
        IAuthService auth,
        ICurrentUser currentUser,
        IResetCodeStore codes,
        IWebHostEnvironment env)
    {
        _auth = auth;
        _currentUser = currentUser;
        _codes = codes;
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

    /// <summary>إنشاء حساب جديد بالايميل (مؤكد تلقائياً) وإرجاع جلسة جاهزة.</summary>
    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request, CancellationToken ct)
    {
        var result = await _auth.RegisterAsync(request, ct);
        return result.ToActionResult();
    }

    /// <summary>
    /// يرسل كود تحقق من 6 أرقام لإعادة تعيين كلمة المرور. في بيئة التطوير
    /// يُعاد الكود في الاستجابة (previewOtp) لأن المشروع لا يستخدم SMTP بعد.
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

        var code = _codes.Issue(request.Email.Trim());
        return Ok(new
        {
            ok = true,
            previewOtp = _env.IsDevelopment() ? code : null,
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

        if (request.NewPassword.Length < 6)
        {
            return BadRequest(new { ok = false, error = "كلمة المرور يجب ألا تقل عن 6 أحرف." });
        }

        if (!_codes.Validate(request.Email.Trim(), request.Otp.Trim()))
        {
            return BadRequest(new { ok = false, error = "كود التحقق غير صحيح أو منتهي الصلاحية." });
        }

        var updated = await _auth.UpdatePasswordAsync(request.Email.Trim(), request.NewPassword, ct);
        if (!updated.IsSuccess)
        {
            return BadRequest(new
            {
                ok = false,
                error = updated.Error?.Message ?? "تعذر تعيين كلمة المرور الجديدة.",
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
}
